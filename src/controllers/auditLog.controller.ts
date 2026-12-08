import { Request, Response } from "express";
import tryCatchWrapper from "../lib/tryCatchWrapper.js";
import { sendTsRestSuccess } from "../lib/responseHandler.js";
import AuditLog, {
  AUDIT_LOG_ACTIONS,
  AUDIT_LOG_MODULES,
} from "../models/auditLog.model.js";
import User from "../models/user.model.js";
import { AuditLogQuery } from "../lib/schemaValidation.js";

type AuditLogRangeKey = "all" | "today" | "7d" | "30d" | "custom";

// Simpler than the dashboard's resolveRange — this page has no
// period-over-period comparison, just a date window (or none, for
// "All time", which is this page's own default).
const resolveAuditLogDateFilter = (
  req: Request<{}, {}, {}, AuditLogQuery>,
): { createdAt: { $gte: Date; $lte: Date } } | Record<string, never> => {
  const rangeKey = (req.query.range as AuditLogRangeKey) || "all";
  const now = new Date();

  if (rangeKey === "all") return {};

  if (rangeKey === "custom") {
    const start = new Date(req.query.startDate as string);
    const end = new Date(req.query.endDate as string);
    if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
      return { createdAt: { $gte: start, $lte: end } };
    }
    return {};
  }

  if (rangeKey === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { createdAt: { $gte: start, $lte: now } };
  }

  const days = rangeKey === "7d" ? 7 : 30;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { createdAt: { $gte: start, $lte: now } };
};

// Shared between the list and the export, so "Export Log" always matches
// whatever the admin currently has filtered on screen.
const buildAuditLogFilter = async (
  req: Request<{}, {}, {}, AuditLogQuery>,
): Promise<Record<string, any>> => {
  const { search, admin, action, module } = req.query;

  const filter: Record<string, any> = { ...resolveAuditLogDateFilter(req) };

  if (admin) filter.admin = admin;
  if (action) filter.action = action;
  if (module) filter.module = module;

  if (search) {
    const searchRegex = new RegExp(search, "i");
    const matchingAdmins = await User.find({
      role: "admin",
      fullName: searchRegex,
    }).select("_id");

    filter.$or = [
      { admin: { $in: matchingAdmins.map((u) => u._id) } },
      { action: searchRegex },
      { module: searchRegex },
    ];
  }

  return filter;
};

interface AuditLogAdminLean {
  fullName: string;
  avatarUrl?: string;
  role: string;
}

interface AuditLogLean {
  // Null for system-triggered events (e.g. a Paystack payment confirmation)
  // that have no admin session to attribute to.
  admin: AuditLogAdminLean | null;
  action: string;
  module: string;
  details: string;
  ipAddress?: string;
  createdAt: Date;
}

// Powers the Audit Log page's User/Action/Module filter dropdowns. Users is
// scoped to admins who've actually logged something — rather than every
// admin account — so no option in that dropdown can ever return zero rows.
export const getAuditLogFilterOptions = tryCatchWrapper(
  async (_req: Request, res: Response) => {
    const adminIds = await AuditLog.distinct("admin", { admin: { $ne: null } });
    const admins = await User.find({ _id: { $in: adminIds } })
      .select("fullName role")
      .sort({ fullName: 1 })
      .lean();

    return sendTsRestSuccess(res, 200, {
      success: true,
      message: "Audit log filter options retrieved successfully",
      data: {
        users: admins.map((u) => ({
          value: String(u._id),
          label: u.fullName,
          role: u.role,
        })),
        actions: AUDIT_LOG_ACTIONS.map((value) => ({ value, label: value })),
        modules: AUDIT_LOG_MODULES.map((value) => ({ value, label: value })),
      },
    });
  },
);

export const getAuditLogList = tryCatchWrapper(
  async (req: Request<{}, {}, {}, AuditLogQuery>, res: Response) => {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = await buildAuditLogFilter(req);

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .select("admin action module details ipAddress createdAt")
        .populate("admin", "fullName avatarUrl role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean() as unknown as Promise<AuditLogLean[]>,
      AuditLog.countDocuments(filter),
    ]);

    const activities = logs.map((entry) => ({
      dateTime: entry.createdAt,
      user: {
        fullName: entry.admin?.fullName ?? "System",
        avatarUrl: entry.admin?.avatarUrl ?? null,
        role: entry.admin?.role ?? null,
      },
      action: entry.action,
      module: entry.module,
      details: entry.details,
      ipAddress: entry.ipAddress ?? null,
    }));

    return sendTsRestSuccess(res, 200, {
      success: true,
      message: activities.length
        ? "Audit log retrieved successfully"
        : "No audit log entries matching criteria",
      data: {
        activities,
        pagination: {
          total,
          currentPage: page,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPrevPage: page > 1,
          limit,
        },
      },
    });
  },
);

const csvEscape = (value: string): string =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

// Always respects the same filters as the list view, per the page's "Export
// Log" button — it downloads the view the admin is currently looking at,
// never a blanket dump of the whole collection.
export const exportAuditLog = tryCatchWrapper(
  async (req: Request<{}, {}, {}, AuditLogQuery>, res: Response) => {
    const filter = await buildAuditLogFilter(req);

    const logs = (await AuditLog.find(filter)
      .select("admin action module details ipAddress createdAt")
      .populate("admin", "fullName role")
      .sort({ createdAt: -1 })
      .lean()) as unknown as AuditLogLean[];

    const header = [
      "Date & Time",
      "User",
      "Action",
      "Module",
      "Details",
      "IP Address",
    ];
    const rows = logs.map((entry) => [
      entry.createdAt.toISOString(),
      entry.admin?.fullName ?? "System",
      entry.action,
      entry.module,
      entry.details,
      entry.ipAddress ?? "",
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => csvEscape(String(cell))).join(","))
      .join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    return res.status(200).send(csv);
  },
);
