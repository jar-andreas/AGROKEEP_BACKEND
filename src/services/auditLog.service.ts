import AuditLog, {
  AUDIT_LOG_ACTIONS,
  AUDIT_LOG_MODULES,
} from "../models/auditLog.model.js";
import logger from "../config/logger.js";

type AuditLogModule = (typeof AUDIT_LOG_MODULES)[number];
type AuditLogAction = (typeof AUDIT_LOG_ACTIONS)[number];

interface LogAdminActivityInput {
  // Omitted/null for system-triggered events (e.g. a customer's payment
  // confirming through Paystack) that have no admin session to attribute to.
  adminId?: string | null;
  action: AuditLogAction;
  module: AuditLogModule;
  details: string;
  ipAddress?: string;
}

// Fire-and-forget by design — a failed audit write should never block or
// fail the admin action it's recording, so callers don't await this.
export const logAdminActivity = ({
  adminId,
  action,
  module,
  details,
  ipAddress,
}: LogAdminActivityInput): void => {
  AuditLog.create({
    admin: adminId ?? null,
    action,
    module,
    details,
    ipAddress,
  }).catch((err) => {
    logger.error("Failed to write audit log entry:", err.message);
  });
};
