import Video from "../models/Video.js";
import Showcase from "../models/Showcase.js";
import Announcement from "../models/Announcement.js";
import Setting, { SETTINGS_KEY } from "../models/Setting.js";
import ActivityLog from "../models/ActivityLog.js";
import ContentReport from "../models/ContentReport.js";

// Queries over the collections the admin panel owns: videos, announcements,
// settings, activity log and reported content.

// ---- videos ----------------------------------------------------------------

const listVideos = (limit) => Video.find({}).sort({ createdAt: -1 }).limit(limit).lean();

// what the app shows: published only, optionally just the home-page ones
const listPublishedVideos = ({ home = false } = {}) =>
    Video.find({ status: "published", ...(home ? { showOnHome: true } : {}) })
        .sort({ createdAt: -1 })
        .lean();

const createVideo = (data) => Video.create(data);

const updateVideo = (id, update) =>
    Video.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();

const deleteVideo = (id) => Video.findByIdAndDelete(id).lean();

// ---- home page pictures ----------------------------------------------------

const SHOWCASE_ORDER = { sortOrder: 1, createdAt: -1 };

const listShowcase = (limit) => Showcase.find({}).sort(SHOWCASE_ORDER).limit(limit).lean();

// what the app shows
const listPublishedShowcase = () => Showcase.find({ status: "published" }).sort(SHOWCASE_ORDER).lean();

const createShowcase = (data) => Showcase.create(data);

const updateShowcase = (id, update) =>
    Showcase.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();

const deleteShowcase = (id) => Showcase.findByIdAndDelete(id).lean();

const countShowcase = () => Showcase.countDocuments({});

// ---- announcements -----------------------------------------------------------

const listAnnouncements = (limit) => Announcement.find({}).sort({ publishAt: -1 }).limit(limit).lean();

// what the app shows: published and already due
// `excluded`: categories the reader turned off (never includes the mandatory "system")
const listVisibleAnnouncements = (now, excluded = []) =>
    Announcement.find({ status: "published", publishAt: { $lte: now }, ...(excluded.length ? { category: { $nin: excluded } } : {}) })
        .sort({ publishAt: -1 })
        .limit(100)
        .lean();

const createAnnouncement = (data) => Announcement.create(data);

const updateAnnouncement = (id, update) =>
    Announcement.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).lean();

const deleteAnnouncement = (id) => Announcement.findByIdAndDelete(id).lean();

// ---- settings ----------------------------------------------------------------

// the settings document, created with its defaults the first time
const getSettings = () =>
    Setting.findOneAndUpdate({ key: SETTINGS_KEY }, { $setOnInsert: { key: SETTINGS_KEY } }, { upsert: true, new: true }).lean();

const saveSettings = (update) =>
    Setting.findOneAndUpdate(
        { key: SETTINGS_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { upsert: true, new: true, runValidators: true },
    ).lean();

// ---- activity log --------------------------------------------------------------

const listLogs = (limit) => ActivityLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();

const listLogsByActor = (actorId, limit) => ActivityLog.find({ actorId }).sort({ createdAt: -1 }).limit(limit).lean();

const createLog = (data) => ActivityLog.create(data);

// ---- reported content ----------------------------------------------------------

const listReports = (limit) => ContentReport.find({}).sort({ createdAt: -1 }).limit(limit).lean();

// All the reports of one type, newest first (the reported comments are grouped from them).
const listReportsByType = (type, limit) => ContentReport.find({ type }).sort({ createdAt: -1 }).limit(limit).lean();

// Answers every pending report of one record at once (the admin acted on the record itself).
const settleReportsOfTarget = (type, targetId, status, adminId) =>
    ContentReport.updateMany({ type, targetId, status: "pending" }, { $set: { status, decidedBy: adminId, decidedAt: new Date() } });

const countPendingReports = () => ContentReport.countDocuments({ status: "pending" });

// ---- analytics (ADMIN-005): reports of content, counted in the database --------------------

const receivedBetween = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

const countReports = () => ContentReport.countDocuments({});

const countReportsBetween = (from, to) => ContentReport.countDocuments(receivedBetween(from, to));

// [{ _id: "yyyy-mm-dd", value }] of the reports received in the period
const reportsPerDay = (from, to) =>
    ContentReport.aggregate([
        { $match: receivedBetween(from, to) },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, value: { $sum: 1 } } },
    ]);

// [{ _id: status | reason | type, value }] of the reports received in the period
const reportsGroupedBy = (field, from, to) =>
    ContentReport.aggregate([{ $match: receivedBetween(from, to) }, { $group: { _id: `$${field}`, value: { $sum: 1 } } }]);

const createReport = (data) => ContentReport.create(data);

// Has this user already reported that record (e.g. a post)?
const reportExists = async (reporterId, type, targetId) => Boolean(await ContentReport.exists({ reporterId, type, targetId }));

const decideReport = (id, status, adminId) =>
    ContentReport.findByIdAndUpdate(
        id,
        { $set: { status, decidedBy: adminId, decidedAt: new Date() } },
        { new: true },
    ).lean();

// ---- moderation history (reports an admin already decided) ---------------------

const DECISIONS = ["approved", "rejected"];
const DECIDED = { $in: DECISIONS };

// Decided reports, newest decision first. `status`: approved | rejected; `from` / `to`: bounds of decidedAt.
const listDecidedReports = ({ status, from, to, limit }) => {
    // only a literal of DECISIONS reaches the query, never the caller's value itself (no operator injection)
    const filter = { status: DECISIONS.find((decision) => decision === status) ?? DECIDED };
    if (from || to) {
        filter.decidedAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    }
    return ContentReport.find(filter)
        .sort({ decidedAt: -1, createdAt: -1 })
        .limit(limit)
        .populate("decidedBy", "fullname username")
        .lean();
};

const findDecidedReport = (id) =>
    ContentReport.findOne({ _id: String(id), status: DECIDED }).populate("decidedBy", "fullname username").lean();

// What the admin's decision wrote to the activity log (moderate / removePost), from `from` for `ms` milliseconds.
const listDecisionLogs = (actorId, actions, from, ms) =>
    ActivityLog.find({ actorId, action: { $in: actions }, createdAt: { $gte: from, $lte: new Date(from.getTime() + ms) } })
        .sort({ createdAt: 1 })
        .lean();

export default {
    listVideos,
    listPublishedVideos,
    createVideo,
    updateVideo,
    deleteVideo,
    listShowcase,
    listPublishedShowcase,
    createShowcase,
    updateShowcase,
    deleteShowcase,
    countShowcase,
    listAnnouncements,
    listVisibleAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    getSettings,
    saveSettings,
    listLogs,
    listLogsByActor,
    createLog,
    listReports,
    countPendingReports,
    countReports,
    countReportsBetween,
    reportsPerDay,
    reportsGroupedBy,
    listReportsByType,
    settleReportsOfTarget,
    createReport,
    reportExists,
    decideReport,
    listDecidedReports,
    findDecidedReport,
    listDecisionLogs,
};
