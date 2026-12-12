import mongoose from "mongoose";
import TripInvitation from "../models/TripInvitation.js";

const validId = (id) => mongoose.isValidObjectId(id);

const create = (data) => TripInvitation.create(data);

const findById = (id) => (validId(id) ? TripInvitation.findById(id).lean() : null);

// the open invitation of one person to one trip (it may already be past expiresAt: the service decides)
const findPending = (tripId, inviteeId) => TripInvitation.findOne({ tripId, inviteeId, status: "pending" }).lean();

// newest first; every status, so the owner also sees what happened to older invitations
const listByTrip = (tripId, limit = 50) => TripInvitation.find({ tripId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();

const listPendingByInvitee = (inviteeId) => TripInvitation.find({ inviteeId, status: "pending" }).sort({ createdAt: -1, _id: -1 }).lean();

const countPendingByInvitee = (inviteeId, now = new Date()) =>
    TripInvitation.countDocuments({ inviteeId, status: "pending", expiresAt: { $gt: now } });

// invitations that still hold a place on the trip
const countOpenByTrip = (tripId, now = new Date()) => TripInvitation.countDocuments({ tripId, status: "pending", expiresAt: { $gt: now } });

// Atomic pending -> status: only ONE of two concurrent answers wins. null when it was no longer pending.
const transition = (id, status, extra = {}) =>
    TripInvitation.findOneAndUpdate({ _id: id, status: "pending" }, { $set: { status, respondedAt: new Date(), ...extra } }, { new: true }).lean();

// Background cleanup: every pending invitation past its date becomes "expired". Returns how many.
const expireDue = async (now = new Date()) =>
    (await TripInvitation.updateMany({ status: "pending", expiresAt: { $lte: now } }, { $set: { status: "expired", respondedAt: now } })).modifiedCount;

// Admin statistics: number of invitations per status; a pending one past its date counts as expired.
const countByStatus = async (now = new Date()) => {
    const rows = await TripInvitation.aggregate([
        { $project: { status: { $cond: [{ $and: [{ $eq: ["$status", "pending"] }, { $lte: ["$expiresAt", now] }] }, "expired", "$status"] } } },
        { $group: { _id: "$status", n: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id, row.n]));
};

const removeAllByTrip = (tripId) => TripInvitation.deleteMany({ tripId });

export default { create, findById, findPending, listByTrip, listPendingByInvitee, countPendingByInvitee, countOpenByTrip, transition, expireDue, countByStatus, removeAllByTrip };
