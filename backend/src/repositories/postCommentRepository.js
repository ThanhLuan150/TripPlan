import PostComment from "../models/PostComment.js";

const create = async (tripId, userId, content, parentId = null, mentions = []) =>
    (await PostComment.create({ tripId, userId, content, parentId, mentions })).toObject();

const findById = (id) => PostComment.findById(id).lean();

// How the comments of a post are ordered: oldest first (a conversation reads top to bottom), newest first, or
// "most relevant" (most liked first, then the newest).
const ORDERS = {
    oldest: { createdAt: 1, _id: 1 },
    newest: { createdAt: -1, _id: -1 },
    relevant: { likesCount: -1, createdAt: -1, _id: -1 },
};

// The comments of the post itself (not the replies), in the chosen order.
const listByTrip = (tripId, skip, limit, order = "oldest") =>
    PostComment.find({ tripId, parentId: null }).sort(ORDERS[order] ?? ORDERS.oldest).skip(skip).limit(limit).lean();

// The replies of one comment, oldest first.
const listReplies = (parentId, skip, limit) => PostComment.find({ parentId }).sort(ORDERS.oldest).skip(skip).limit(limit).lean();

const countTopByTrip = (tripId) => PostComment.countDocuments({ tripId, parentId: null });

const countReplies = (parentId) => PostComment.countDocuments({ parentId });

// { parentId: number of replies } for a page of comments, in one query.
const repliesCounts = async (parentIds) => {
    if (parentIds.length === 0) {
        return {};
    }
    const rows = await PostComment.aggregate([{ $match: { parentId: { $in: parentIds } } }, { $group: { _id: "$parentId", count: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((row) => [String(row._id), row.count]));
};

// Comments and replies: what the number on the post counts (a hidden comment is not counted).
const countByTrip = (tripId) => PostComment.countDocuments({ tripId, hidden: { $ne: true } });

// { tripId: count } for a page of trips, in one query.
const countByTrips = async (tripIds) => {
    if (tripIds.length === 0) {
        return {};
    }
    const rows = await PostComment.aggregate([{ $match: { tripId: { $in: tripIds }, hidden: { $ne: true } } }, { $group: { _id: "$tripId", count: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((row) => [String(row._id), row.count]));
};

const updateContent = (id, content, mentions = []) =>
    PostComment.findByIdAndUpdate(id, { $set: { content, mentions, editedAt: new Date() } }, { new: true }).lean();

// Who took part in the conversation of a post, most recent first (the @mention suggestions when nothing is typed yet).
const recentWriterIds = async (tripId, limit) => {
    const rows = await PostComment.aggregate([
        { $match: { tripId, hidden: { $ne: true } } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: "$userId", last: { $first: "$createdAt" } } },
        { $sort: { last: -1 } },
        { $limit: limit },
    ]);
    return rows.map((row) => row._id);
};

// ---- moderation (COMMUNITY-009) ----

// Hides / restores a comment and appends the entry to its history. Returns the comment after the change.
const setHidden = (id, hidden, entry) =>
    PostComment.findByIdAndUpdate(id, { $set: { hidden }, $push: { moderation: { ...entry, at: new Date() } } }, { new: true }).lean();

const listByIds = (ids) => PostComment.find({ _id: { $in: ids } }).lean();

// Idempotent: liking twice counts once (the filter skips a comment the user already liked).
const addLike = (id, userId) => PostComment.updateOne({ _id: id, likedBy: { $ne: userId } }, { $addToSet: { likedBy: userId }, $inc: { likesCount: 1 } });

// Reacts with a type; reacting again replaces the type and never counts twice. A like made before reactions
// existed (in likedBy, no entry) only gets its entry.
const setReaction = async (id, userId, type) => {
    const changed = await PostComment.updateOne({ _id: id, "reactions.userId": userId }, { $set: { "reactions.$.type": type } });
    if (changed.matchedCount > 0) {
        return;
    }
    const added = await PostComment.updateOne(
        { _id: id, likedBy: { $ne: userId } },
        { $addToSet: { likedBy: userId }, $push: { reactions: { userId, type } }, $inc: { likesCount: 1 } },
    );
    if (added.matchedCount === 0) {
        await PostComment.updateOne({ _id: id, likedBy: userId, "reactions.userId": { $ne: userId } }, { $push: { reactions: { userId, type } } });
    }
};

const removeLike = (id, userId) => PostComment.updateOne({ _id: id, likedBy: userId }, { $pull: { likedBy: userId, reactions: { userId } }, $inc: { likesCount: -1 } });

// Ids of the replies of a comment (to clean up what refers to them).
const replyIds = async (id) => (await PostComment.find({ parentId: id }).select("_id").lean()).map((row) => row._id);

// A comment goes with its replies.
const deleteById = (id) => PostComment.deleteMany({ $or: [{ _id: id }, { parentId: id }] });

export default {
    create,
    findById,
    listByTrip,
    listReplies,
    countTopByTrip,
    countReplies,
    repliesCounts,
    countByTrip,
    countByTrips,
    updateContent,
    recentWriterIds,
    setHidden,
    listByIds,
    addLike,
    setReaction,
    removeLike,
    deleteById,
    replyIds,
};
