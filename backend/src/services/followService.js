import mongoose from "mongoose";
import followRepository from "../repositories/followRepository.js";
import userRepository from "../repositories/userRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import favoriteTripRepository from "../repositories/favoriteTripRepository.js";
import HttpError from "../utils/HttpError.js";

// Follow relations between accounts. Every function takes the CALLER from the token
// (never a follower id from the client), so nobody can follow on behalf of someone else.

// The target must exist and be usable: a missing / deleted / not confirmed account is 404,
// a suspended (blocked) one is 403.
const findTarget = async (targetId) => {
    if (!mongoose.isValidObjectId(targetId)) {
        throw new HttpError(404, "User not found");
    }
    const target = await userRepository.findById(targetId);
    if (!target || target.isActive === "delete" || target.isActive === "notActive") {
        throw new HttpError(404, "User not found");
    }
    if (target.isActive === "suspended") {
        throw new HttpError(403, "This account is suspended");
    }
    return target;
};

const isSelf = (actorId, targetId) => String(actorId) === String(targetId);

const state = async (actorId, targetId) => ({
    following: await followRepository.exists(actorId, targetId),
    followersCount: await followRepository.countFollowers(targetId),
    followingCount: await followRepository.countFollowing(targetId),
});

// Activity numbers computed from the real data on every request (never stored, so they follow
// every create / delete / publish / follow at once). What anybody may see: the public posts.
// Only the OWNER also gets the number of all their trips (private ones included) and of their
// favorites, which are private. Those two keys are absent (not 0) for other viewers.
const activityStats = async (userId, self) => {
    const posts = tripPlanRepository.countPostsByUser(userId);
    if (!self) {
        return { posts: await posts };
    }
    const favorites = favoriteTripRepository.tripIdsByUser(userId).then((ids) => tripPlanRepository.countActiveIn(ids));
    const [trips, postCount, favoriteCount] = await Promise.all([tripPlanRepository.countActiveByUser(userId), posts, favorites]);
    return { trips, posts: postCount, favorites: favoriteCount };
};

// Public profile of another account: nothing private (no email, phone, address).
// "me" is the signed-in user (the client does not store its own id).
const getProfile = async (actor, targetId) => {
    const target = await findTarget(targetId === "me" ? actor._id : targetId);
    const self = isSelf(actor._id, target._id);
    const [followState, stats] = await Promise.all([state(actor._id, target._id), activityStats(target._id, self)]);
    return {
        user: {
            id: String(target._id),
            fullname: target.fullname || target.username,
            image: target.image,
            backgroundImage: target.backgroundImage,
            experience: target.experience ?? 0,
            isSelf: self,
            ...followState,
            stats: { ...stats, followers: followState.followersCount, following: followState.followingCount },
        },
    };
};

const follow = async (actor, targetId) => {
    const target = await findTarget(targetId);
    if (isSelf(actor._id, target._id)) {
        throw new HttpError(400, "You cannot follow yourself");
    }
    await followRepository.add(actor._id, target._id);
    return { message: "Followed", ...(await state(actor._id, target._id)) };
};

// Idempotent: unfollowing someone you do not follow is a no-op (200, following: false).
// Only the caller's own relation (followerId = token user) is ever deleted, so another
// account's follow can never be removed. A suspended / deleted account can still be
// unfollowed, otherwise a relation to it could never be cleaned up.
const unfollow = async (actor, targetId) => {
    if (!mongoose.isValidObjectId(targetId)) {
        throw new HttpError(404, "User not found");
    }
    const target = await userRepository.findById(targetId);
    await followRepository.remove(actor._id, targetId);
    if (!target) {
        // the account is gone: the dangling relation is cleaned above
        throw new HttpError(404, "User not found");
    }
    return { message: "Unfollowed", ...(await state(actor._id, target._id)) };
};

export default { getProfile, follow, unfollow };
