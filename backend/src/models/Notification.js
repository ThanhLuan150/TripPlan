import mongoose from "mongoose";

// Types of the schedule reminders the server creates for a user (see reminderService).
export const REMINDER_TYPES = ["trip_start", "trip_end", "daily_itinerary"];
// Community activity (COMMUNITY-010): somebody else did something on the user's account or content
// (see activityNotificationService). Same collection and same endpoints as the reminders.
export const ACTIVITY_TYPES = ["post_like", "post_comment", "comment_reply", "comment_like", "new_follower", "mention", "post_save"];
// TRIP-001 / TRIP-002: the owner invited the user to a trip, and the invited person accepted or declined
// (always delivered, no preference switches them off)
export const SHARING_TYPES = ["trip_invite", "trip_invite_accepted", "trip_invite_declined"];
export const NOTIFICATION_TYPES = [...REMINDER_TYPES, ...ACTIVITY_TYPES, ...SHARING_TYPES];

// An in-app notification of ONE user (the reminder history shown in the notification center).
// The original model (tripDayId, notificationDate, isRead) had no owner and was never used, so it was
// upgraded: userId / type / tripId / data / dedupeKey were added, the old fields are kept.
// Admin announcements are a different thing (Announcement model, GET /announcements).
const NotificationSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User" },
    type: { type: String, enum: NOTIFICATION_TYPES },
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan" },
    tripDayId: { type: mongoose.Schema.ObjectId, ref: "TripDay" },
    // activity only: who did it (never the owner) and the comment it is about (tripId is the post)
    actorId: { type: mongoose.Schema.ObjectId, ref: "User" },
    commentId: { type: mongoose.Schema.ObjectId, ref: "PostComment" },
    // what the clients show (they translate the text themselves from type + data):
    // reminders: { tripName, location, startDate, endDate, daysBefore, date, dayNumber, title, activities: [name] }
    // activity:  { postTitle, snippet (start of the comment), reaction } (the actor's name and photo are read live)
    data: mongoose.Schema.Types.Mixed,
    // one reminder per user and event, e.g. "trip_start:<tripId>:2026-12-20": makes sending it twice
    // impossible, even with several server instances (unique index + upsert)
    dedupeKey: String,
    // moment the reminder was due (the user's local reminder time)
    notificationDate: Date,
    isRead: { type: Boolean, default: false },
    // "deleted" by the user: hidden, but kept so its dedupeKey still prevents the same reminder coming back
    deleted: { type: Boolean, default: false },
    deletedAt: Date,
    readAt: Date,
    createdAt: { type: Date, default: Date.now },
});

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, isRead: 1 });
NotificationSchema.index({ tripId: 1 });
NotificationSchema.index({ commentId: 1 }, { sparse: true });
// documents of the old shape have no dedupeKey: only the new ones are unique
NotificationSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } });

const Notification = mongoose.model("Notification", NotificationSchema);

export default Notification;
