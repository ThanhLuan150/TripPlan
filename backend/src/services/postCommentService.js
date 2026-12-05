import mongoose from "mongoose";
import postCommentRepository from "../repositories/postCommentRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import activityLogService from "./activityLogService.js";
import postAuthorService from "./postAuthorService.js";
import { MAX_COMMENT_LENGTH } from "../models/PostComment.js";
import HttpError from "../utils/HttpError.js";

// Comments on posts. A post is a public trip, so only a public, not deleted trip can be read or
// commented; private, deleted, unknown and malformed ids all give the same 404. The writer always
// comes from the token. Who may remove a comment: its writer, the owner of the post, or an admin.

const NOT_FOUND = "Post not found";
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const intOr = (value, fallback, min, max) => {
    const n = Number.parseInt(String(value), 10);
    return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
};

const findPost = async (tripId) => {
    const post = mongoose.isValidObjectId(tripId) ? await tripPlanRepository.findPublicById(String(tripId)) : null;
    if (!post) {
        throw new HttpError(404, NOT_FOUND);
    }
    return post;
};

const cleanContent = (value) => {
    if (typeof value !== "string") {
        throw new HttpError(400, "content must be text");
    }
    const content = value.trim();
    if (!content) {
        throw new HttpError(400, "content is required");
    }
    if (content.length > MAX_COMMENT_LENGTH) {
        throw new HttpError(400, `content must be at most ${MAX_COMMENT_LENGTH} characters`);
    }
    return content;
};

// What the client gets of a comment: the writer's public card (author), never the raw user id.
const present = async (comments, post, viewer) => {
    const withAuthor = await postAuthorService.decorate(comments);
    return withAuthor.map((comment) => ({
        _id: comment._id,
        content: comment.content,
        createdAt: comment.createdAt,
        author: comment.author,
        // lets the client show the delete button (the server checks again on delete)
        canDelete: canRemove(viewer, comment, post, comments.find((c) => String(c._id) === String(comment._id))?.userId),
    }));
};

const canRemove = (viewer, comment, post, writerId) =>
    Boolean(viewer) && (viewer.role === "admin" || String(writerId) === String(viewer._id) || String(post.userId) === String(viewer._id));

const list = async (viewer, tripId, { page, limit } = {}) => {
    const post = await findPost(tripId);
    const size = intOr(limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const current = intOr(page, 1, 1, 100000);
    const [rows, total] = await Promise.all([
        postCommentRepository.listByTrip(post._id, (current - 1) * size, size),
        postCommentRepository.countByTrip(post._id),
    ]);
    return { message: "Get comments successfully", page: current, limit: size, total, items: await present(rows, post, viewer) };
};

const add = async (actor, tripId, body = {}) => {
    const post = await findPost(tripId);
    const content = cleanContent(body.content);
    const created = await postCommentRepository.create(post._id, actor._id, content);
    const [item] = await present([created], post, actor);
    return { message: "Comment added", item, commentsCount: await postCommentRepository.countByTrip(post._id) };
};

const remove = async (actor, tripId, commentId) => {
    const post = await findPost(tripId);
    const comment = mongoose.isValidObjectId(commentId) ? await postCommentRepository.findById(String(commentId)) : null;
    if (!comment || String(comment.tripId) !== String(post._id)) {
        throw new HttpError(404, "Comment not found");
    }
    if (!canRemove(actor, comment, post, comment.userId)) {
        throw new HttpError(403, "You cannot remove this comment");
    }
    await postCommentRepository.deleteById(comment._id);
    // a moderator removing somebody else's comment goes to the activity log
    if (actor.role === "admin" && String(comment.userId) !== String(actor._id)) {
        await activityLogService.record({ actor, action: "removeComment", target: `${post.nameTrip}: ${comment.content.slice(0, 80)}`, level: "warning" });
    }
    return { message: "Comment removed", commentsCount: await postCommentRepository.countByTrip(post._id) };
};

// Adds commentsCount to a page of cards (one query for the whole page).
const decorate = async (items) => {
    const counts = await postCommentRepository.countByTrips(items.map((item) => item._id));
    return items.map((item) => ({ ...item, commentsCount: counts[String(item._id)] ?? 0 }));
};

const getCount = (tripId) => postCommentRepository.countByTrip(tripId);

export default { list, add, remove, decorate, getCount };
