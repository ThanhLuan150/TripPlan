import mongoose from "mongoose";

export const MAX_SAVED_LANDMARKS = 200;

// AI-014: the personal collection. A copy of the candidate, so it stays when the recognition is removed.
const SavedLandmarkSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    candidateId: { type: mongoose.Schema.ObjectId, required: true },
    landmarkName: { type: String, required: true },
    location: { type: String, default: "" },
    confidence: { type: Number, default: 0 },
    description: { type: String, default: "" },
    sourceReferences: { type: [mongoose.Schema.Types.Mixed], default: [] },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
});

SavedLandmarkSchema.index({ userId: 1, candidateId: 1 }, { unique: true });

export default mongoose.model("SavedLandmark", SavedLandmarkSchema);
