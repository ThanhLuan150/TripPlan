import User from "../models/User.js";
import { keywordPattern } from "../utils/searchPattern.js";

const findById = (id) => User.findById(id);

// Name and photo of these accounts (a post author).
const findCardsByIds = (ids) => User.find({ _id: { $in: ids } }).select("fullname username image").lean();

// Active accounts with these (lowercase) usernames, for @mentions: only what a notification needs.
const findActiveByUsernames = (usernames) =>
    User.find({ username: { $in: usernames }, isActive: "active" }).select("username isActive notificationPreferences").lean();

// Active accounts whose username starts with `prefix` (already validated: letters, digits . _ -), for the
// @mention autocomplete: only what a suggestion shows.
const findMentionable = (prefix, limit) =>
    User.find({ username: { $regex: `^${prefix.replace(/[.-]/g, "\\$&")}`, $options: "i" }, isActive: "active" })
        .sort({ username: 1 })
        .limit(limit)
        .select("fullname username image isActive")
        .lean();

// The active accounts among these ids (the @mention suggestions of a conversation).
const findMentionableByIds = (ids) => User.find({ _id: { $in: ids }, isActive: "active" }).select("fullname username image isActive").lean();

// Accounts that can receive reminders (the scheduler): their schedule settings only.
const findActiveReminderTargets = (ids) =>
    User.find({ _id: { $in: ids }, isActive: "active" }).select("reminderSettings").lean();

const findByUsername = (username) => User.findOne({ username: username?.toLowerCase() });

const findByEmail = (email) => User.findOne({ email: email?.toLowerCase() });

const findByUsernameOrEmail = (username, email) =>
    User.findOne({
        $or: [
            { username: username?.toLowerCase() },
            { email: email?.toLowerCase() },
        ],
    });

// Password reset: the account that holds this (hashed) link token
const findByResetTokenHash = (resetTokenHash) => User.findOne({ resetTokenHash });

const create = (data) => User.create(data);

const updateById = (id, update) => User.findByIdAndUpdate(id, update, { new: true });

const incrementExperience = (id, points) =>
    User.findByIdAndUpdate(id, { $inc: { experience: points } }, { new: true });

// "Điểm cao nhất" ranking
const topByExperience = (limit = 100) =>
    User.aggregate([
        { $match: { isActive: "active", role: { $ne: "admin" } } },
        { $sort: { experience: -1 } },
        { $limit: limit },
        { $project: { _id: "$_id", fullname: "$fullname", experience: "$experience", image: "$image" } },
    ]);

// People search: usable accounts (not admins, not the caller) whose display name contains the
// keyword (case and accent insensitive, never a raw regular expression), most experienced first.
const searchPeople = async ({ keyword, excludeId, skip, limit }) => {
    const filter = {
        isActive: "active",
        role: { $ne: "admin" },
        _id: { $ne: excludeId },
        fullname: new RegExp(keywordPattern(keyword), "i"),
    };
    const [items, total] = await Promise.all([
        User.find(filter).sort({ experience: -1, _id: 1 }).skip(skip).limit(limit).select("fullname image experience").lean(),
        User.countDocuments(filter),
    ]);
    return { items, total };
};

// Global search: usable accounts (not admins, not the caller) whose display name or username contains the
// keyword. Only public profile fields are selected: never the email, phone or address.
const nameFilter = (keyword) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    return { isActive: "active", role: { $ne: "admin" }, $or: [{ fullname: pattern }, { username: pattern }] };
};

const searchProfiles = async ({ keyword, excludeId, skip, limit }) => {
    const filter = { ...nameFilter(keyword), _id: { $ne: excludeId } };
    const [items, total] = await Promise.all([
        User.find(filter).sort({ experience: -1, _id: 1 }).skip(skip).limit(limit).select("fullname username image experience").lean(),
        User.countDocuments(filter),
    ]);
    return { items, total };
};

// ids of the usable accounts whose name or username contains the keyword (to find posts by author)
const findIdsByName = async (keyword, max = 50) => {
    const rows = await User.find(nameFilter(keyword)).limit(max).select("_id").lean();
    return rows.map((row) => row._id);
};

// Cards of these accounts, in the order of `ids`; accounts that are not active are left out.
const findPeopleByIds = async (ids) => {
    const rows = await User.find({ _id: { $in: ids }, isActive: "active" }).select("fullname image experience").lean();
    const byId = new Map(rows.map((row) => [String(row._id), row]));
    return ids.map((id) => byId.get(String(id))).filter(Boolean);
};

// accounts that set AI travel preferences (admin panel)
const countWithPreferences = () => User.countDocuments({ travelPreferences: { $exists: true } });

export default {
    findActiveReminderTargets,
    findActiveByUsernames,
    findMentionable,
    findMentionableByIds,
    findPeopleByIds,
    searchPeople,
    searchProfiles,
    findIdsByName,
    findCardsByIds,
    countWithPreferences,
    findById,
    findByUsername,
    findByEmail,
    findByUsernameOrEmail,
    findByResetTokenHash,
    create,
    updateById,
    incrementExperience,
    topByExperience,
};
