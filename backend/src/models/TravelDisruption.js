import mongoose from "mongoose";

// AI-009 Travel Disruption Recovery: an unexpected event somebody reported about ONE trip.
export const DISRUPTION_CATEGORIES = ["flight", "transport", "attraction_closure", "missed_reservation", "schedule_change", "personal", "other"];
// reported -> analyzed -> options_ready -> (applying) -> applied -> undone. A new analysis goes back to "analyzed".
export const DISRUPTION_STATUSES = ["reported", "analyzed", "options_ready", "applying", "applied", "undone"];
export const MAX_DESCRIPTION = 1000;
export const MAX_CUSTOM_CATEGORY = 60;
export const MAX_ATTACHMENTS = 3;
export const MAX_DELAY_MINUTES = 7 * 24 * 60;

const TravelDisruptionSchema = mongoose.Schema({
    tripPlanId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    reportedBy: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    category: { type: String, enum: DISRUPTION_CATEGORIES, required: true },
    // the reporter's own name of the event, for "other"
    customCategory: { type: String, trim: true, maxlength: MAX_CUSTOM_CATEGORY, default: undefined },
    description: { type: String, trim: true, required: true, maxlength: MAX_DESCRIPTION },
    affectedActivityIds: [{ type: mongoose.Schema.ObjectId, ref: "Challenge" }],
    // the calendar day of the trip the event happens on ("YYYY-MM-DD"); null = not tied to one day
    date: { type: String, default: null },
    expectedDelayMinutes: { type: Number, default: null },
    // urls of images the reporter uploaded to this app
    attachments: { type: [String], default: [] },
    // nothing here is checked with an airline or a venue: the app has no provider for that
    source: { type: String, enum: ["user_reported"], default: "user_reported" },
    status: { type: String, enum: DISRUPTION_STATUSES, default: "reported" },
    analysis: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

TravelDisruptionSchema.index({ tripPlanId: 1, createdAt: -1 });
TravelDisruptionSchema.index({ createdAt: 1 }); // admin: category totals of a date range

const TravelDisruption = mongoose.model("TravelDisruption", TravelDisruptionSchema);

export default TravelDisruption;
