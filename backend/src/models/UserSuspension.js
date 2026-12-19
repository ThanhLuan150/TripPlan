import mongoose from "mongoose";

export const SUSPENSION_KINDS = ["suspend", "restore", "expire"];

// Moderation history of an account (ADMIN-006): one row per suspension, restoration or automatic expiry.
// Rows are never edited or removed, and the account's own data is never touched by them.
const UserSuspensionSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: SUSPENSION_KINDS, required: true },
    reason: { type: String, default: "" },
    // end of a temporary suspension; null = indefinite (also null for restore / expire rows)
    until: { type: Date, default: null },
    // length asked for in days; null = indefinite
    days: { type: Number, default: null },
    // who did it; "system" (no id) for an automatic expiry
    actorId: { type: mongoose.Schema.ObjectId, ref: "User" },
    actorName: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
});

UserSuspensionSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("UserSuspension", UserSuspensionSchema);
