import mongoose from "mongoose";

// The reactions of a post, like Facebook: like, love, care, haha, wow, sad, angry. A user has at most one
// reaction per post (changing it replaces it); "like" is the default and what old rows without a type mean.
export const REACTIONS = ["like", "love", "care", "haha", "wow", "sad", "angry"];

// "userId likes the public trip (post) tripId". One row per (trip, user), so the same
// like can never exist twice. The like count is counted from these rows (not a counter
// stored on the trip), so it can never drift from the real likes.
const PostLikeSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    type: { type: String, enum: REACTIONS, default: "like" },
    createdAt: { type: Date, default: Date.now },
});

// no duplicate like (also guards concurrent requests), "did I like this" lookups and per-trip counts
PostLikeSchema.index({ tripId: 1, userId: 1 }, { unique: true });
// "what did this user like" lookups
PostLikeSchema.index({ userId: 1 });

const PostLike = mongoose.model("PostLike", PostLikeSchema);

export default PostLike;
