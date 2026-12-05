import tripPostService from "../services/tripPostService.js";
import postReportService from "../services/postReportService.js";
import env from "../config/env.js";
import asyncHandler from "../utils/asyncHandler.js";

const getPost = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPostService.getPost(req.trip));
});

const sharePost = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPostService.sharePost(req.trip, req.body, env.publicUrl || `${req.protocol}://${req.get("host")}`));
});

const removePost = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPostService.removePost(req.trip));
});

const setAudience = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPostService.setAudience(req.trip, req.body));
});

// The answer never says anything about the reporter or the other reports of the post.
const reportPost = asyncHandler(async (req, res) => {
    res.status(201).json(await postReportService.report(req.user, req.params.id, req.body));
});

export default { getPost, sharePost, removePost, setAudience, reportPost };
