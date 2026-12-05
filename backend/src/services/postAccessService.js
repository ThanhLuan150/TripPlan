import followRepository from "../repositories/followRepository.js";
import HttpError from "../utils/HttpError.js";

// Who may read a post. The audience is chosen by the owner: "public" (everybody), "followers" (the
// owner and the accounts that follow them) or "only_me". Posts saved before this existed have no
// audience and are public. A post the viewer may not read answers exactly like a missing one (404).

export const AUDIENCES = ["public", "followers", "only_me"];

export const audienceOf = (post) => (AUDIENCES.includes(post?.postAudience) ? post.postAudience : "public");

const sameId = (a, b) => String(a) === String(b);

const canView = async (post, viewer) => {
    const audience = audienceOf(post);
    if (audience === "public") {
        return true;
    }
    if (!viewer) {
        return false;
    }
    if (sameId(post.userId, viewer._id)) {
        return true;
    }
    return audience === "followers" && (await followRepository.exists(viewer._id, post.userId));
};

// Returns the post, or throws the same 404 a missing post gives.
const assertCanView = async (post, viewer, message = "Post not found") => {
    if (!(await canView(post, viewer))) {
        throw new HttpError(404, message);
    }
    return post;
};

// What the list queries need to filter by audience: { viewerId, followingIds }.
const accessFor = async (viewer) => ({
    viewerId: viewer?._id ?? null,
    followingIds: viewer ? await followRepository.followingIds(viewer._id) : [],
});

const cleanAudience = (value) => {
    if (typeof value !== "string" || !AUDIENCES.includes(value)) {
        throw new HttpError(400, `audience must be one of: ${AUDIENCES.join(", ")}`);
    }
    return value;
};

export default { canView, assertCanView, accessFor, cleanAudience };
