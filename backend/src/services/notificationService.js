import mongoose from "mongoose";
import notificationRepository from "../repositories/notificationRepository.js";
import userRepository from "../repositories/userRepository.js";
import HttpError from "../utils/HttpError.js";
import { NOTIFICATION_TYPES } from "../models/Notification.js";

// The notification center of ONE account: its schedule reminders and community activity (history), the unread count (badge),
// read / unread, delete. Every function takes the id of the CALLER; a notification of somebody else
// looks like a missing one (404).

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;

const toInt = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

// who did it (activity only): the public card of the account, read live so a new name / photo shows at once;
// null for reminders and for an account that is gone
const card = (n, actors = new Map()) => ({
    id: String(n._id),
    type: n.type ?? null,
    tripId: n.tripId ? String(n.tripId) : null,
    tripDayId: n.tripDayId ? String(n.tripDayId) : null,
    commentId: n.commentId ? String(n.commentId) : null,
    actor: n.actorId ? (actors.get(String(n.actorId)) ?? null) : null,
    data: n.data ?? {},
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt ?? null,
    readAt: n.readAt ?? null,
});

const actorsOf = async (rows) => {
    const ids = [...new Set(rows.map((row) => row.actorId).filter(Boolean).map(String))];
    const users = ids.length ? await userRepository.findCardsByIds(ids) : [];
    return new Map(users.map((user) => [String(user._id), { id: String(user._id), fullname: user.fullname || user.username, image: user.image ?? "" }]));
};

const checkId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(404, "Notification not found");
    }
};

// ?page &limit (max 50) &unread=true &type=<one of NOTIFICATION_TYPES>
const list = async (userId, query = {}) => {
    const page = toInt(query.page, 1, 1, 100000);
    const limit = toInt(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    if (query.type !== undefined && !NOTIFICATION_TYPES.includes(query.type)) {
        throw new HttpError(400, "Unknown notification type");
    }
    const options = { unreadOnly: query.unread === "true" || query.unread === true, type: query.type };
    const [items, total, unreadCount] = await Promise.all([
        notificationRepository.listByUser(userId, options, (page - 1) * limit, limit),
        notificationRepository.countByUser(userId, options),
        notificationRepository.countUnread(userId),
    ]);
    const actors = await actorsOf(items);
    return { items: items.map((item) => card(item, actors)), page, limit, total, unreadCount };
};

const unreadCount = async (userId) => ({ unreadCount: await notificationRepository.countUnread(userId) });

const found = async (notification) => {
    if (!notification) {
        throw new HttpError(404, "Notification not found");
    }
    return card(notification, await actorsOf([notification]));
};

const markRead = async (userId, id) => {
    checkId(id);
    return { notification: await found(await notificationRepository.markRead(userId, id)), ...(await unreadCount(userId)) };
};

const markUnread = async (userId, id) => {
    checkId(id);
    return { notification: await found(await notificationRepository.markUnread(userId, id)), ...(await unreadCount(userId)) };
};

const markAllRead = async (userId) => {
    await notificationRepository.markAllRead(userId);
    return { message: "All notifications marked as read", unreadCount: 0 };
};

const remove = async (userId, id) => {
    checkId(id);
    if (!(await notificationRepository.removeOne(userId, id))) {
        throw new HttpError(404, "Notification not found");
    }
    return { message: "Notification deleted", ...(await unreadCount(userId)) };
};

const clear = async (userId) => {
    await notificationRepository.removeAll(userId);
    return { message: "All notifications deleted", unreadCount: 0 };
};

export default { list, unreadCount, markRead, markUnread, markAllRead, remove, clear };
