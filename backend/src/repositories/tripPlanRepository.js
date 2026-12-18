import TripPlan from "../models/TripPlan.js";
import { keywordPattern } from "../utils/searchPattern.js";

const ACTIVE = { status: { $ne: "delete" } };

const findActiveByUser = (userId) => TripPlan.find({ userId, ...ACTIVE });

// Trip that belongs to the user and is not deleted (used by the ownership middleware)
const findOwnedById = (id, userId) => TripPlan.findOne({ _id: id, userId, ...ACTIVE });

const findOverlapping = (userId, startDate, endDate) =>
    TripPlan.find({
        userId,
        ...ACTIVE,
        startDate: { $lte: endDate },
        endDate: { $gte: startDate },
    });

const existsActiveWithName = (userId, nameTrip) =>
    TripPlan.exists({ userId, nameTrip, ...ACTIVE });

const findById = (id) => TripPlan.findById(id);

// Reminders: active trips that start or end inside [from, to] (the scheduler's window), and by id.
const findActiveStartingOrEndingBetween = (from, to) =>
    TripPlan.find({ ...ACTIVE, $or: [{ startDate: { $gte: from, $lte: to } }, { endDate: { $gte: from, $lte: to } }] }).lean();

const findActiveByIds = (ids) => TripPlan.find({ _id: { $in: ids }, ...ACTIVE }).lean();

const create = (data) => TripPlan.create(data);

const updateById = (id, update) => TripPlan.findByIdAndUpdate(id, update, { new: true });

// a blank description is removed
const setDescription = (id, description) =>
    TripPlan.findByIdAndUpdate(id, description ? { $set: { description } } : { $unset: { description: "" } }, { new: true });

const softDelete = (id) => TripPlan.findByIdAndUpdate(id, { $set: { status: "delete" } }, { new: true });

// Trip behind a share link: sharing on, not deleted. Anything else -> null.
const findSharedByToken = (shareToken) => TripPlan.findOne({ shareToken, shareEnabled: true, ...ACTIVE });

const enableShare = (id, shareToken) =>
    TripPlan.findByIdAndUpdate(id, { $set: { shareEnabled: true, shareToken, sharePermission: "view", sharedAt: new Date() } }, { new: true });

const disableShare = (id) =>
    TripPlan.findByIdAndUpdate(id, { $set: { shareEnabled: false }, $unset: { shareToken: "", sharedAt: "" } }, { new: true });

// Public trip (not deleted). Private, deleted or missing -> null.
const findPublicById = (id) => TripPlan.findOne({ _id: id, visibility: "public", ...ACTIVE });

// Newest public trips first; only what a card needs. userId is only read to find the author's name and photo
// (postAuthorService turns it into `author` and drops it).
const PUBLIC_CARD = "nameTrip location startDate endDate transportCostTotal foodCostTotal otherCostTotal postContent postedAt postImages postAudience userId";

// What anyone may read: public and not deleted. With a keyword, only the posts whose name, destination
// or introduction contain it (case and accent insensitive; the keyword is escaped, never a raw regex).
// The keyword can only narrow this filter, so a private or deleted trip is never reachable by search.
// Who may read a post: everybody for a public one (or one without audience), the owner always, and a
// follower of the owner for a "followers" one. access = { viewerId, followingIds }; without it nothing is filtered.
const audienceFilter = (access) => {
    const readable = [{ postAudience: { $in: [null, "public"] } }];
    if (access.viewerId) {
        readable.push({ userId: access.viewerId });
        if (access.followingIds?.length) {
            readable.push({ postAudience: "followers", userId: { $in: access.followingIds } });
        }
    }
    return { $or: readable };
};

const publicFilter = (keyword, authorId, access) => {
    const filter = { visibility: "public", ...ACTIVE };
    if (access) {
        filter.$and = [audienceFilter(access)];
    }
    if (authorId) {
        filter.userId = authorId;
    }
    if (keyword) {
        const pattern = new RegExp(keywordPattern(keyword), "i");
        filter.$or = [{ nameTrip: pattern }, { location: pattern }, { postContent: pattern }];
    }
    return filter;
};

const listPublic = (skip, limit, keyword = "", authorId, access) =>
    TripPlan.find(publicFilter(keyword, authorId, access)).sort({ _id: -1 }).skip(skip).limit(limit).select(PUBLIC_CARD).lean();

// Global search, trips: only the trips this user may open as a trip (their own and the ones shared with
// them as a member), never deleted. The keyword can only narrow this filter. Matches the name, the
// destination and the description (the post introduction).
const accessibleTripFilter = (keyword, userId, memberTripIds) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    return {
        ...ACTIVE,
        $and: [
            { $or: [{ userId }, ...(memberTripIds.length ? [{ _id: { $in: memberTripIds } }] : [])] },
            { $or: [{ nameTrip: pattern }, { location: pattern }, { description: pattern }, { postContent: pattern }] },
        ],
    };
};

const TRIP_SEARCH_CARD = "nameTrip location startDate endDate imageUrl visibility userId description postContent";

