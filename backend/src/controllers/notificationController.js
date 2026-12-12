import notificationService from "../services/notificationService.js";
import reminderSettingsService from "../services/reminderSettingsService.js";
import asyncHandler from "../utils/asyncHandler.js";

// Never cached: the list and the badge change when a reminder arrives.
const fresh = (res) => res.set("Cache-Control", "no-store");

const list = asyncHandler(async (req, res) => {
    fresh(res);
    res.status(200).json(await notificationService.list(req.user._id, req.query));
});
const unreadCount = asyncHandler(async (req, res) => {
    fresh(res);
    res.status(200).json(await notificationService.unreadCount(req.user._id));
});
const markRead = asyncHandler(async (req, res) => {
    res.status(200).json(await notificationService.markRead(req.user._id, req.params.id));
});
const markUnread = asyncHandler(async (req, res) => {
    res.status(200).json(await notificationService.markUnread(req.user._id, req.params.id));
});
const markAllRead = asyncHandler(async (req, res) => {
    res.status(200).json(await notificationService.markAllRead(req.user._id));
});
const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await notificationService.remove(req.user._id, req.params.id));
});
const clear = asyncHandler(async (req, res) => {
    res.status(200).json(await notificationService.clear(req.user._id));
});
const getReminderSettings = asyncHandler(async (req, res) => {
    fresh(res);
    res.status(200).json(await reminderSettingsService.get(req.user._id));
});
const saveReminderSettings = asyncHandler(async (req, res) => {
    res.status(200).json(await reminderSettingsService.save(req.user._id, req.body));
});

export default { list, unreadCount, markRead, markUnread, markAllRead, remove, clear, getReminderSettings, saveReminderSettings };
