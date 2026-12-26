import mongoose from "mongoose";

// AI-012: a question a person asked and the answer they got. Private to that person.
const CulturalQuerySchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", default: null },
    question: { type: String, required: true, maxlength: 500 },
    answer: { type: mongoose.Schema.Types.Mixed, required: true },
    destinationId: { type: String, required: true },
    destinationName: { type: String, required: true, maxlength: 120 },
    countryCode: { type: String, required: true, maxlength: 2 },
    language: { type: String, required: true },
    sourceReferences: { type: [mongoose.Schema.Types.Mixed], default: [] },
    flags: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
});

CulturalQuerySchema.index({ userId: 1, createdAt: -1 });
CulturalQuerySchema.index({ createdAt: -1 });

export default mongoose.model("CulturalQuery", CulturalQuerySchema);
