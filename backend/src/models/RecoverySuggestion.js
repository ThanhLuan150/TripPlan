import mongoose from "mongoose";

// AI-009: one recovery scenario proposed for a disruption. Nothing is changed until the user applies it.
export const RECOVERY_SCENARIOS = ["minor_adjust", "replace", "move", "skip"];
export const SUGGESTION_STATUSES = ["proposed", "applied", "undone"];

const RecoverySuggestionSchema = mongoose.Schema({
    disruptionId: { type: mongoose.Schema.ObjectId, ref: "TravelDisruption", required: true },
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    scenario: { type: String, enum: RECOVERY_SCENARIOS, required: true },
    title: { type: String, default: "" },
    impactSummary: { type: String, default: "" },
    // validated operations on the itinerary (move / skip / replace / reorder)
    proposedChanges: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // the AI's estimate in minutes (+ takes longer, - saves time); null = not estimated
    timeImpactMinutes: { type: Number, default: null },
    pros: { type: [String], default: [] },
    cons: { type: [String], default: [] },
    // what the user still has to check themselves
    verify: { type: [String], default: [] },
    // fingerprint of the itinerary the scenario was made for: a changed itinerary refuses to apply
    baseFingerprint: { type: String, required: true },
    status: { type: String, enum: SUGGESTION_STATUSES, default: "proposed" },
    createdAt: { type: Date, default: Date.now },
});

RecoverySuggestionSchema.index({ disruptionId: 1, createdAt: 1 });

const RecoverySuggestion = mongoose.model("RecoverySuggestion", RecoverySuggestionSchema);

export default RecoverySuggestion;
