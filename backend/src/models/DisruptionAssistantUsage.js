import mongoose from "mongoose";

export const DISRUPTION_USAGE_KINDS = ["analysis", "options"];
export const DISRUPTION_USAGE_STATUSES = ["ok", "failed", "blocked", "rate_limited"];
export const DISRUPTION_USAGE_RETENTION_DAYS = 90;

// AI-009: ONE row per AI request of the disruption assistant, without any content: who, what kind, how it ended.
const DisruptionAssistantUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: DISRUPTION_USAGE_KINDS, required: true },
    status: { type: String, enum: DISRUPTION_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

DisruptionAssistantUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
DisruptionAssistantUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: DISRUPTION_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

const DisruptionAssistantUsage = mongoose.model("DisruptionAssistantUsage", DisruptionAssistantUsageSchema);

export default DisruptionAssistantUsage;
