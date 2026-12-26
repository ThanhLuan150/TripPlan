import mongoose from "mongoose";
import { GUIDE_STATUSES } from "../services/culturalConstants.js";

// AI-012: one generated guide of one person. `content` keeps the statements with the ids of the sources they cite;
// what a statement is allowed to claim is worked out again on every read, so a revoked source stops counting at once.
const CulturalGuideSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    destinationId: { type: String, required: true },
    destinationName: { type: String, required: true, maxlength: 120 },
    countryCode: { type: String, required: true, maxlength: 2 },
    language: { type: String, required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", default: null },
    startDate: { type: String, default: "" },
    endDate: { type: String, default: "" },
    activities: { type: [String], default: [] },
    pointsOfInterest: { type: [String], default: [] },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    sourceReferences: { type: [mongoose.Schema.Types.Mixed], default: [] },
    cacheKey: { type: String, required: true },
    saved: { type: Boolean, default: false },
    status: { type: String, enum: GUIDE_STATUSES, default: "visible" },
    flags: { type: [String], default: [] },
    generatedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
});

CulturalGuideSchema.index({ userId: 1, saved: 1, generatedAt: -1 });
CulturalGuideSchema.index({ userId: 1, cacheKey: 1 });
CulturalGuideSchema.index({ generatedAt: -1 });

export default mongoose.model("CulturalGuide", CulturalGuideSchema);
