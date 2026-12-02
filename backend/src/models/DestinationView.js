import mongoose from "mongoose";

export const MAX_RECENT_DESTINATIONS = 20;

// "userId opened the destination (a province) recently". One row per (user, destination): opening
// it again only moves `viewedAt` to now, so the list never repeats a place. Private to the user:
// nothing here is ever shown to anyone else.
const DestinationViewSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    destination: { type: String, required: true, trim: true },
    viewedAt: { type: Date, default: Date.now },
});

// one row per place and user (also guards concurrent requests)
DestinationViewSchema.index({ userId: 1, destination: 1 }, { unique: true });
// "my recent destinations, newest first"
DestinationViewSchema.index({ userId: 1, viewedAt: -1 });

const DestinationView = mongoose.model("DestinationView", DestinationViewSchema);

export default DestinationView;
