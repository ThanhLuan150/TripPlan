import postCommentService from "../services/postCommentService.js";
import asyncHandler from "../utils/asyncHandler.js";

const list = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await postCommentService.list(req.user ?? null, req.params.id, req.query));
});

const listReplies = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await postCommentService.listReplies(req.user ?? null, req.params.id, req.params.commentId, req.query));
});

const add = asyncHandler(async (req, res) => {
    res.status(201).json(await postCommentService.add(req.user, req.params.id, req.body));
});

const edit = asyncHandler(async (req, res) => {
    res.status(200).json(await postCommentService.edit(req.user, req.params.id, req.params.commentId, req.body));
});

const like = asyncHandler(async (req, res) => {
    res.status(200).json(await postCommentService.like(req.user, req.params.id, req.params.commentId, req.body));
});

const unlike = asyncHandler(async (req, res) => {
    res.status(200).json(await postCommentService.unlike(req.user, req.params.id, req.params.commentId));
});

const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await postCommentService.remove(req.user, req.params.id, req.params.commentId));
});

const mentionSuggestions = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await postCommentService.mentionSuggestions(req.user, req.params.id, req.query));
});

const report = asyncHandler(async (req, res) => {
    res.status(201).json(await postCommentService.report(req.user, req.params.id, req.params.commentId, req.body));
});

export default { mentionSuggestions, report, list, listReplies, add, edit, like, unlike, remove };
