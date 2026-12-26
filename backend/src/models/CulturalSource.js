import mongoose from "mongoose";
import { CULTURE_CATEGORIES, SOURCE_KINDS, SOURCE_STATUSES } from "../services/culturalConstants.js";

export const MAX_INFORMATION = 4000;

// AI-012: cultural information an admin checked and approved. The AI is grounded on `information`.
const CulturalSourceSchema = mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    publisher: { type: String, default: "", trim: true, maxlength: 120 },
    url: { type: String, default: "", trim: true, maxlength: 500 },
    // only an "official" source may back a statement about the law
    kind: { type: String, enum: SOURCE_KINDS, default: "reputable" },
    // "" = applies to every country
    countryCode: { type: String, default: "", uppercase: true, maxlength: 2 },
    // empty = every category
    categories: { type: [{ type: String, enum: CULTURE_CATEGORIES }], default: [] },
    information: { type: String, required: true, trim: true, maxlength: MAX_INFORMATION },
    status: { type: String, enum: SOURCE_STATUSES, default: "active" },
    createdBy: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

CulturalSourceSchema.index({ status: 1, countryCode: 1 });

export default mongoose.model("CulturalSource", CulturalSourceSchema);
