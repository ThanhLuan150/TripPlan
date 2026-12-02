import FavoriteTrip from "../models/FavoriteTrip.js";

// Idempotent: adding twice keeps a single row (the unique index also guards races).
const add = (userId, tripId) =>
    FavoriteTrip.updateOne({ userId, tripId }, { $setOnInsert: { userId, tripId, createdAt: new Date() } }, { upsert: true });

const remove = (userId, tripId) => FavoriteTrip.deleteOne({ userId, tripId });

// Newest favorite first; tripId is populated, deleted trips are filtered by the service.
const findByUser = (userId) => FavoriteTrip.find({ userId }).sort({ createdAt: -1 }).populate("tripId");

// Ids of the trips the user saved (no populate: used to count without loading the trips).
const tripIdsByUser = async (userId) => (await FavoriteTrip.find({ userId }).select("tripId").lean()).map((row) => row.tripId);

export default { add, remove, findByUser, tripIdsByUser };
