import mongoose from "mongoose";

export const PREFERENCE_TYPES = ["vegetarian", "vegan", "halal", "gluten_free", "dairy_free"];
export const MAX_EXCLUDED = 30;
export const MAX_EXCLUDED_LENGTH = 40;

// AI-010: what one person wants to avoid. One document per account.
const FoodPreferenceSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true, unique: true },
    preferenceType: [{ type: String, enum: PREFERENCE_TYPES }],
    excludedIngredients: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

const FoodPreference = mongoose.model("FoodPreference", FoodPreferenceSchema);

export default FoodPreference;
