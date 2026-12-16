import mongoose from "mongoose";

// TRIP-004: one thing to pack. `source` tells who put it on the list: "ai" (a suggestion) or "manual" (the
// user, or an AI suggestion the user edited, which is theirs from then on).
export const PACKING_SOURCES = ["ai", "manual"];

const PackingItemSchema = mongoose.Schema({
    listId: { type: mongoose.Schema.ObjectId, ref: "PackingList", required: true },
    // copies of the list's trip and owner: let the admin panel count and the access checks stay cheap
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // a PACKING_CATEGORIES id or the id of a custom category of the list
    category: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 99, default: 1 },
    // short free text; for an AI suggestion, why it is on the list
    note: { type: String, trim: true, maxlength: 200, default: "" },
    packed: { type: Boolean, default: false },
    packedAt: Date,
    source: { type: String, enum: PACKING_SOURCES, default: "manual" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

PackingItemSchema.index({ listId: 1, createdAt: 1 });

const PackingItem = mongoose.model("PackingItem", PackingItemSchema);

export default PackingItem;
