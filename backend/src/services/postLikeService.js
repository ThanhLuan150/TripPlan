import mongoose from "mongoose";
import postLikeRepository from "../repositories/postLikeRepository.js";
import postReactionRepository from "../repositories/postReactionRepository.js";
import { REACTIONS } from "../models/PostLike.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import postAuthorService from "./postAuthorService.js";
import postAccessService from "./postAccessService.js";
import activityNotificationService from "./activityNotificationService.js";
import HttpError from "../utils/HttpError.js";

// Likes on posts. A post is a public trip. Every function takes the CALLER from the token
// (never a user id from the client), so nobody can like or unlike on behalf of someone else.

const NOT_FOUND = "Post not found";

// reaction: what the caller reacted with (null: nothing); reactions: how many of each type
const reactionState = async (viewerId, tripId) => {
    const [stats, mine] = await Promise.all([
        postReactionRepository.statsByTrips([tripId]),
        viewerId ? postReactionRepository.typesByUser(viewerId, [tripId]) : {},
    ]);
    return { reaction: mine[String(tripId)] ?? null, reactions: stats[String(tripId)] ?? {} };
};

const state = async (userId, tripId) => ({
    liked: await postLikeRepository.exists(userId, tripId),
    likesCount: await postLikeRepository.countByTrip(tripId),
    ...(await reactionState(userId, tripId)),
});

// The reaction asked for: none means a plain like; anything not in the list is a 400.
const cleanType = (value) => {
    if (value === undefined || value === null || value === "") {
        return "like";
    }
    if (typeof value !== "string" || !REACTIONS.includes(value)) {
        throw new HttpError(400, `type must be one of: ${REACTIONS.join(", ")}`);
    }
    return value;
};

// Only a post that is public and not deleted can be liked. Private, deleted, unknown and
// malformed ids all give the same 404.
const findPost = async (tripId, viewer = null) => {
    const post = mongoose.isValidObjectId(tripId) ? await tripPlanRepository.findPublicById(String(tripId)) : null;
    if (!post) {
        throw new HttpError(404, NOT_FOUND);
    }
    return postAccessService.assertCanView(post, viewer, NOT_FOUND);
};

// Idempotent: liking again keeps one like and still answers 200 with the real state.
const like = async (actor, tripId, body = {}) => {
    const type = cleanType(body?.type);
    const post = await findPost(tripId, actor);
    await postLikeRepository.add(actor._id, post._id, type);
    await activityNotificationService.postLiked(actor, post, type);
    return { message: "Liked", ...(await state(actor._id, post._id)) };
};

// Idempotent: unliking a post you did not like is a no-op (200, liked: false). Only the
// caller's own like is ever deleted. The like is removed even when the post is gone or
// went private, so it can always be cleaned up; that case still answers 404.
const unlike = async (actor, tripId) => {
    if (!mongoose.isValidObjectId(tripId)) {
        throw new HttpError(404, NOT_FOUND);
    }
    await postLikeRepository.remove(actor._id, tripId);
    const post = await findPost(tripId, actor);
    return { message: "Unliked", ...(await state(actor._id, post._id)) };
};

// Like info of one post for a visitor; viewer may be null (not signed in: liked is false).
const getState = async (viewer, tripId) => ({
    liked: viewer ? await postLikeRepository.exists(viewer._id, tripId) : false,
    likesCount: await postLikeRepository.countByTrip(tripId),
    ...(await reactionState(viewer?._id, tripId)),
});

// Adds likesCount and liked to a page of cards (two queries for the whole page).
const decorate = async (viewer, items) => {
    const ids = items.map((item) => item._id);
    const [counts, liked, stats, mine] = await Promise.all([
        postLikeRepository.countByTrips(ids),
        viewer ? postLikeRepository.likedTripIds(viewer._id, ids) : [],
        postReactionRepository.statsByTrips(ids),
        viewer ? postReactionRepository.typesByUser(viewer._id, ids) : {},
    ]);
    const likedSet = new Set(liked);
    return items.map((item) => ({ ...item, likesCount: counts[String(item._id)] ?? 0, liked: likedSet.has(String(item._id)),
        reaction: mine[String(item._id)] ?? null,
        reactions: stats[String(item._id)] ?? {},
    }));
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const intOr = (value, fallback, min, max) => {
    const n = Number.parseInt(String(value), 10);
    return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
};

// Who reacted to a public post (anyone may read it, like the count): the public card of each person (name,
// photo) and what they reacted with, newest first, paged, optionally only one type. `reactions` is how many of
// each type the post has, so the client can show the tabs. Private, deleted, unknown and malformed ids give 404.
const listReactions = async (tripId, { type, page, limit } = {}, viewer = null) => {
    const post = await findPost(tripId, viewer);
    if (type !== undefined && type !== "" && !REACTIONS.includes(type)) {
        throw new HttpError(400, `type must be one of: ${REACTIONS.join(", ")}`);
    }
    const kind = type || undefined;
    const size = intOr(limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const current = intOr(page, 1, 1, 100000);
    const [rows, total, stats] = await Promise.all([
        postReactionRepository.listByTrip(post._id, kind, (current - 1) * size, size),
        postReactionRepository.countByTripAndType(post._id, kind),
        postReactionRepository.statsByTrips([post._id]),
    ]);
    const people = await postAuthorService.decorate(rows);
    return {
        message: "Get reactions successfully",
        type: kind ?? null,
        page: current,
        limit: size,
        total,
        reactions: stats[String(post._id)] ?? {},
        items: people.map(({ type: reaction, author }) => ({ type: reaction, author })),
    };
};

export default { like, unlike, getState, decorate, listReactions };
