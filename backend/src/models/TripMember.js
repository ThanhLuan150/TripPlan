import mongoose from "mongoose";

// What a member of a trip may do (TRIP-001). The owner is NOT a member: the owner is Tripplan.userId and
// always has full control. "view" = read the trip; "edit" = read and change the itinerary.
export const MEMBER_ROLES = ["view", "edit"];

const TripMemberSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    role: { type: String, enum: MEMBER_ROLES, required: true, default: "view" },
    // the owner who invited the member
    invitedBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

// one membership per person per trip (also makes a double invite impossible under concurrency)
TripMemberSchema.index({ tripId: 1, userId: 1 }, { unique: true });
// "trips shared with me"
TripMemberSchema.index({ userId: 1, createdAt: -1 });

const TripMember = mongoose.model("TripMember", TripMemberSchema);

export default TripMember;
