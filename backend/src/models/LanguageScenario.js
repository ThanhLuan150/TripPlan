import mongoose from "mongoose";
import { LEVELS, MAX_DESCRIPTION, MAX_NAME, MAX_PROMPT, SCENARIO_CATEGORIES } from "../services/languageCoachConstants.js";

// AI-013: a situation to practise. Built-in ones carry a `key`; they can be changed or switched off, not deleted.
const LanguageScenarioSchema = mongoose.Schema({
    key: { type: String },
    name: { type: String, required: true, trim: true, maxlength: MAX_NAME },
    nameVi: { type: String, default: "", trim: true, maxlength: MAX_NAME },
    description: { type: String, default: "", trim: true, maxlength: MAX_DESCRIPTION },
    descriptionVi: { type: String, default: "", trim: true, maxlength: MAX_DESCRIPTION },
    category: { type: String, enum: SCENARIO_CATEGORIES, required: true },
    difficulty: { type: String, enum: LEVELS, default: "beginner" },
    // empty = every language the admin switched on
    supportedLanguages: { type: [String], default: [] },
    promptTemplate: { type: String, required: true, maxlength: MAX_PROMPT },
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

LanguageScenarioSchema.index({ key: 1 }, { unique: true, sparse: true });

export default mongoose.model("LanguageScenario", LanguageScenarioSchema);
