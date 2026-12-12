import TripMember from "../models/TripMember.js";

// Every query is scoped to the trip: a membership of another trip never matches.
const findByTrip = (tripId) => TripMember.find({ tripId }).sort({ createdAt: 1, _id: 1 }).lean();

const findOne = (tripId, userId) => TripMember.findOne({ tripId, userId }).lean();

const countByTrip = (tripId) => TripMember.countDocuments({ tripId });

// Atomic: the unique index (tripId, userId) rejects a second invite of the same person (E11000).
const create = (data) => TripMember.create(data);

const setRole = (tripId, userId, role) =>
    TripMember.findOneAndUpdate({ tripId, userId }, { $set: { role, updatedAt: new Date() } }, { new: true }).lean();

// true when a membership was removed
const remove = async (tripId, userId) => (await TripMember.deleteOne({ tripId, userId })).deletedCount > 0;

// all memberships of a trip are dropped (nobody keeps access to a trip that is gone)
const removeAllByTrip = (tripId) => TripMember.deleteMany({ tripId });

// trips shared with this user, newest first
const findByUser = (userId) => TripMember.find({ userId }).sort({ createdAt: -1, _id: -1 }).lean();

const countByTrips = async (tripIds) => {
    if (!tripIds.length) {
        return {};
    }
    const rows = await TripMember.aggregate([{ $match: { tripId: { $in: tripIds } } }, { $group: { _id: "$tripId", n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((row) => [String(row._id), row.n]));
};

export default { findByTrip, findOne, countByTrip, create, setRole, remove, removeAllByTrip, findByUser, countByTrips };
