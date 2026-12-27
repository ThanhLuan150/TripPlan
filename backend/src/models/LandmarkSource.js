import mongoose from "mongoose";

export const LANDMARK_SOURCE_STATUSES = ["active", "revoked"];
export const MAX_SOURCE_INFORMATION = 4000;
export const MAX_SOURCE_LANDMARKS = 20;

// AI-014: information about landmarks an admin checked and approved.
const LandmarkSourceSchema = mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    publisher: { type: String, default: "", trim: true, maxlength: 120 },
    url: { type: String, default: "", trim: true, maxlength: 500 },
    // the names the landmarks it covers are known by
    landmarks: { type: [String], default: [] },
    information: { type: String, required: true, trim: true, maxlength: MAX_SOURCE_INFORMATION },
    status: { type: String, enum: LANDMARK_SOURCE_STATUSES, default: "active" },
    createdBy: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

LandmarkSourceSchema.index({ status: 1 });

export default mongoose.model("LandmarkSource", LandmarkSourceSchema);
