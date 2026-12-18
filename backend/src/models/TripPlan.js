import mongoose from "mongoose";

const TripPlanSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User" },
    startDate: Date,
    endDate: Date,
    location: String,
    imageUrl: String,
    transportCostTotal: Number,
    foodCostTotal: Number,
    otherCostTotal: Number,
    nameTrip: String,
    // UX-006: a short description of the trip written by its owner (searched by the global search)
    description: { type: String, trim: true, maxlength: 500 },
    // TRIP-006: default currency of the trip (ISO 4217). Old trips have none and count as VND.
    currency: { type: String, default: undefined, uppercase: true, trim: true, minlength: 3, maxlength: 3 },
    // "active" or "delete" (soft delete)
    status: { type: String, default: "active" },
    // Who may open the trip: "private" (only the owner, and admins in the admin panel) or
    // "public" (anyone may read it, read only). Old trips have no value and count as private.
    visibility: { type: String, enum: ["private", "public"], default: "private" },
    // Sharing by link: the link works only while shareEnabled and the token matches.
    // Turning sharing off removes the token, so an old link never works again.
    shareEnabled: { type: Boolean, default: false },
    shareToken: { type: String, unique: true, sparse: true },
    // what the link allows; only "view" (read only) exists, there is no shared editing
    sharePermission: { type: String, enum: ["view"], default: "view" },
    sharedAt: Date,
    // Share as a post (Travel Community): the author's short introduction shown with the trip
    // in the public list and page, and when it was shared. The post IS this public trip: nothing
    // of the plan is copied. Both are removed when the trip goes private again.
    postContent: { type: String, trim: true, maxlength: 1000 },
    postedAt: Date,
    // up to MAX_POST_IMAGES photos the owner chose for the post (urls of the owner's own uploads)
    postImages: { type: [String], default: undefined },
    // Who sees the post (only while visibility is "public", i.e. while the trip is a post): everybody,
    // the owner's followers, or only the owner. Old posts have no value and count as "public".
    postAudience: { type: String, enum: ["public", "followers", "only_me"], default: undefined },
});

// UX-006 global search and the lists: "my trips" and "public posts, newest first" are served by an index
TripPlanSchema.index({ userId: 1, status: 1 });
TripPlanSchema.index({ visibility: 1, status: 1, _id: -1 });
TripPlanSchema.index({ visibility: 1, postedAt: 1 }); // admin analytics: posts shared in a date range

// Model name kept as "Tripplan" so the existing "tripplans" collection is used.
const TripPlan = mongoose.model("Tripplan", TripPlanSchema);

export default TripPlan;
