import mongoose from "mongoose";
import { MEMBER_ROLES } from "./TripMember.js";

// Lifecycle of an invitation to a trip (TRIP-002).
//   pending  -> accepted (the invitee joined: a TripMember was created)
//            -> declined (the invitee said no)
//            -> revoked  (the owner or an admin took it back)
//            -> expired  (nobody answered before expiresAt)
// Only "pending" can change; every other status is final. A person is a member only AFTER accepting.
export const INVITATION_STATUSES = ["pending", "accepted", "declined", "revoked", "expired"];
export const INVITATION_TTL_DAYS = 7;

const TripInvitationSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    inviteeId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    // the owner who sent it
    inviterId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    // the permission the invitee gets when accepting (the existing VIEW / EDIT roles)
    role: { type: String, enum: MEMBER_ROLES, required: true, default: "view" },
    status: { type: String, enum: INVITATION_STATUSES, required: true, default: "pending" },
    expiresAt: { type: Date, required: true },
    respondedAt: Date,
    createdAt: { type: Date, default: Date.now },
});

// at most ONE open invitation per person per trip (also holds under concurrency: E11000)
TripInvitationSchema.index({ tripId: 1, inviteeId: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
// "my invitations"
TripInvitationSchema.index({ inviteeId: 1, status: 1, createdAt: -1 });
// "invitations of a trip"
TripInvitationSchema.index({ tripId: 1, createdAt: -1 });

const TripInvitation = mongoose.model("TripInvitation", TripInvitationSchema);

export default TripInvitation;
