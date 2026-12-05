import mongoose from "mongoose";
import { REACTIONS } from "./PostLike.js";

export const MAX_COMMENT_LENGTH = 500;

// A comment of a user on a post (a public trip), or a reply to one (parentId = the comment it answers;
// replies have one level, like Facebook). The count shown on a post is counted from these rows, so it can
// never drift from the real comments.
const PostCommentSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    // null / missing: a comment of the post itself
    parentId: { type: mongoose.Schema.ObjectId, ref: "PostComment", default: null },
    content: { type: String, required: true, trim: true, maxlength: MAX_COMMENT_LENGTH },
    // who liked the comment, and how many (kept together so "most relevant" can sort by it)
    likedBy: { type: [mongoose.Schema.ObjectId], default: [] },
    likesCount: { type: Number, default: 0 },
    // what each of them reacted with (like, love, haha...). A like without an entry here is a plain "like".
    reactions: { type: [{ _id: false, userId: { type: mongoose.Schema.ObjectId, ref: "User" }, type: { type: String, enum: REACTIONS } }], default: [] },
    // set when the writer changed the text ("Edited")
    editedAt: Date,
    createdAt: { type: Date, default: Date.now },
});

// a page of one post's comments and per-post counts
PostCommentSchema.index({ tripId: 1, createdAt: 1 });
// the replies of one comment
PostCommentSchema.index({ parentId: 1, createdAt: 1 });

const PostComment = mongoose.model("PostComment", PostCommentSchema);

export default PostComment;
