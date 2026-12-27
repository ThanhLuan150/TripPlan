import mongoose from "mongoose";

export const MAX_LANDMARK_QUESTION = 300;

// AI-014: one follow-up question about a candidate and its answer.
const LandmarkConversationSchema = mongoose.Schema({
    recognitionId: { type: mongoose.Schema.ObjectId, ref: "LandmarkRecognition", required: true },
    candidateId: { type: mongoose.Schema.ObjectId, ref: "LandmarkCandidate", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    question: { type: String, required: true, maxlength: MAX_LANDMARK_QUESTION },
    // "" when the trusted sources do not answer it (grounded false)
    answer: { type: String, default: "" },
    grounded: { type: Boolean, default: false },
    sourceIds: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
});

LandmarkConversationSchema.index({ recognitionId: 1, createdAt: 1 });

export default mongoose.model("LandmarkConversation", LandmarkConversationSchema);
