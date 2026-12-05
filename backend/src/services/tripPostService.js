import tripPlanRepository from "../repositories/tripPlanRepository.js";
import tripDayRepository from "../repositories/tripDayRepository.js";
import tripVisibilityService, { publicUrlOf, visibilityOf } from "./tripVisibilityService.js";
import imageRepository from "../repositories/imageRepository.js";
import postAccessService, { audienceOf } from "./postAccessService.js";
import HttpError from "../utils/HttpError.js";

// Share a trip as a post of the Travel Community. The post IS the public trip: it is linked by
// the trip's own id and carries only the author's introduction, so the plan is never copied and
// the reader always sees the current plan. Only the owner gets here (ownTrip), and a trip is
// published only by this explicit action: nothing makes a private trip public by itself.

export const MAX_POST_LENGTH = 1000;
export const MAX_POST_IMAGES = 5;
const FILE_URL = /\/files\/([a-f0-9]{24})$/i;

const statusOf = (trip) => {
    const posted = visibilityOf(trip) === "public";
    return {
        tripId: trip._id,
        isPosted: posted,
        visibility: visibilityOf(trip),
        audience: posted ? audienceOf(trip) : null,
        content: posted ? trip.postContent ?? "" : "",
        images: posted ? trip.postImages ?? [] : [],
        postedAt: posted ? trip.postedAt ?? null : null,
        publicUrl: publicUrlOf(trip._id, visibilityOf(trip)),
    };
};

// trip: loaded by ownTrip (owned by the user, not deleted)
const getPost = async (trip) => ({ message: "Get trip post successfully", ...statusOf(trip) });

// The introduction is optional text; anything else than text or too long is rejected.
const cleanContent = (value) => {
    if (value === undefined || value === null) {
        return "";
    }
    if (typeof value !== "string") {
        throw new HttpError(400, "content must be text");
    }
    const content = value.trim();
    if (content.length > MAX_POST_LENGTH) {
        throw new HttpError(400, `content must be at most ${MAX_POST_LENGTH} characters`);
    }
    return content;
};

// Publishes the trip with the introduction. Sharing again only changes the introduction
// (the date of the first share stays), so it is idempotent. A trip without any day has
// nothing to show, so it cannot be shared yet.
// The photos of the post: urls of images the OWNER uploaded (POST /upload/image). Anything else (a link
// to another site, somebody else's upload, a missing file) is rejected, so a post can never show a
// stranger's picture or call an outside address. undefined keeps the current photos.
const cleanImages = async (trip, value, baseUrl) => {
    if (value === undefined) {
        return undefined;
    }
    if (!Array.isArray(value) || value.some((url) => typeof url !== "string")) {
        throw new HttpError(400, "images must be a list of image urls");
    }
    if (value.length > MAX_POST_IMAGES) {
        throw new HttpError(400, `A post has at most ${MAX_POST_IMAGES} images`);
    }
    const ids = [...new Set(value.map((url) => FILE_URL.exec(url.trim())?.[1]))];
    if (ids.includes(undefined)) {
        throw new HttpError(400, "images must be images uploaded to this app");
    }
    for (const id of ids) {
        const file = await imageRepository.findById(id);
        if (!file || String(file.metadata?.userId) !== String(trip.userId)) {
            throw new HttpError(400, "images must be images you uploaded");
        }
    }
    return ids.map((id) => `${baseUrl}/files/${id.toLowerCase()}`);
};

const sharePost = async (trip, body = {}, baseUrl = "") => {
    const content = cleanContent(body.content);
    // undefined keeps the audience the post has (a new post is public)
    const audience = body.audience === undefined ? undefined : postAccessService.cleanAudience(body.audience);
    const images = await cleanImages(trip, body.images, baseUrl);
    if ((await tripDayRepository.findByTripId(trip._id)).length === 0) {
        throw new HttpError(400, "Add at least one day to the trip before sharing it");
    }
    const alreadyPosted = visibilityOf(trip) === "public";
    const postedAt = alreadyPosted && trip.postedAt ? trip.postedAt : new Date();
    const updated = await tripPlanRepository.setPost(trip._id, content, postedAt, images, audience);
    return { message: alreadyPosted ? "Post updated" : "Trip shared as a post", ...statusOf(updated ?? { ...trip, visibility: "public", postContent: content, postedAt, postImages: images ?? trip.postImages, postAudience: audience }) };
};

// Removes the post: the trip goes back to private (and its share link is revoked, exactly like
// turning the visibility off) and the introduction is dropped. The trip itself is kept.
// Idempotent.
const removePost = async (trip) => {
    await tripVisibilityService.setVisibility(trip, "private");
    return { message: "Post removed", ...statusOf({ _id: trip._id, visibility: "private" }) };
};

// Changes who sees the post without touching its text or photos. The trip must already be a post.
const setAudience = async (trip, body = {}) => {
    const audience = postAccessService.cleanAudience(body.audience);
    if (visibilityOf(trip) !== "public") {
        throw new HttpError(400, "Share the trip as a post first");
    }
    const updated = await tripPlanRepository.setPostAudience(trip._id, audience);
    return { message: "Post audience updated", ...statusOf(updated ?? { ...trip, postAudience: audience }) };
};

export default { getPost, sharePost, removePost, setAudience };
