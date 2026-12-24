import mongoose from "mongoose";

export const ASSESSMENT_RETENTION_DAYS = 90;

// AI-011: one assessment of a destination for ONE person. It holds what they need, so it is private to them.
const AccessibilityAssessmentSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    destinationId: { type: mongoose.Schema.ObjectId, ref: "AccessibilityDestination", required: true },
    // hash of the requirements, the language and the facts: any change of one of them is a new assessment
    cacheKey: { type: String, required: true },
    preferenceSnapshot: {
        requirements: [String],
        customRequirements: [String],
        language: String,
    },
    assessment: { type: mongoose.Schema.Types.Mixed, required: true },
    confidence: { type: Number, default: 0 },
    sourceReferences: { type: [mongoose.Schema.Types.Mixed], default: [] },
    assessedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
});

AccessibilityAssessmentSchema.index({ userId: 1, destinationId: 1, cacheKey: 1, expiresAt: -1 });
AccessibilityAssessmentSchema.index({ assessedAt: 1 }, { expireAfterSeconds: ASSESSMENT_RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model("AccessibilityAssessment", AccessibilityAssessmentSchema);
