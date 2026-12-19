import User from "../models/User.js";
import UserSuspension from "../models/UserSuspension.js";

const create = (data) => UserSuspension.create(data);

// Newest first.
const listByUser = (userId, limit = 100) => UserSuspension.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();

// Suspended accounts whose end date has passed (indefinite ones have no end).
const findDue = (now, limit = 500) =>
    User.find({ isActive: "suspended", suspendedUntil: { $ne: null, $lte: now } }).limit(limit);

export default { create, listByUser, findDue };
