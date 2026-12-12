import mongoose from "mongoose";
import followRepository from "../repositories/followRepository.js";
import userRepository from "../repositories/userRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import favoriteTripRepository from "../repositories/favoriteTripRepository.js";
import activityNotificationService from "./activityNotificationService.js";
import HttpError from "../utils/HttpError.js";
import { cleanKeyword } from "../utils/searchPattern.js";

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
    await activityNotificationService.followed(actor, target);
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

export const MIN_PEOPLE_SEARCH = 2;
const MAX_PEOPLE_LIMIT = 30;

const pageOf = (query) => ({
    page: Math.max(1, Number.parseInt(query.page, 10) || 1),
    limit: Math.min(MAX_PEOPLE_LIMIT, Math.max(1, Number.parseInt(query.limit, 10) || 10)),
});

// People cards with the caller's follow state and each one's followers count (2 grouped queries).
const toCards = async (actor, people) => {
    const ids = people.map((person) => person._id);
    const [followed, counts] = ids.length
        ? await Promise.all([followRepository.followedAmong(actor._id, ids), followRepository.followerCounts(ids)])
        : [new Set(), new Map()];
    return people.map((person) => ({
        id: String(person._id),
        fullname: person.fullname,
        image: person.image,
        experience: person.experience ?? 0,
        followersCount: counts.get(String(person._id)) ?? 0,
        following: followed.has(String(person._id)),
    }));
};

// Search people by name. A keyword is required (at least 2 characters): nobody can list every
// account. Only what a public profile card shows is returned (no email, username, phone);
// the caller, admins and accounts that are not active are never in the result.
const searchUsers = async (actor, query = {}) => {
    const { keyword, error } = cleanKeyword(query.q);
    if (error) {
        throw new HttpError(400, error);
    }
    if (keyword.length < MIN_PEOPLE_SEARCH) {
        throw new HttpError(400, `q must be at least ${MIN_PEOPLE_SEARCH} characters`);
    }
    const { page, limit } = pageOf(query);
    const { items, total } = await userRepository.searchPeople({ keyword, excludeId: actor._id, skip: (page - 1) * limit, limit });
    return { items: await toCards(actor, items), page, limit, total };
};

// Who follows an account / whom it follows (:id or "me"). Anybody signed in may look (the counts
// are public already); the cards are the same as in the people search, so each row can be
// followed from the list. Accounts that are not active are left out of the page.
const listFollows = async (actor, targetId, direction, query = {}) => {
    const target = await findTarget(targetId === "me" ? actor._id : targetId);
    const { page, limit } = pageOf(query);
    const [ids, total] = await Promise.all([
        followRepository.listIds(target._id, direction, { skip: (page - 1) * limit, limit }),
        direction === "followers" ? followRepository.countFollowers(target._id) : followRepository.countFollowing(target._id),
    ]);
    const people = ids.length ? await userRepository.findPeopleByIds(ids) : [];
    return { items: await toCards(actor, people), page, limit, total };
};

export default { listFollows, searchUsers, getProfile, follow, unfollow };
