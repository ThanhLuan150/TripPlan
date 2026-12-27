import mongoose from "mongoose";

// AI-014: one landmark the photo may show. A recognition has none (unknown) or several of them.
const LandmarkCandidateSchema = mongoose.Schema({
    recognitionId: { type: mongoose.Schema.ObjectId, ref: "LandmarkRecognition", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    position: { type: Number, default: 0 },
    landmarkName: { type: String, required: true },
    location: { type: String, default: "" },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    // what in the photo suggests this landmark
    description: { type: String, default: "" },
    // [{ id, type: "curated"|"wikipedia", name, publisher, url, excerpt }]; the excerpt grounds follow-up answers
    sourceReferences: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // { details: { <section>: [{ text, sourceIds }] }, nearby: [{ name, distanceM, url }] }
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
});

LandmarkCandidateSchema.index({ recognitionId: 1, position: 1 });

export default mongoose.model("LandmarkCandidate", LandmarkCandidateSchema);
