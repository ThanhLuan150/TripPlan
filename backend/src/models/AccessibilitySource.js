import mongoose from "mongoose";

export const SOURCE_STATUSES = ["active", "revoked"];

// AI-011: a source an admin checked (an official site, a venue's own statement, a site visit report).
const AccessibilitySourceSchema = mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    publisher: { type: String, default: "", trim: true, maxlength: 120 },
    url: { type: String, default: "", trim: true, maxlength: 500 },
    // a fact of this source is no longer used this many days after it was verified
    validForDays: { type: Number, default: 180, min: 1, max: 1095 },
    status: { type: String, enum: SOURCE_STATUSES, default: "active" },
    createdBy: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
});

export default mongoose.model("AccessibilitySource", AccessibilitySourceSchema);
