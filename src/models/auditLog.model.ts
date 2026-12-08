import mongoose, { Schema, Document } from "mongoose";

export const AUDIT_LOG_MODULES = [
  "Storage Hub",
  "Bookings",
  "Payment",
  "Farmers",
] as const;

export const AUDIT_LOG_ACTIONS = [
  "Created",
  "Updated",
  "Approved",
  "Suspended",
  "Cancelled",
  "Processed",
  "Accessed",
  "Confirmed",
] as const;

export interface IAuditLog extends Document {
  // Null for system-triggered events (e.g. a customer's payment confirming
  // through Paystack) that have no admin session to attribute to.
  admin: mongoose.Types.ObjectId | null;
  action: (typeof AUDIT_LOG_ACTIONS)[number];
  module: (typeof AUDIT_LOG_MODULES)[number];
  details: string;
  ipAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    admin: { type: Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, enum: AUDIT_LOG_ACTIONS, required: true },
    module: { type: String, enum: AUDIT_LOG_MODULES, required: true },
    details: { type: String, default: "" },
    ipAddress: { type: String },
  },
  { timestamps: true },
);

AuditLogSchema.index({ createdAt: -1 });

const AuditLog =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>("AuditLog", AuditLogSchema, "auditlogs");

export default AuditLog;
