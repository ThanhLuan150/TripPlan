import mongoose from "mongoose";

export const ACCESSIBILITY_USAGE_KINDS = ["assess", "open_data"];
export const ACCESSIBILITY_USAGE_STATUSES = ["ok", "failed", "blocked", "rate_limited"];
export const ACCESSIBILITY_USAGE_RETENTION_DAYS = 90;

// AI-011: ONE row per request that needed the AI or a map lookup. No place and no requirement is stored.
const AccessibilityUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: ACCESSIBILITY_USAGE_KINDS, required: true },
    status: { type: String, enum: ACCESSIBILITY_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

AccessibilityUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
AccessibilityUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: ACCESSIBILITY_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model("AccessibilityUsage", AccessibilityUsageSchema);
