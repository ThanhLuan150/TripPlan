import mongoose from "mongoose";

export const MAX_SAVED_DISHES = 500;

// AI-010: the personal food collection. A COPY of the dish, so it stays when the menu analysis is deleted.
const SavedDishSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    dishId: { type: mongoose.Schema.ObjectId, ref: "RecognizedDish", required: true },
    dish: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now },
});

SavedDishSchema.index({ userId: 1, dishId: 1 }, { unique: true });
SavedDishSchema.index({ userId: 1, createdAt: -1 });

const SavedDish = mongoose.model("SavedDish", SavedDishSchema);

export default SavedDish;
