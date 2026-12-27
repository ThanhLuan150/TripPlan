import mongoose from "mongoose";

export const LANGUAGE_COACH_SETTINGS_KEY = "language-coach";

export const LANGUAGE_COACH_DEFAULTS = Object.freeze({
    enabled: true,
    // AI calls (opening line or reply), per person in a rolling hour / 24 hours
    hourlyLimit: 60,
    dailyLimit: 200,
    timeoutSeconds: 60,
    // answers one session accepts
    maxTurns: 20,
    preferredModel: "",
});
export const LANGUAGE_COACH_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [10, 120],
    maxTurns: [3, 50],
});

const LanguageCoachSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: LANGUAGE_COACH_SETTINGS_KEY },
    enabled: { type: Boolean, default: LANGUAGE_COACH_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: LANGUAGE_COACH_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: LANGUAGE_COACH_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: LANGUAGE_COACH_DEFAULTS.timeoutSeconds },
    maxTurns: { type: Number, default: LANGUAGE_COACH_DEFAULTS.maxTurns },
    preferredModel: { type: String, default: LANGUAGE_COACH_DEFAULTS.preferredModel },
    // languages offered for practice; unset = the default list
    targetLanguages: { type: [String], default: undefined },
    // [{ key, enabled, instruction }]; unset = all levels with the default instructions
    levels: { type: [{ _id: false, key: String, enabled: Boolean, instruction: String }], default: undefined },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

export default mongoose.model("LanguageCoachSettings", LanguageCoachSettingsSchema);
