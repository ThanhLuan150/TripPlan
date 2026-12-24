import mongoose from "mongoose";

export const FACT_STATUSES = ["yes", "limited", "no"];
export const MAX_FACTS = 40;
export const MAX_NOTE_LENGTH = 300;

// AI-011: a place and what is KNOWN about its accessibility. Nothing here is written by the AI.
// "facts" are recorded by an admin from a verified source; "openData" is what OpenStreetMap contributors mapped.
const FactSchema = mongoose.Schema(
    {
        category: { type: String, required: true },
        status: { type: String, enum: FACT_STATUSES, required: true },
        note: { type: String, default: "", maxlength: MAX_NOTE_LENGTH },
        sourceId: { type: mongoose.Schema.ObjectId, ref: "AccessibilitySource", required: true },
        verifiedAt: { type: Date, required: true },
    },
    { _id: false },
);

const AccessibilityDestinationSchema = mongoose.Schema({
    name: { type: String, required: true, trim: true },
    province: { type: String, default: "", trim: true },
    key: { type: String, required: true, unique: true },
    address: { type: String, default: "" },
    latitude: { type: Number, default: undefined },
    longitude: { type: Number, default: undefined },
    // false = a name somebody typed that no source knows: only the people who typed it (viewers) see it
    listed: { type: Boolean, default: false },
    viewers: [{ type: mongoose.Schema.ObjectId, ref: "User" }],
    facts: { type: [FactSchema], default: [] },
    openData: { type: mongoose.Schema.Types.Mixed, default: undefined },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

AccessibilityDestinationSchema.index({ listed: 1, province: 1, name: 1 });

export default mongoose.model("AccessibilityDestination", AccessibilityDestinationSchema);
