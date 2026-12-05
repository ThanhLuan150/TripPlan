import mongoose from "mongoose";

export const MAX_COMMENT_LENGTH = 500;

// A comment of a user on a post (a public trip). The count shown on a post is counted from these
// rows, so it can never drift from the real comments.
const PostCommentSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: MAX_COMMENT_LENGTH },
    createdAt: { type: Date, default: Date.now },
});

// a page of one post's comments (oldest first) and per-post counts
PostCommentSchema.index({ tripId: 1, createdAt: 1 });

const PostComment = mongoose.model("PostComment", PostCommentSchema);

export default PostComment;
