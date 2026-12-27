import mongoose from "mongoose";

export const LANDMARK_USAGE_KINDS = ["analyze", "question"];
// "unknown": the AI answered but recognised no landmark (counts against the quota: the provider was used)
export const LANDMARK_USAGE_STATUSES = ["ok", "unknown", "failed", "blocked", "rate_limited"];
export const LANDMARK_USAGE_RETENTION_DAYS = 90;

// AI-014: ONE row per AI request, without any content: who, what kind, how it ended, how long it took.
const LandmarkUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: LANDMARK_USAGE_KINDS, required: true },
    status: { type: String, enum: LANDMARK_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

LandmarkUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
LandmarkUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: LANDMARK_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model("LandmarkUsage", LandmarkUsageSchema);
