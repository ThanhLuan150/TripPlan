import followService from "../services/followService.js";
import tripVisibilityService from "../services/tripVisibilityService.js";
import asyncHandler from "../utils/asyncHandler.js";

const getProfile = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.getProfile(req.user, req.params.id));
});

const follow = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.follow(req.user, req.params.id));
});

const unfollow = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.unfollow(req.user, req.params.id));
});

const search = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.searchUsers(req.user, req.query));
});

const followers = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.listFollows(req.user, req.params.id, "followers", req.query));
});

const following = asyncHandler(async (req, res) => {
    res.status(200).json(await followService.listFollows(req.user, req.params.id, "following", req.query));
});

const posts = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store"); // making a trip private must take effect at once
    res.status(200).json(await tripVisibilityService.listUserPosts(req.user, req.params.id, req.query));
});

export default { posts, followers, following, search, getProfile, follow, unfollow };
