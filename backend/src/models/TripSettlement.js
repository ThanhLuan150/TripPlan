import mongoose from "mongoose";

// TRIP-003: a debt payment between two members of a group trip ("from" handed `amount` VND to "to").
// No payment gateway: it only RECORDS that the money changed hands outside the app. A settlement never
// edits an expense, it is a separate entry that is subtracted from what is owed.
//   paid   -> counts against the debt
//   voided -> taken back (a mistake or a dispute); kept for the history but ignored by the balances
export const SETTLEMENT_STATUSES = ["paid", "voided"];

const TripSettlementSchema = mongoose.Schema({
    tripId: { type: mongoose.Schema.ObjectId, ref: "Tripplan", required: true },
    // the debtor who paid, and the creditor who received
    fromUserId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    toUserId: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    // whole VND, > 0
    amount: { type: Number, required: true, min: 1 },
    note: { type: String, trim: true, maxlength: 200, default: "" },
    status: { type: String, enum: SETTLEMENT_STATUSES, required: true, default: "paid" },
    // who recorded it (one of the two people, the owner)
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User", required: true },
    voidedBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    voidedAt: Date,
    createdAt: { type: Date, default: Date.now },
});

// "settlement history of this trip", newest first
TripSettlementSchema.index({ tripId: 1, createdAt: -1 });

const TripSettlement = mongoose.model("TripSettlement", TripSettlementSchema);

export default TripSettlement;
