import mongoose from "mongoose";

export const FOOD_SETTINGS_KEY = "foodIntelligence";

export const FOOD_DEFAULTS = Object.freeze({
    enabled: true,
    // answered AI requests (menu analyses and dish questions) one user may make in a rolling hour / 24 hours
    hourlyLimit: 20,
    dailyLimit: 60,
    timeoutSeconds: 60,
    // upload limit of one menu photo
    maxImageMb: 5,
    // the photo is deleted this many days after the upload (the dishes read from it are kept)
    retentionDays: 30,
    // which configured model is tried first; "" = the order of .env
    preferredModel: "",
});
export const FOOD_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [10, 120],
    maxImageMb: [1, 10],
    retentionDays: [1, 365],
});

// One document with what the admin panel edits for AI-010. No secret is stored here.
const FoodIntelligenceSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: FOOD_SETTINGS_KEY },
    enabled: { type: Boolean, default: FOOD_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: FOOD_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: FOOD_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: FOOD_DEFAULTS.timeoutSeconds },
    maxImageMb: { type: Number, default: FOOD_DEFAULTS.maxImageMb },
    retentionDays: { type: Number, default: FOOD_DEFAULTS.retentionDays },
    preferredModel: { type: String, default: FOOD_DEFAULTS.preferredModel },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

const FoodIntelligenceSettings = mongoose.model("FoodIntelligenceSettings", FoodIntelligenceSettingsSchema);

export default FoodIntelligenceSettings;
