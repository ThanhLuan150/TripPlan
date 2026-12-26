import mongoose from "mongoose";

export const LANGUAGE_USAGE_KINDS = ["start", "reply"];
export const LANGUAGE_USAGE_STATUSES = ["ok", "failed", "blocked", "rate_limited"];
export const LANGUAGE_USAGE_RETENTION_DAYS = 90;

// AI-013: ONE row per request that needed the AI. Nothing that was said is stored.
const LanguageCoachUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: LANGUAGE_USAGE_KINDS, required: true },
    status: { type: String, enum: LANGUAGE_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

LanguageCoachUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
LanguageCoachUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: LANGUAGE_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model("LanguageCoachUsage", LanguageCoachUsageSchema);
