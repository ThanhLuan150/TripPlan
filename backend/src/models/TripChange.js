import mongoose from "mongoose";

// Actions written to the change history of a trip (TRIP-001).
export const CHANGE_ACTIONS = [
    "addPlace",
    "applyAiEdit",
    "applyRoute",
    "applyDayRegeneration",
    "applyRecovery",
    "undoRecovery",
    "inviteMember",
    "revokeInvitation",
    "acceptInvitation",
    "declineInvitation",
    "changeMemberRole",
    "removeMember",
    "leaveTrip",
];

// One line of the change history of a trip: who did what, what changed and when. Only the owner reads it.
const TripChangeSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    actorId: { type: mongoose.Schema.ObjectId, ref: "User" },
    // role of the actor at that moment: "owner", "edit" (or "admin" for an admin action)
    actorRole: { type: String, default: "owner" },
    action: { type: String, enum: CHANGE_ACTIONS, required: true },
    // short, human readable description of the change (a place name, a member and the new role...)
    summary: { type: String, default: "", maxlength: 300 },
    createdAt: { type: Date, default: Date.now },
});

TripChangeSchema.index({ tripId: 1, createdAt: -1 });

const TripChange = mongoose.model("TripChange", TripChangeSchema);

export default TripChange;
