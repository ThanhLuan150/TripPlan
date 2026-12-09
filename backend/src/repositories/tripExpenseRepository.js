import TripExpense from "../models/TripExpense.js";

// Every query is scoped to the trip AND the user: an expense of someone else never matches.
// `filter` = { from?: Date, to?: Date, category?: string }
const scope = (tripId, userId, filter = {}) => {
    const query = { tripId: { $eq: tripId }, userId: { $eq: userId } };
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

// number of expenses and users tracking expenses (admin panel: counts only, never the content)
const statsAll = async () => {
    const [count, users] = await Promise.all([TripExpense.countDocuments({}), TripExpense.distinct("userId")]);
    return { count, users: users.length };
};

export default { findByTrip, countByTrip, findOwned, create, update, remove, statsAll };
