import mongoose from "mongoose";

export const TRAVEL_ASSISTANT_KEY = "travelAssistant";

// what applies until an admin changes it, and the range an admin may choose from
export const TRAVEL_ASSISTANT_DEFAULTS = Object.freeze({
    enabled: true,
    // requests ("ok" answers) one user may make in a rolling hour / 24 hours
    hourlyLimit: 30,
    dailyLimit: 150,
    // how long the provider is given to answer before the request is given up
    timeoutSeconds: 25,
    // one of the configured models (MODEL_NAME / MODEL_FALLBACKS) to try first; "" = the usual order
    preferredModel: "",
});
export const TRAVEL_ASSISTANT_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [5, 60],
});

// One document (key "travelAssistant") with the settings the admin panel edits for the Live Travel Copilot.
// The provider (Gemini), its key and the model list stay in the server's .env: nothing secret is stored here.
const TravelAssistantSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: TRAVEL_ASSISTANT_KEY },
    enabled: { type: Boolean, default: TRAVEL_ASSISTANT_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: TRAVEL_ASSISTANT_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: TRAVEL_ASSISTANT_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: TRAVEL_ASSISTANT_DEFAULTS.timeoutSeconds },
    preferredModel: { type: String, trim: true, default: TRAVEL_ASSISTANT_DEFAULTS.preferredModel },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

const TravelAssistantSettings = mongoose.model("TravelAssistantSettings", TravelAssistantSettingsSchema);

export default TravelAssistantSettings;
