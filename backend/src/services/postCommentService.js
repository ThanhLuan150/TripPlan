import mongoose from "mongoose";
import postCommentRepository from "../repositories/postCommentRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import activityLogService from "./activityLogService.js";
import postAuthorService from "./postAuthorService.js";
import { MAX_COMMENT_LENGTH } from "../models/PostComment.js";
import { REACTIONS } from "../models/PostLike.js";
import postAccessService from "./postAccessService.js";
import activityNotificationService from "./activityNotificationService.js";
import commentMentionService from "./commentMentionService.js";
import { cleanDetails } from "./postReportService.js";
import contentRepository from "../repositories/contentRepository.js";
import userRepository from "../repositories/userRepository.js";
import { REPORT_REASONS } from "../models/ContentReport.js";
import HttpError from "../utils/HttpError.js";

// Comments on posts, like Facebook: a comment of the post, replies to it (one level, MAX_REPLY_DEPTH), @mentions,
// likes, an edit by the writer ("Edited"), a report and a delete. A comment an admin hid keeps its place but
// its text is not given to anybody but admins. A post is a public trip, so only a public, not deleted trip that the viewer
// may read (its audience) can be read or commented; private, deleted, unknown, hidden and malformed ids all
// give the same 404. The writer always comes from the token. Who may remove a comment: its writer, the owner
// of the post, or an admin. Only the writer edits it.

const NOT_FOUND = "Post not found";
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const intOr = (value, fallback, min, max) => {
    const n = Number.parseInt(String(value), 10);
    return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
};

