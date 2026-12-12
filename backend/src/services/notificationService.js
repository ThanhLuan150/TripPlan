import mongoose from "mongoose";
import notificationRepository from "../repositories/notificationRepository.js";
import HttpError from "../utils/HttpError.js";
import { NOTIFICATION_TYPES } from "../models/Notification.js";

// The notification center of ONE account: its schedule reminders (history), the unread count (badge),
// read / unread, delete. Every function takes the id of the CALLER; a notification of somebody else
// looks like a missing one (404).

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;

const toInt = (value, fallback, min, max) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

const card = (n) => ({
    id: String(n._id),
    type: n.type ?? null,
    tripId: n.tripId ? String(n.tripId) : null,
    tripDayId: n.tripDayId ? String(n.tripDayId) : null,
    data: n.data ?? {},
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt ?? null,
    readAt: n.readAt ?? null,
});

const checkId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(404, "Notification not found");
    }
};

// ?page &limit (max 50) &unread=true &type=trip_start|trip_end|daily_itinerary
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
    return { items: items.map(card), page, limit, total, unreadCount };
};

const unreadCount = async (userId) => ({ unreadCount: await notificationRepository.countUnread(userId) });

const found = (notification) => {
    if (!notification) {
        throw new HttpError(404, "Notification not found");
    }
    return card(notification);
};

const markRead = async (userId, id) => {
    checkId(id);
    return { notification: found(await notificationRepository.markRead(userId, id)), ...(await unreadCount(userId)) };
};

const markUnread = async (userId, id) => {
    checkId(id);
    return { notification: found(await notificationRepository.markUnread(userId, id)), ...(await unreadCount(userId)) };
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
