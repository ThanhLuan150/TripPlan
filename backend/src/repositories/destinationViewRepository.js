import DestinationView from "../models/DestinationView.js";

// Every query is scoped to the user: nobody reads or changes another user's history.

// Idempotent: one row per (user, destination); a repeat visit only refreshes viewedAt. Two requests at
// the same moment may both try the insert; the unique index rejects one (E11000), which is fine.
const touch = async (userId, destination, at = new Date()) => {
    try {
        await DestinationView.updateOne({ userId: { $eq: userId }, destination: { $eq: destination } }, { $set: { viewedAt: at } }, { upsert: true });
    } catch (err) {
        if (err?.code !== 11000) {
            throw err;
        }
    }
};

// newest visit first
const listByUser = (userId, limit) =>
    DestinationView.find({ userId: { $eq: userId } }).sort({ viewedAt: -1, _id: -1 }).limit(limit).lean();

// keeps only the newest `keep` rows of the user
const trim = async (userId, keep) => {
    const old = await DestinationView.find({ userId: { $eq: userId } }).sort({ viewedAt: -1, _id: -1 }).skip(keep).select("_id").lean();
    if (old.length > 0) {
        await DestinationView.deleteMany({ _id: { $in: old.map((item) => item._id) } });
    }
};

const removeOwned = (id, userId) => DestinationView.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });

const clearByUser = (userId) => DestinationView.deleteMany({ userId: { $eq: userId } });

export default { touch, listByUser, trim, removeOwned, clearByUser };
