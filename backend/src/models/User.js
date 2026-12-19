import mongoose from "mongoose";

export const ROLES = ["user", "admin"];

// Travel preference options the AI can personalize with (see travelPreferenceService). One system:
// "categories" are the broad interests; the other groups refine them.
export const PREFERENCE_CATEGORIES = ["nature", "food", "culture", "shopping", "discovery"];
// kind of trip
export const PREFERENCE_TRAVEL_STYLES = ["relaxation", "adventure", "cultural", "family", "romantic", "backpacking", "luxury", "foodie"];
// food
export const PREFERENCE_CUISINES = ["vietnamese", "streetFood", "seafood", "vegetarian", "cafe", "bbq", "asian", "western"];
// things to do
export const PREFERENCE_ACTIVITIES = ["swimming", "hiking", "camping", "photography", "sightseeing", "nightlife", "museums", "festivals", "spa"];
// kind of place
export const PREFERENCE_DESTINATION_TYPES = ["beach", "mountain", "island", "city", "countryside", "ancientTown", "nationalPark", "waterfall"];

const UserSchema = mongoose.Schema({
    username: {
        type: String,
        required: [true, "Username is required field!"],
        unique: true,
        lowercase: true,
    },
    fullname: String,
    address: String,
    fcmToken: String,
    email: {
        type: String,
        required: [true, "Email is required field!"],
        unique: true,
        lowercase: true,
    },
    image: {
        type: String,
        default: "https://cdn.sforum.vn/sforum/wp-content/uploads/2023/10/avatar-trang-67.jpg",
    },
    backgroundImage: {
        type: String,
        default: "https://png.pngtree.com/thumb_back/fh260/background/20210915/pngtree-geometric-pattern-white-gold-minimalist-creative-background-image_879782.jpg",
    },
    phone: { type: String },
    city: { type: String },
    level: { type: Number, default: 1 },
    experience: { type: Number, default: 0 },
    password: {
        type: String,
        required: [true, "Password is required field!"],
    },
    // password reset link: sha256 of the token in the emailed link (the token itself is never stored)
    // and when the link stops working
    resetTokenHash: String,
    resetPasswordExpires: Date,
    // "notActive" until the email is confirmed, "active", "suspended" (blocked by
    // an admin, can be restored) or "delete"
    isActive: { type: String, default: "notActive" },
    suspendReason: String,
    suspendedAt: Date,
    // end of a temporary suspension (ADMIN-006); empty = indefinite. The account is restored on its own after it.
    suspendedUntil: Date,
    // admin who suspended the account
    suspendedBy: String,
    // last successful sign-in
    lastLoginAt: Date,
    // last authenticated request (updated at most every few minutes)
    lastActiveAt: Date,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    role: { type: String, enum: ROLES, default: "user" },
    refreshToken: String,
    // optional AI travel preferences of the account; absent until the user sets them
    travelPreferences: {
        type: {
            categories: { type: [String], enum: PREFERENCE_CATEGORIES, default: [] },
            travelStyles: { type: [String], enum: PREFERENCE_TRAVEL_STYLES, default: [] },
            cuisines: { type: [String], enum: PREFERENCE_CUISINES, default: [] },
            activities: { type: [String], enum: PREFERENCE_ACTIVITIES, default: [] },
            destinationTypes: { type: [String], enum: PREFERENCE_DESTINATION_TYPES, default: [] },
            notes: { type: String, default: "", maxlength: 300 },
            updatedAt: Date,
        },
        default: undefined,
        _id: false,
    },
    // which optional notification types the account wants (UX-005); a missing value = the default (on)
    notificationPreferences: {
        type: {
            updates: { type: Boolean, default: true },
            tips: { type: Boolean, default: true },
            promotions: { type: Boolean, default: true },
            // community activity (COMMUNITY-010)
            likes: { type: Boolean, default: true },
            comments: { type: Boolean, default: true },
            replies: { type: Boolean, default: true },
            follows: { type: Boolean, default: true },
            mentions: { type: Boolean, default: true },
            interactions: { type: Boolean, default: true },
        },
        default: undefined,
        _id: false,
    },
    // schedule reminders (NOTIFICATION-001); missing / partial = the defaults (see reminderSettingsService)
    reminderSettings: {
        type: {
            // IANA time zone the reminder times are read in, e.g. "Asia/Ho_Chi_Minh"
            timezone: String,
            // "HH:MM" local time of the trip start / end reminders
            tripTime: String,
            tripStart: { enabled: Boolean, daysBefore: Number },
            tripEnd: { enabled: Boolean, daysBefore: Number },
            // reminder about the next day's plan, sent at "HH:MM" local time
            daily: { enabled: Boolean, time: String },
        },
        default: undefined,
        _id: false,
    },
    // set when the user skipped the preferences step; cleared when they save preferences
    preferencesSkippedAt: Date,
});

UserSchema.pre("save", function (next) {
    if (!this.fullname) {
        this.fullname = this.username;
    }
    next();
});

UserSchema.index({ isActive: 1, role: 1, experience: -1 }); // people search / ranking: usable accounts, most experienced first
UserSchema.index({ isActive: 1, suspendedUntil: 1 }); // automatic end of suspensions
UserSchema.index({ createdAt: 1 }); // admin analytics: sign-ups of a date range
UserSchema.index({ lastActiveAt: 1 }); // admin analytics: active accounts of a date range

const User = mongoose.model("User", UserSchema);

export default User;
