import mongoose from "mongoose";

export const DISRUPTION_ASSISTANT_KEY = "disruptionAssistant";

export const DISRUPTION_ASSISTANT_DEFAULTS = Object.freeze({
    enabled: true,
    // answered AI requests (analysis or recovery options) one user may make in a rolling hour / 24 hours
    hourlyLimit: 10,
    dailyLimit: 40,
    timeoutSeconds: 40,
});
export const DISRUPTION_ASSISTANT_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [5, 90],
});

// One document with what the admin panel edits for the disruption assistant (AI-009). No secret is stored here.
const DisruptionAssistantSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: DISRUPTION_ASSISTANT_KEY },
    enabled: { type: Boolean, default: DISRUPTION_ASSISTANT_DEFAULTS.enabled },
    hourlyLimit: { type: Number, default: DISRUPTION_ASSISTANT_DEFAULTS.hourlyLimit },
    dailyLimit: { type: Number, default: DISRUPTION_ASSISTANT_DEFAULTS.dailyLimit },
    timeoutSeconds: { type: Number, default: DISRUPTION_ASSISTANT_DEFAULTS.timeoutSeconds },
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

const DisruptionAssistantSettings = mongoose.model("DisruptionAssistantSettings", DisruptionAssistantSettingsSchema);

export default DisruptionAssistantSettings;
