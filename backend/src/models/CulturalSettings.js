import mongoose from "mongoose";

export const CULTURAL_SETTINGS_KEY = "cultural";
export const MAX_BLOCKED_TERMS = 100;
export const MAX_TERM_LENGTH = 60;

export const CULTURAL_DEFAULTS = Object.freeze({
    enabled: true,
    // guides and questions that needed the AI, per person in a rolling hour / 24 hours
    hourlyLimit: 20,
    dailyLimit: 60,
    timeoutSeconds: 60,
    // how long a guide counts as current
    cacheDays: 30,
    preferredModel: "",
    // false = statements that cite no approved source are not shown
    showUnsourced: true,
    // a statement containing one of these is removed
    blockedTerms: [],
});
export const CULTURAL_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [10, 120],
    cacheDays: [1, 365],
});

const CulturalSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: CULTURAL_SETTINGS_KEY },
    enabled: { type: Boolean, default: CULTURAL_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: CULTURAL_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: CULTURAL_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: CULTURAL_DEFAULTS.timeoutSeconds },
    cacheDays: { type: Number, default: CULTURAL_DEFAULTS.cacheDays },
    preferredModel: { type: String, default: CULTURAL_DEFAULTS.preferredModel },
    showUnsourced: { type: Boolean, default: CULTURAL_DEFAULTS.showUnsourced },
    blockedTerms: { type: [String], default: [] },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

export default mongoose.model("CulturalSettings", CulturalSettingsSchema);
