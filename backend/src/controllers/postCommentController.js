import postCommentService from "../services/postCommentService.js";
import asyncHandler from "../utils/asyncHandler.js";

const list = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await postCommentService.list(req.user ?? null, req.params.id, req.query));
});

const add = asyncHandler(async (req, res) => {
    res.status(201).json(await postCommentService.add(req.user, req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await postCommentService.remove(req.user, req.params.id, req.params.commentId));
});

export default { list, add, remove };
