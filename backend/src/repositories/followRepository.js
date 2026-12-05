import Follow from "../models/Follow.js";

// Idempotent: following twice keeps a single row (the unique index also guards races).
const add = (followerId, followingId) =>
    Follow.updateOne({ followerId, followingId }, { $setOnInsert: { followerId, followingId, createdAt: new Date() } }, { upsert: true });

const remove = (followerId, followingId) => Follow.deleteOne({ followerId, followingId });

const exists = async (followerId, followingId) => Boolean(await Follow.exists({ followerId, followingId }));

const countFollowers = (userId) => Follow.countDocuments({ followingId: userId });

const countFollowing = (userId) => Follow.countDocuments({ followerId: userId });

// Of these accounts, the ids the follower already follows.
const followedAmong = async (followerId, ids) => {
    const rows = await Follow.find({ followerId, followingId: { $in: ids } }).select("followingId").lean();
    return new Set(rows.map((row) => String(row.followingId)));
};

// Ids of the accounts this user follows (to decide which "followers only" posts they may read).
const MAX_FOLLOWING_IDS = 5000;
const followingIds = async (followerId) => {
    const rows = await Follow.find({ followerId }).limit(MAX_FOLLOWING_IDS).select("followingId").lean();
    return rows.map((row) => row.followingId);
};

// followers count of each of these accounts: Map(id -> count), 0 for the missing ones
const followerCounts = async (ids) => {
    const rows = await Follow.aggregate([{ $match: { followingId: { $in: ids } } }, { $group: { _id: "$followingId", count: { $sum: 1 } } }]);
    return new Map(rows.map((row) => [String(row._id), row.count]));
};

// One page of a follow list, newest relation first.
// "followers" = who follows userId, "following" = whom userId follows. -> ids of the OTHER accounts.
const listIds = async (userId, direction, { skip, limit }) => {
    const [filter, pick] = direction === "followers" ? [{ followingId: userId }, "followerId"] : [{ followerId: userId }, "followingId"];
    const rows = await Follow.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).select(pick).lean();
    return rows.map((row) => row[pick]);
};

export default {
    listIds, followingIds, followedAmong, followerCounts, add, remove, exists, countFollowers, countFollowing };
