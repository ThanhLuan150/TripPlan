import postLikeService from "../services/postLikeService.js";
import asyncHandler from "../utils/asyncHandler.js";

const like = asyncHandler(async (req, res) => {
    res.status(200).json(await postLikeService.like(req.user, req.params.id, req.body));
});

const unlike = asyncHandler(async (req, res) => {
    res.status(200).json(await postLikeService.unlike(req.user, req.params.id));
});

// anyone can see who reacted, like the count
const listReactions = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await postLikeService.listReactions(req.params.id, req.query, req.user ?? null));
});

export default { like, unlike, listReactions };
