import mongoose from "mongoose";

// An amount of money the user ACTUALLY spent on one of their trips. It is separate from
// TripBudgetEstimate (what the AI forecast) and never changes it: the two are only compared.
// Private to the owner: never copied with a trip and never part of a shared / public view.
export const EXPENSE_CATEGORIES = ["transport", "accommodation", "food", "activities", "shopping", "other"];

const TripExpenseSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // whole VND, > 0
    amount: { type: Number, required: true, min: 1 },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    // the day the money was spent (stored at 00:00 UTC, read back as yyyy-mm-dd)
    date: { type: Date, required: true },
    location: { type: String, trim: true, maxlength: 200, default: "" },
    note: { type: String, trim: true, maxlength: 500, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

// "expenses of this trip of this user", by day
TripExpenseSchema.index({ tripId: 1, userId: 1, date: -1 });

const TripExpense = mongoose.model("TripExpense", TripExpenseSchema);

export default TripExpense;
