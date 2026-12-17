import mongoose from "mongoose";

// An amount of money the user ACTUALLY spent on one of their trips. It is separate from
// TripBudgetEstimate (what the AI forecast) and never changes it: the two are only compared.
// Private to the owner: never copied with a trip and never part of a shared / public view.
export const EXPENSE_CATEGORIES = ["transport", "accommodation", "food", "activities", "shopping", "other"];
// TRIP-003 (group splitting): "none" = a personal expense (private to its author, the original tracker);
// "equal" / "custom" = a group expense shared with the trip's members, divided into `shares`.
export const SPLIT_TYPES = ["none", "equal", "custom"];
export const SHARED_SPLIT_TYPES = ["equal", "custom"];

const TripExpenseSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // whole VND, > 0: the LEDGER amount. Every total, budget comparison and group balance is made from it.
    // For an expense recorded in another currency it is originalAmount x exchangeRate, rounded, fixed at recording time.
    amount: { type: Number, required: true, min: 1 },
    // TRIP-006 multi-currency: what the user really paid, in the currency they paid in. It is never lost or converted away.
    // Old expenses have none of these four fields and read as VND, originalAmount = amount, rate 1.
    currency: { type: String, default: "VND", uppercase: true, trim: true, minlength: 3, maxlength: 3 },
    originalAmount: { type: Number, min: 0 },
    // VND for 1 unit of `currency` AT THE TIME the expense was recorded (the "snapshot"): a later rate never changes it,
    // so the history of a trip does not move. 1 for VND.
    exchangeRate: { type: Number, default: 1, min: 0 },
    // when the provider computed that rate, and which provider (empty for VND)
    rateAt: Date,
    rateSource: { type: String, default: "" },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    // the day the money was spent (stored at 00:00 UTC, read back as yyyy-mm-dd)
    date: { type: Date, required: true },
    location: { type: String, trim: true, maxlength: 200, default: "" },
    note: { type: String, trim: true, maxlength: 500, default: "" },
    // group expenses only: who paid (a member of the trip, not necessarily the author)...
    paidBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    splitType: { type: String, enum: SPLIT_TYPES, default: "none" },
    // ...and what each participant owes, in whole VND. The shares always add up to `amount` exactly.
    shares: {
        type: [{ _id: false, userId: { type: mongoose.Schema.ObjectId, ref: "User", required: true }, amount: { type: Number, required: true, min: 1 } }],
        default: undefined,
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

// "expenses of this trip of this user", by day
TripExpenseSchema.index({ tripId: 1, userId: 1, date: -1 });
// "group expenses of this trip"
TripExpenseSchema.index({ tripId: 1, splitType: 1, date: -1 });

const TripExpense = mongoose.model("TripExpense", TripExpenseSchema);

export default TripExpense;
