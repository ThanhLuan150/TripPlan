import mongoose from "mongoose";

export const LANDMARK_SETTINGS_KEY = "landmark";

export const LANDMARK_DEFAULTS = Object.freeze({
    enabled: true,
    // the public encyclopedia as a reference source, next to the admin's own sources
    wikipediaEnabled: true,
    // answered AI requests (recognitions and questions) one user may make in a rolling hour / 24 hours
    hourlyLimit: 15,
    dailyLimit: 50,
    timeoutSeconds: 60,
    maxImageMb: 5,
    // the photo is deleted this many days after the upload (what was recognised is kept)
    retentionDays: 30,
    maxCandidates: 3,
    // which configured model is tried first; "" = the order of .env
    preferredModel: "",
});
export const LANDMARK_BOUNDS = Object.freeze({
    hourlyLimit: [1, 1000],
    dailyLimit: [1, 10000],
    timeoutSeconds: [10, 120],
    maxImageMb: [1, 10],
    retentionDays: [1, 365],
    maxCandidates: [1, 5],
});

// One document with what the admin panel edits for AI-014. No secret is stored here.
const LandmarkSettingsSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true, default: LANDMARK_SETTINGS_KEY },
    ...Object.fromEntries(Object.entries(LANDMARK_DEFAULTS).map(([name, value]) => [name, { type: value.constructor, default: value }])),
    updatedAt: { type: Date, default: undefined },
    updatedBy: { type: String, default: "" },
});

export default mongoose.model("LandmarkSettings", LandmarkSettingsSchema);
