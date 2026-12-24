import mongoose from "mongoose";

// AI-011: what an admin changed about the assessment categories. The built-in ones are in the code
// (services/accessibilityRules.js); a row here switches one off / reorders it, or adds a new one.
const AccessibilityCategorySchema = mongoose.Schema({
    key: { type: String, required: true, unique: true },
    labelEn: { type: String, default: "", trim: true, maxlength: 60 },
    labelVi: { type: String, default: "", trim: true, maxlength: 60 },
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 100 },
});

export default mongoose.model("AccessibilityCategory", AccessibilityCategorySchema);
