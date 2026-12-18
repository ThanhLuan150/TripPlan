import mongoose from "mongoose";
import postCommentRepository from "../repositories/postCommentRepository.js";
import contentRepository from "../repositories/contentRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import userRepository from "../repositories/userRepository.js";
import activityLogService from "./activityLogService.js";
import activityNotificationService from "./activityNotificationService.js";
import HttpError from "../utils/HttpError.js";

// Moderation of comments (COMMUNITY-009), the admin side.
//  - Users report a comment (postCommentService.report): a ContentReport of type "comment" (targetId = the comment).
//  - listReported(): the comments that were reported (or are hidden) with their reports and history. Who reported
//    is never part of the answer.
//  - hide() / restore(): the comment keeps its place in the thread but its text is not shown while hidden. Each
//    change is kept in the comment's own history (who, when, why) AND in the activity log.
//  - hiding also settles the pending reports of the comment (as "rejected": the content was removed).

const MAX_NOTE = 300;
const LIST_LIMIT = 200;
export const COMMENT_FILTERS = ["all", "pending", "hidden"];

const validId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(404, "Comment not found");
    }
    return String(id);
};

const cleanNote = (value) => {
    if (value === undefined || value === null || value === "") {
        return undefined;
    }
    if (typeof value !== "string") {
        throw new HttpError(400, "note must be text");
    }
    const note = value.trim();
    if (note.length > MAX_NOTE) {
        throw new HttpError(400, `note must be at most ${MAX_NOTE} characters`);
    }
    return note || undefined;
};

const nameOf = (user) => user?.fullname || user?.username || "";

const historyOf = (comment) =>
    (comment.moderation ?? []).map((entry) => ({ action: entry.action, by: entry.byName ?? "", note: entry.note ?? "", at: entry.at })).sort((a, b) => new Date(b.at) - new Date(a.at));

// One entry per reported comment: how many reports, why, and what the admin did already.
const listReported = async (query = {}) => {
    const filter = query.filter === undefined || query.filter === "" ? "all" : query.filter;
    if (!COMMENT_FILTERS.includes(filter)) {
        throw new HttpError(400, `filter must be one of: ${COMMENT_FILTERS.join(", ")}`);
    }
    const reports = await contentRepository.listReportsByType("comment", LIST_LIMIT * 5);
    const byComment = new Map();
    for (const report of reports) {
        const key = String(report.targetId);
        const entry = byComment.get(key) ?? { reports: [], pending: 0 };
        entry.reports.push(report);
        if (report.status === "pending") {
            entry.pending += 1;
        }
        byComment.set(key, entry);
    }
    const comments = byComment.size ? await postCommentRepository.listByIds([...byComment.keys()]) : [];
    const [posts, writers] = await Promise.all([
        tripPlanRepository.findActiveByIds([...new Set(comments.map((c) => String(c.tripId)))]),
        userRepository.findCardsByIds([...new Set(comments.map((c) => String(c.userId)))]),
    ]);
    const postById = new Map(posts.map((p) => [String(p._id), p]));
    const writerById = new Map(writers.map((u) => [String(u._id), u]));
    const items = comments
        .map((comment) => {
            const { reports: rows, pending } = byComment.get(String(comment._id));
            const reasons = {};
            for (const report of rows) {
                reasons[report.reason] = (reasons[report.reason] ?? 0) + 1;
            }
            return {
                id: String(comment._id),
                postId: String(comment.tripId),
                postTitle: postById.get(String(comment.tripId))?.nameTrip ?? "",
                content: comment.content,
                isReply: Boolean(comment.parentId),
                author: nameOf(writerById.get(String(comment.userId))),
                authorUsername: writerById.get(String(comment.userId))?.username ?? "",
                createdAt: comment.createdAt,
                hidden: Boolean(comment.hidden),
                reportsCount: rows.length,
                pendingReports: pending,
                reasons,
                // what the reporters wrote (never who they are)
                details: rows.filter((r) => r.details).map((r) => ({ reason: r.reason, details: r.details, at: r.createdAt })),
                lastReportedAt: rows[0].createdAt,
                history: historyOf(comment),
            };
        })
        .filter((item) => (filter === "pending" ? item.pendingReports > 0 && !item.hidden : filter === "hidden" ? item.hidden : true))
        .sort((a, b) => new Date(b.lastReportedAt) - new Date(a.lastReportedAt))
        .slice(0, LIST_LIMIT);
    return { message: "Get reported comments successfully", total: items.length, items };
};

const change = (hidden) => async (actor, commentId, body = {}) => {
    const id = validId(commentId);
    const note = cleanNote(body?.note);
    const comment = await postCommentRepository.findById(id);
    if (!comment) {
        throw new HttpError(404, "Comment not found");
    }
    if (Boolean(comment.hidden) === hidden) {
        throw new HttpError(409, hidden ? "This comment is already hidden" : "This comment is not hidden");
    }
    const updated = await postCommentRepository.setHidden(id, hidden, {
        action: hidden ? "hide" : "restore",
        by: actor._id,
        byName: nameOf(actor),
        ...(note ? { note } : {}),
    });
    if (hidden) {
        // the reports are answered, and the notifications that quote the text have nothing to show any more
        await contentRepository.settleReportsOfTarget("comment", comment._id, "rejected", actor._id);
        await activityNotificationService.commentsRemoved([comment._id]);
    }
    await activityLogService.record({
        actor,
        action: hidden ? "hideComment" : "restoreComment",
        target: String(comment.content).slice(0, 120),
        level: hidden ? "warning" : "info",
    });
    return { message: hidden ? "Comment hidden" : "Comment restored", id, hidden: Boolean(updated?.hidden ?? hidden), history: historyOf(updated ?? comment) };
};

const hide = change(true);
const restore = change(false);

// A report of a comment was decided "rejected" in the general moderation queue: the comment goes hidden too.
// Does nothing when it is already hidden or gone.
const hideFromReport = async (actor, commentId) => {
    const comment = mongoose.isValidObjectId(commentId) ? await postCommentRepository.findById(String(commentId)) : null;
    if (!comment || comment.hidden) {
        return false;
    }
    await postCommentRepository.setHidden(comment._id, true, { action: "hide", by: actor._id, byName: nameOf(actor), note: "Report rejected" });
    await activityNotificationService.commentsRemoved([comment._id]);
    await activityLogService.record({ actor, action: "hideComment", target: String(comment.content).slice(0, 120), level: "warning" });
    return true;
};

export default { listReported, hide, restore, hideFromReport };