const findPost = async (tripId, viewer = null) => {
    const post = mongoose.isValidObjectId(tripId) ? await tripPlanRepository.findPublicById(String(tripId)) : null;
    if (!post) {
        throw new HttpError(404, NOT_FOUND);
    }
    return postAccessService.assertCanView(post, viewer, NOT_FOUND);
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

// What the comment was reacted with: how many of each type, and the viewer's own. A like without an entry
// (made before reactions) is a plain "like".
const reactionsOf = (row, viewer) => {
    const counts = {};
    const mine = viewer ? String(viewer._id) : null;
    let own = null;
    const typed = new Set();
    for (const entry of row.reactions ?? []) {
        typed.add(String(entry.userId));
        counts[entry.type] = (counts[entry.type] ?? 0) + 1;
        if (mine && String(entry.userId) === mine) {
            own = entry.type;
        }
    }
    for (const id of row.likedBy ?? []) {
        if (!typed.has(String(id))) {
            counts.like = (counts.like ?? 0) + 1;
            if (mine && String(id) === mine) {
                own = "like";
            }
        }
    }
    return { reactions: counts, reaction: own };
};

const cleanReaction = (value) => {
    if (value === undefined || value === null || value === "") {
        return "like";
    }
    if (typeof value !== "string" || !REACTIONS.includes(value)) {
        throw new HttpError(400, `type must be one of: ${REACTIONS.join(", ")}`);
    }
    return value;
};

const ORDERS = ["oldest", "newest", "relevant"];

const canRemove = (viewer, post, writerId) =>
    Boolean(viewer) && (viewer.role === "admin" || String(writerId) === String(viewer._id) || String(post.userId) === String(viewer._id));

// What the client gets of a comment: the writer's public card (author), never the raw user id, and what the
// viewer may do with it (the server checks again on every action).
const present = async (comments, post, viewer) => {
    const withAuthor = await postAuthorService.decorate(comments);
    const replies = await postCommentRepository.repliesCounts(comments.filter((c) => !c.parentId).map((c) => c._id));
    return withAuthor.map((comment, index) => {
        const row = comments[index];
        const masked = Boolean(row.hidden) && viewer?.role !== "admin";
        return {
            _id: comment._id,
            parentId: comment.parentId ?? null,
            content: masked ? "" : comment.content,
            hidden: Boolean(row.hidden),
            mentions: masked ? [] : (row.mentions ?? []).map((m) => ({ id: String(m.userId), username: m.username })),
            createdAt: comment.createdAt,
            editedAt: comment.editedAt ?? null,
            author: comment.author,
            likesCount: comment.likesCount ?? 0,
            liked: Boolean(viewer) && (row.likedBy ?? []).some((id) => String(id) === String(viewer._id)),
            ...reactionsOf(row, viewer),
            repliesCount: replies[String(comment._id)] ?? 0,
            canEdit: Boolean(viewer) && !row.hidden && String(row.userId) === String(viewer._id),
            canReport: Boolean(viewer) && !row.hidden && String(row.userId) !== String(viewer._id),
            canDelete: canRemove(viewer, post, row.userId),
        };
    });
};

const pageOf = ({ page, limit }) => {
    const size = intOr(limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const current = intOr(page, 1, 1, 100000);
    return { size, current, skip: (current - 1) * size };
};

// The comments of the post itself (replies are loaded per comment). sort: oldest (default), newest, relevant.
const list = async (viewer, tripId, query = {}) => {
    const post = await findPost(tripId, viewer);
    const { size, current, skip } = pageOf(query);
    const order = ORDERS.includes(query.sort) ? query.sort : "oldest";
    const [rows, total, commentsCount] = await Promise.all([
        postCommentRepository.listByTrip(post._id, skip, size, order),
        postCommentRepository.countTopByTrip(post._id),
        postCommentRepository.countByTrip(post._id),
    ]);
    return { message: "Get comments successfully", page: current, limit: size, total, commentsCount, items: await present(rows, post, viewer) };
};

// A comment of this post (404 for another post's comment, a malformed id or a missing one).
const findComment = async (post, commentId) => {
    const comment = mongoose.isValidObjectId(commentId) ? await postCommentRepository.findById(String(commentId)) : null;
    if (!comment || String(comment.tripId) !== String(post._id)) {
        throw new HttpError(404, "Comment not found");
    }
    return comment;
};

const listReplies = async (viewer, tripId, commentId, query = {}) => {
    const post = await findPost(tripId, viewer);
    const comment = await findComment(post, commentId);
    const { size, current, skip } = pageOf(query);
    const [rows, total] = await Promise.all([postCommentRepository.listReplies(comment._id, skip, size), postCommentRepository.countReplies(comment._id)]);
    return { message: "Get replies successfully", page: current, limit: size, total, items: await present(rows, post, viewer) };
};

// body.parentId makes it a reply. A reply to a reply goes under the same top comment (one level only).
const add = async (actor, tripId, body = {}) => {
    const post = await findPost(tripId, actor);
    const content = cleanContent(body.content);
    let parentId = null;
    let replied = null;
    if (body.parentId !== undefined && body.parentId !== null && body.parentId !== "") {
        replied = await findComment(post, body.parentId);
        if (replied.hidden) {
            throw new HttpError(400, "This comment is hidden");
        }
        parentId = replied.parentId ?? replied._id;
    }
    const mentions = await commentMentionService.resolve(post, content);
    const created = await postCommentRepository.create(post._id, actor._id, content, parentId, mentions);
    await activityNotificationService.commentAdded(actor, post, created, replied);
    const [item] = await present([created], post, actor);
    return { message: parentId ? "Reply added" : "Comment added", item, commentsCount: await postCommentRepository.countByTrip(post._id) };
};

// Only the writer edits a comment (not the post owner, not an admin); the text follows the same rules as a new one.
const edit = async (actor, tripId, commentId, body = {}) => {
    const post = await findPost(tripId, actor);
    const comment = await findComment(post, commentId);
    if (String(comment.userId) !== String(actor._id)) {
        throw new HttpError(403, "You can only edit your own comment");
    }
    if (comment.hidden) {
        throw new HttpError(403, "This comment is hidden");
    }
    const content = cleanContent(body.content);
    const updated = await postCommentRepository.updateContent(comment._id, content, await commentMentionService.resolve(post, content));
    await activityNotificationService.commentEdited(actor, post, updated ?? { ...comment, content: body.content.trim() });
    const [item] = await present([updated ?? { ...comment, content: body.content.trim(), editedAt: new Date() }], post, actor);
    return { message: "Comment updated", item };
};

// Idempotent. Any reader of the post may like a comment; the answer has the real state.
// A body { type } picks the reaction (like, love, haha...), "like" by default; reacting again changes it.
const setLike = (liked) => async (actor, tripId, commentId, body) => {
    const type = liked ? cleanReaction(body?.type) : null;
    const post = await findPost(tripId, actor);
    const comment = await findComment(post, commentId);
    await (liked ? postCommentRepository.setReaction(comment._id, actor._id, type) : postCommentRepository.removeLike(comment._id, actor._id));
    const fresh = (await postCommentRepository.findById(comment._id)) ?? comment;
    if (liked) {
        await activityNotificationService.commentLiked(actor, post, comment, type);
    }
    return { message: liked ? "Liked" : "Unliked", liked, likesCount: fresh.likesCount ?? 0, ...reactionsOf(fresh, liked ? actor : null) };
};
const like = setLike(true);
const unlike = setLike(false);

const remove = async (actor, tripId, commentId) => {
    const post = await findPost(tripId, actor);
    const comment = await findComment(post, commentId);
    if (!canRemove(actor, post, comment.userId)) {
        throw new HttpError(403, "You cannot remove this comment");
    }
    const replyIds = comment.parentId ? [] : await postCommentRepository.replyIds(comment._id);
    await postCommentRepository.deleteById(comment._id);
    await activityNotificationService.commentsRemoved([comment._id, ...replyIds]);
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

// The accounts to suggest after "@" while writing a comment (q: what follows the @). Anybody who may comment.
const mentionSuggestions = async (actor, tripId, query = {}) => {
    const post = await findPost(tripId, actor);
    return { message: "Get mention suggestions successfully", items: await commentMentionService.suggest(actor, post, query.q) };
};

// A user reports a comment: a reason (the same list as a post report) and, for "other", a description. One report
// per user per comment; not your own; a hidden comment is already handled. Goes to the admins' moderation.
const REPORT_DUPLICATE = "You already reported this comment";
const report = async (actor, tripId, commentId, body = {}) => {
    const post = await findPost(tripId, actor);
    const comment = await findComment(post, commentId);
    if (!REPORT_REASONS.includes(body?.reason)) {
        throw new HttpError(400, `reason must be one of: ${REPORT_REASONS.join(", ")}`);
    }
    const details = cleanDetails(body.description, body.reason === "other");
    if (String(comment.userId) === String(actor._id)) {
        throw new HttpError(400, "You cannot report your own comment");
    }
    if (comment.hidden) {
        throw new HttpError(400, "This comment is already hidden");
    }
    if (await contentRepository.reportExists(actor._id, "comment", comment._id)) {
        throw new HttpError(409, REPORT_DUPLICATE);
    }
    const writer = await userRepository.findById(comment.userId);
    try {
        await contentRepository.createReport({
            type: "comment",
            reason: body.reason,
            content: `${post.nameTrip}: ${comment.content}`.slice(0, 500),
            authorName: writer?.username ?? "",
            reporterId: actor._id,
            targetId: comment._id,
            ...(details ? { details } : {}),
        });
    } catch (err) {
        if (err?.code === 11000) {
            throw new HttpError(409, REPORT_DUPLICATE);
        }
        throw err;
    }
    return { message: "Report sent successfully" };
};

export default { list, listReplies, add, edit, mentionSuggestions, report, like, unlike, remove, decorate, getCount };
