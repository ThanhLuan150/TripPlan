import TripExpense, { SHARED_SPLIT_TYPES } from "../models/TripExpense.js";

// Every query is scoped to the trip AND the user: an expense of someone else never matches.
// `filter` = { from?: Date, to?: Date, category?: string }
const scope = (tripId, userId, filter = {}) => {
    // group expenses (TRIP-003) are never part of the personal tracker
    const query = { tripId: { $eq: tripId }, userId: { $eq: userId }, splitType: { $nin: SHARED_SPLIT_TYPES } };
    if (filter.from || filter.to) {
        query.date = { ...(filter.from && { $gte: filter.from }), ...(filter.to && { $lte: filter.to }) };
    }
    if (filter.category) {
        query.category = { $eq: filter.category };
    }
    return query;
};

// newest day first, then newest entry first
const findByTrip = (tripId, userId, filter) => TripExpense.find(scope(tripId, userId, filter)).sort({ date: -1, createdAt: -1, _id: -1 });

const countByTrip = (tripId, userId) => TripExpense.countDocuments(scope(tripId, userId));

const findOwned = (id, tripId, userId) => TripExpense.findOne({ _id: id, ...scope(tripId, userId) });

const create = (data) => TripExpense.create(data);

const update = (id, data) => TripExpense.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true });

const remove = (id) => TripExpense.findByIdAndDelete(id);

// ---- group expenses (TRIP-003): visible to every member of the trip, not only to their author ----
const sharedScope = (tripId) => ({ tripId: { $eq: tripId }, splitType: { $in: SHARED_SPLIT_TYPES } });

const findShared = (tripId) => TripExpense.find(sharedScope(tripId)).sort({ date: -1, createdAt: -1, _id: -1 }).lean();

const countShared = (tripId) => TripExpense.countDocuments(sharedScope(tripId));

const findSharedById = (id, tripId) => TripExpense.findOne({ _id: id, ...sharedScope(tripId) }).lean();

// number of expenses and users tracking expenses (admin panel: counts only, never the content)
const statsAll = async () => {
    const personal = { splitType: { $nin: SHARED_SPLIT_TYPES } };
    const [count, users, shared] = await Promise.all([
        TripExpense.countDocuments(personal),
        TripExpense.distinct("userId", personal),
        TripExpense.countDocuments({ splitType: { $in: SHARED_SPLIT_TYPES } }),
    ]);
    return { count, users: users.length, shared };
};

export default { findByTrip, countByTrip, findOwned, create, update, remove, statsAll, findShared, countShared, findSharedById };
