import mongoose from "mongoose";

// AI-009: what an applied recovery plan changed. previousSnapshot keeps the original days (and their places), so
// it stays in the history and the change can be undone.
const RecoveryHistorySchema = mongoose.Schema({
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    disruptionId: { type: mongoose.Schema.ObjectId, ref: "TravelDisruption", required: true },
    suggestionId: { type: mongoose.Schema.ObjectId, ref: "RecoverySuggestion" },
    // { days: [{ dayId, number, date, activities: [place documents] }], progress: [progress rows that were removed] }
    previousSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    appliedSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    appliedBy: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
    undoneAt: { type: Date, default: null },
    undoneBy: { type: mongoose.Schema.ObjectId, ref: "User", default: undefined },
});

RecoveryHistorySchema.index({ disruptionId: 1, createdAt: -1 });

const RecoveryHistory = mongoose.model("RecoveryHistory", RecoveryHistorySchema);

export default RecoveryHistory;
