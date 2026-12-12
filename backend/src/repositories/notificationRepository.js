import Notification from "../models/Notification.js";

// Creates the notification unless this user already has one with the same dedupeKey.
// Atomic (upsert on the unique index): true only for the call that really created it.
const createOnce = async (data) => {
    const { userId, dedupeKey, ...fields } = data;
    const result = await Notification.updateOne(
        { userId, dedupeKey },
        { $setOnInsert: { ...fields, userId, dedupeKey, isRead: false, createdAt: new Date() } },
        { upsert: true },
    );
    return result.upsertedCount > 0;
};

// A deleted notification is only hidden (deleted: true), never removed: its dedupeKey must stay, or the
// scheduler would create the same reminder again at its next pass.
const VISIBLE = { deleted: { $ne: true } };

const filterOf = (userId, { unreadOnly, type } = {}) => ({
    userId,
    ...VISIBLE,
    ...(unreadOnly ? { isRead: false } : {}),
    ...(type ? { type } : {}),
});

const listByUser = (userId, options, skip, limit) =>
    Notification.find(filterOf(userId, options)).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean();

const countByUser = (userId, options) => Notification.countDocuments(filterOf(userId, options));

const countUnread = (userId) => Notification.countDocuments({ userId, isRead: false, ...VISIBLE });

// Only the owner's own notification is ever touched: the filter always has userId.
const markRead = (userId, id) =>
    Notification.findOneAndUpdate({ _id: id, userId, ...VISIBLE }, { $set: { isRead: true, readAt: new Date() } }, { new: true }).lean();

const markUnread = (userId, id) =>
    Notification.findOneAndUpdate({ _id: id, userId, ...VISIBLE }, { $set: { isRead: false }, $unset: { readAt: "" } }, { new: true }).lean();

const markAllRead = (userId) =>
    Notification.updateMany({ userId, isRead: false, ...VISIBLE }, { $set: { isRead: true, readAt: new Date() } });

// true when one of the user's visible notifications was hidden
const removeOne = async (userId, id) => {
    const result = await Notification.updateOne({ _id: id, userId, ...VISIBLE }, { $set: { deleted: true, deletedAt: new Date() } });
    return result.modifiedCount > 0;
};

const removeAll = (userId) => Notification.updateMany({ userId, ...VISIBLE }, { $set: { deleted: true, deletedAt: new Date() } });

// Trip deleted: its reminders have nowhere to go any more.
const removeByTrip = (tripId) => Notification.deleteMany({ tripId });

// Comment removed: the notifications about it are removed too (hard delete: the comment id is never reused).
const removeByComments = (commentIds) => Notification.deleteMany({ commentId: { $in: commentIds } });

export default { removeByComments, createOnce, listByUser, countByUser, countUnread, markRead, markUnread, markAllRead, removeOne, removeAll, removeByTrip };
