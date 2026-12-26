import mongoose from "mongoose";

export const CULTURAL_USAGE_KINDS = ["guide", "question"];
export const CULTURAL_USAGE_STATUSES = ["ok", "failed", "blocked", "rate_limited"];
export const CULTURAL_USAGE_RETENTION_DAYS = 90;

// AI-012: ONE row per request that needed the AI. No destination and no question is stored.
const CulturalUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: CULTURAL_USAGE_KINDS, required: true },
    status: { type: String, enum: CULTURAL_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

CulturalUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
CulturalUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: CULTURAL_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model("CulturalUsage", CulturalUsageSchema);
