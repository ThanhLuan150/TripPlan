import PostComment from "../models/PostComment.js";

const create = async (tripId, userId, content) => (await PostComment.create({ tripId, userId, content })).toObject();

const findById = (id) => PostComment.findById(id).lean();

// Oldest first, so a conversation reads top to bottom.
const listByTrip = (tripId, skip, limit) => PostComment.find({ tripId }).sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit).lean();

const countByTrip = (tripId) => PostComment.countDocuments({ tripId });

// { tripId: count } for a page of trips, in one query.
const countByTrips = async (tripIds) => {
    if (tripIds.length === 0) {
        return {};
    }
    const rows = await PostComment.aggregate([{ $match: { tripId: { $in: tripIds } } }, { $group: { _id: "$tripId", count: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((row) => [String(row._id), row.count]));
};

const deleteById = (id) => PostComment.deleteOne({ _id: id });

export default { create, findById, listByTrip, countByTrip, countByTrips, deleteById };
