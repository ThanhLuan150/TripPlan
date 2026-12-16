import TripSettlement from "../models/TripSettlement.js";

// Every query is scoped to the trip: a settlement of another trip never matches.
const findByTrip = (tripId) => TripSettlement.find({ tripId: { $eq: tripId } }).sort({ createdAt: -1, _id: -1 }).lean();

const findOne = (id, tripId) => TripSettlement.findOne({ _id: id, tripId: { $eq: tripId } }).lean();

const create = (data) => TripSettlement.create(data);

// only a "paid" settlement can be voided; null when it was already voided (or is gone)
const markVoided = (id, voidedBy) =>
    TripSettlement.findOneAndUpdate({ _id: id, status: "paid" }, { $set: { status: "voided", voidedBy, voidedAt: new Date() } }, { new: true }).lean();

// admin panel: counts only
const statsAll = async () => {
    const rows = await TripSettlement.aggregate([{ $group: { _id: "$status", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]);
    const by = Object.fromEntries(rows.map((row) => [row._id, row]));
    return { paid: by.paid?.n ?? 0, voided: by.voided?.n ?? 0, paidAmount: by.paid?.amount ?? 0 };
};

export default { findByTrip, findOne, create, markVoided, statsAll };
