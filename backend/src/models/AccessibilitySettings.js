import mongoose from "mongoose";

export const ACCESSIBILITY_SETTINGS_KEY = "accessibility";

export const ACCESSIBILITY_DEFAULTS = Object.freeze({
    enabled: true,
    // assessments that needed the AI or a map lookup, per person in a rolling hour / 24 hours
    hourlyLimit: 20,
    dailyLimit: 60,
    timeoutSeconds: 60,
    // how long open map data and an assessment are reused
    cacheDays: 7,
    openDataEnabled: true,
    // which configured model is tried first; "" = the order of .env
    preferredModel: "",
});
export const ACCESSIBILITY_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [10, 120],
    cacheDays: [1, 90],
});

const AccessibilitySettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: ACCESSIBILITY_SETTINGS_KEY },
    enabled: { type: Boolean, default: ACCESSIBILITY_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: ACCESSIBILITY_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: ACCESSIBILITY_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: ACCESSIBILITY_DEFAULTS.timeoutSeconds },
    cacheDays: { type: Number, default: ACCESSIBILITY_DEFAULTS.cacheDays },
    openDataEnabled: { type: Boolean, default: ACCESSIBILITY_DEFAULTS.openDataEnabled },
    preferredModel: { type: String, default: ACCESSIBILITY_DEFAULTS.preferredModel },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

export default mongoose.model("AccessibilitySettings", AccessibilitySettingsSchema);
