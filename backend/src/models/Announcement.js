import mongoose from "mongoose";

export const ANNOUNCEMENT_STATUSES = ["draft", "published"];

// What an announcement is about. "system" (maintenance, security, policy) is mandatory: it is shown
// to everybody whatever their notification preferences. The others can be turned off per account
// (see notificationPreferenceService).
export const ANNOUNCEMENT_CATEGORIES = ["system", "updates", "tips", "promotions"];

// Notification written by an admin and shown to every user in the app's
// notifications screen. A published announcement becomes visible at `publishAt`
// (a future date = scheduled).
const AnnouncementSchema = mongoose.Schema({
    title: { type: String, required: [true, "Title is required field!"], trim: true },
    message: { type: String, trim: true, default: "" },
    category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, default: "system" },
    status: { type: String, enum: ANNOUNCEMENT_STATUSES, default: "draft" },
    publishAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
});

const Announcement = mongoose.model("Announcement", AnnouncementSchema);

export default Announcement;