const searchAccessibleTrips = async ({ keyword, userId, memberTripIds, skip, limit }) => {
    const filter = accessibleTripFilter(keyword, userId, memberTripIds);
    const [items, total] = await Promise.all([
        TripPlan.find(filter).sort({ startDate: -1, _id: -1 }).skip(skip).limit(limit).select(TRIP_SEARCH_CARD).lean(),
        TripPlan.countDocuments(filter),
    ]);
    return { items, total };
};

// Global search, posts: the readable posts (same public + audience rule as the feed) whose content, trip
// name or destination contain the keyword, or whose author is one of `authorIds` (a name match).
const searchPosts = async ({ keyword, authorIds, access, skip, limit }) => {
    const pattern = new RegExp(keywordPattern(keyword), "i");
    const filter = publicFilter("", undefined, access);
    filter.$or = [{ nameTrip: pattern }, { location: pattern }, { postContent: pattern }, ...(authorIds.length ? [{ userId: { $in: authorIds } }] : [])];
    const [items, total] = await Promise.all([
        TripPlan.find(filter).sort({ _id: -1 }).skip(skip).limit(limit).select(PUBLIC_CARD).lean(),
        TripPlan.countDocuments(filter),
    ]);
    return { items, total };
};

// Of these ids, the ones that are still public and not deleted (ids only).
const findPublicIdsIn = async (ids, access) => {
    const rows = await TripPlan.find({ _id: { $in: ids }, visibility: "public", ...ACTIVE, ...(access ? { $and: [audienceFilter(access)] } : {}) }).select("_id").lean();
    return rows.map((row) => String(row._id));
};

// Cards of these public trips (not deleted), in no particular order.
const listPublicByIds = (ids) =>
    TripPlan.find({ _id: { $in: ids }, visibility: "public", ...ACTIVE }).select(PUBLIC_CARD).lean();

const countPublic = (keyword = "", authorId, access) => TripPlan.countDocuments(publicFilter(keyword, authorId, access));

// Going private also drops the post introduction: a private trip is not a post any more. Going public
// stamps the day it became a post ($min keeps the first date when there already is one).
// Posts (public, not deleted) for the admin numbers: all of them, the ones shared in a period and one author's.
const countPosts = () => TripPlan.countDocuments({ visibility: "public", ...ACTIVE });

const countPostsBetween = (from, to) =>
    TripPlan.countDocuments({ visibility: "public", ...ACTIVE, postedAt: { $gte: from, $lt: to } });

// [{ _id: "yyyy-mm-dd", value }] of the posts shared in the period (admin analytics)
const postsPerDay = (from, to) =>
    TripPlan.aggregate([
        { $match: { visibility: "public", ...ACTIVE, postedAt: { $gte: from, $lt: to } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$postedAt", timezone: "UTC" } }, value: { $sum: 1 } } },
    ]);

const countPostsByUser = (userId) => TripPlan.countDocuments({ userId, visibility: "public", ...ACTIVE });

// Every trip the user created and has not deleted (private ones too: only for the owner's own numbers).
const countActiveByUser = (userId) => TripPlan.countDocuments({ userId, ...ACTIVE });

// How many of these trips still exist (not deleted): favorites pointing to a deleted trip do not count.
const countActiveIn = (ids) => (ids.length === 0 ? 0 : TripPlan.countDocuments({ _id: { $in: ids }, ...ACTIVE }));

const setVisibility = (id, visibility) =>
    TripPlan.findByIdAndUpdate(
        id,
        visibility === "private" ? { $set: { visibility }, $unset: { postContent: "", postedAt: "", postImages: "", postAudience: "" } } : { $set: { visibility }, $min: { postedAt: new Date() } },
        { new: true },
    );

// Share the trip as a post: public, with the author's introduction.
// images: undefined keeps the current photos, an array replaces them
const setPost = (id, postContent, postedAt, images, audience) =>
    TripPlan.findByIdAndUpdate(id, { $set: { visibility: "public", postContent, postedAt, ...(images ? { postImages: images } : {}), ...(audience ? { postAudience: audience } : {}) } }, { new: true });

// Changes who sees the post (the trip must already be a post).
const setPostAudience = (id, postAudience) => TripPlan.findByIdAndUpdate(id, { $set: { postAudience } }, { new: true });

export default {
    setDescription,
    searchAccessibleTrips,
    searchPosts,
    setPostAudience,
    findPublicById,
    listPublic,
    countPublic,
    findPublicIdsIn,
    listPublicByIds,
    setVisibility,
    setPost,
    countPosts,
    countPostsBetween,
    countPostsByUser,
    postsPerDay,
    countActiveByUser,
    countActiveIn,
    findSharedByToken,
    enableShare,
    disableShare,
    findById,
    findActiveByUser,
    findOwnedById,
    findOverlapping,
    existsActiveWithName,
    create,
    updateById,
    softDelete,
    findActiveStartingOrEndingBetween,
    findActiveByIds,
};
