import mongoose from "mongoose";

// TRIP-004: the packing checklist of ONE person for ONE trip. Everybody who can open the trip (owner and
// members) has a list of their own: what you pack is personal, so nobody reads or changes another person's list.
//
// The items are in their own collection (PackingItem). Their category is either one of PACKING_CATEGORIES
// (fixed ids, the apps translate them) or the id of one of the custom categories below.
export const PACKING_CATEGORIES = ["clothing", "toiletries", "medical", "documents", "electronics", "accessories", "other"];

const CustomCategorySchema = mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 40 },
});

const PackingListSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    // categories the user made up ("Beach", "Kids"...), at most MAX_CUSTOM_CATEGORIES
    customCategories: { type: [CustomCategorySchema], default: [] },
    // set when the AI wrote suggestions for this list: short notes (the weather, assumptions) and when
    aiNotes: { type: [String], default: [] },
    aiGeneratedAt: Date,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

// one list per person and trip (also what makes "create" safe to repeat)
PackingListSchema.index({ tripId: 1, userId: 1 }, { unique: true });

const PackingList = mongoose.model("PackingList", PackingListSchema);

export default PackingList;
