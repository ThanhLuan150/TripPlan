import mongoose from "mongoose";

// "ok" answered; "failed" the provider did not answer (timeout, quota, busy, bad key...); "blocked" the provider
// answered with nothing usable (safety filter, empty or unreadable answer); "rate_limited" the user's quota refused it
export const USAGE_STATUSES = ["ok", "failed", "blocked", "rate_limited"];
export const USAGE_RETENTION_DAYS = 90;

// AI-008: ONE row per request to the Live Travel Copilot, WITHOUT any content (no question, no answer, no trip
// data): who asked, when, how it ended, how long it took. It feeds the per-user quota and the admin panel
// (request volume, failure rate), and is removed by MongoDB after USAGE_RETENTION_DAYS.
const TravelAssistantUsageSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    status: { type: String, enum: USAGE_STATUSES, required: true },
    // why it did not end well: an AI_* code of the provider, or "hour" / "day" for a refused quota
    code: { type: String, default: undefined },
    latencyMs: { type: Number, default: undefined },
    createdAt: { type: Date, default: Date.now },
});

// quota: the latest "ok" requests of one user; admin: requests in a date range
TravelAssistantUsageSchema.index({ userId: 1, status: 1, createdAt: -1 });
TravelAssistantUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: USAGE_RETENTION_DAYS * 24 * 60 * 60 });

const TravelAssistantUsage = mongoose.model("TravelAssistantUsage", TravelAssistantUsageSchema);

export default TravelAssistantUsage;
