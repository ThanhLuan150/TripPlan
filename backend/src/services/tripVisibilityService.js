import mongoose from "mongoose";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import { buildPublicTripView } from "./tripShareService.js";
import env from "../config/env.js";
import tripService from "./tripService.js";
import postLikeService from "./postLikeService.js";
import postAuthorService from "./postAuthorService.js";
import postCommentService from "./postCommentService.js";
import savedPostService from "./savedPostService.js";
import userRepository from "../repositories/userRepository.js";
import postAccessService from "./postAccessService.js";
import HttpError from "../utils/HttpError.js";
import { cleanKeyword } from "../utils/searchPattern.js";

export const VISIBILITIES = ["private", "public"];

// Trips saved before this field existed have no value: they are private.
export const visibilityOf = (trip) => (trip?.visibility === "public" ? "public" : "private");

// Page where anyone can open a public trip (null: private, or WEB_URL not set so the client builds it).
export const publicUrlOf = (tripId, visibility) =>
    visibility === "public" && env.webUrl ? `${env.webUrl}/trip/${tripId}` : null;

// trip: loaded by ownTrip (owned by the user, not deleted)
const getVisibility = async (trip) => ({
    message: "Get trip visibility successfully",
    tripId: trip._id,
    visibility: visibilityOf(trip),
    publicUrl: publicUrlOf(trip._id, visibilityOf(trip)),
});

// Only the owner gets here (ownTrip). Idempotent. Going private also revokes the share
// link, so "private" really means nobody but the owner can open the trip any more.
const setVisibility = async (trip, visibility) => {
    if (typeof visibility !== "string" || !VISIBILITIES.includes(visibility)) {
        throw new HttpError(400, `visibility must be one of: ${VISIBILITIES.join(", ")}`);
    }
    if (visibilityOf(trip) !== visibility) {
        await tripPlanRepository.setVisibility(trip._id, visibility);
    }
    if (visibility === "private" && trip.shareEnabled === true) {
        await tripPlanRepository.disableShare(trip._id);
    }
    return { message: "Trip visibility updated", tripId: trip._id, visibility, publicUrl: publicUrlOf(trip._id, visibility) };
};

// Read only view for anyone (no sign-in). Private, deleted, unknown or malformed id all
// give the same 404, so the answer never tells whether a private trip exists.
// viewer: the signed-in user or null; the answer carries the like state of the post.
const getPublicTrip = async (id, viewer = null) => {
    const trip = mongoose.isValidObjectId(id) ? await tripPlanRepository.findPublicById(String(id)) : null;
    if (!trip) {
        throw new HttpError(404, "Data Trip not found!");
    }
    await postAccessService.assertCanView(trip, viewer, "Data Trip not found!");
    return {
        message: "Get public trip successfully",
        tripDatas: await buildPublicTripView(trip),
        author: (await postAuthorService.decorate([trip]))[0].author,
        commentsCount: await postCommentService.getCount(trip._id),
        ...(await postLikeService.getState(viewer, trip._id)),
        ...(await savedPostService.getState(viewer, trip._id)),
    };
};

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

// Whole number from the query string, else the fallback (never trusts the raw value).
const intOr = (value, fallback, min, max) => {
    const n = Number.parseInt(String(value), 10);
    return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
};

// Public trips for everyone to browse (no sign-in): cards only, newest first, paged.
// q (optional): search by trip name, destination or introduction; a bad keyword is a 400.
const listPublicTrips = async ({ page, limit, q } = {}, viewer = null, authorId = null) => {
    const { keyword, error } = cleanKeyword(q);
    if (error) {
        throw new HttpError(400, error);
    }
    const size = intOr(limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const current = intOr(page, 1, 1, 100000);
    // the author is only passed on when there is one (the plain list keeps its two-argument shape)
    const author = authorId ? [authorId] : [null];
    const access = await postAccessService.accessFor(viewer);
    const [items, total] = await Promise.all([
        tripPlanRepository.listPublic((current - 1) * size, size, keyword, ...author, access),
        tripPlanRepository.countPublic(keyword, ...author, access),
    ]);
    return { message: "Get public trips successfully", q: keyword, page: current, limit: size, total, items: postAuthorService.markMine(viewer, await savedPostService.decorate(viewer, await postLikeService.decorate(viewer, await postCommentService.decorate(await postAuthorService.decorate(items))))) };
};

// A signed-in user keeps a copy of a public trip: the copy is theirs and private, the
// original is only read. Private, deleted, unknown or malformed ids give the usual 404.
const copyPublicTrip = async (id, user) => {
    const trip = mongoose.isValidObjectId(id) ? await tripPlanRepository.findPublicById(String(id)) : null;
    if (!trip) {
        throw new HttpError(404, "Data Trip not found!");
    }
    await postAccessService.assertCanView(trip, user, "Data Trip not found!");
    return tripService.duplicateTrip(trip, user._id);
};

// The public posts of one account (:id or "me"), newest first, same cards and paging as the
// public list. Only public, not deleted trips: nothing private is reachable here. A missing,
// malformed or deleted / not confirmed account is 404, a suspended one 403.
const listUserPosts = async (viewer, userId, query = {}) => {
    const id = userId === "me" ? viewer._id : userId;
    const target = mongoose.isValidObjectId(id) ? await userRepository.findById(String(id)) : null;
    if (!target || target.isActive === "delete" || target.isActive === "notActive") {
        throw new HttpError(404, "User not found");
    }
    if (target.isActive === "suspended") {
        throw new HttpError(403, "This account is suspended");
    }
    return listPublicTrips({ page: query.page, limit: query.limit }, viewer, String(target._id));
};

export default { listUserPosts, getVisibility, setVisibility, getPublicTrip, listPublicTrips, copyPublicTrip };
