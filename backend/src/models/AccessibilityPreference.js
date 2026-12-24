import mongoose from "mongoose";

export const MAX_CUSTOM_REQUIREMENTS = 5;
export const MAX_CUSTOM_LENGTH = 120;

// AI-011: what one person needs from a place. PRIVATE: only that person ever reads it, and no medical reason is asked.
const AccessibilityPreferenceSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true, unique: true },
    requirements: { type: [String], default: [] },
    customRequirements: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

export default mongoose.model("AccessibilityPreference", AccessibilityPreferenceSchema);
