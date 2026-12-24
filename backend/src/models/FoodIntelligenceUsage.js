import mongoose from "mongoose";

export const FOOD_USAGE_KINDS = ["analyze", "question"];
// "unreadable": the AI answered but found no menu (counts against the quota: the provider was used)
export const FOOD_USAGE_STATUSES = ["ok", "unreadable", "failed", "blocked", "rate_limited"];
export const FOOD_USAGE_RETENTION_DAYS = 90;

// AI-010: ONE row per AI request, without any content: who, what kind, how it ended, how long it took.
const FoodIntelligenceUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: FOOD_USAGE_KINDS, required: true },
    status: { type: String, enum: FOOD_USAGE_STATUSES, required: true },
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

FoodIntelligenceUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
FoodIntelligenceUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: FOOD_USAGE_RETENTION_DAYS * 24 * 60 * 60 });

const FoodIntelligenceUsage = mongoose.model("FoodIntelligenceUsage", FoodIntelligenceUsageSchema);

export default FoodIntelligenceUsage;
