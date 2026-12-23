import TravelDisruption from "../models/TravelDisruption.js";

const create = async (data) => (await TravelDisruption.create(data)).toObject();

const findById = (id) => TravelDisruption.findById(id).lean();

const listByTrip = (tripPlanId, limit) => TravelDisruption.find({ tripPlanId: { $eq: tripPlanId } }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();

const countByTrip = (tripPlanId) => TravelDisruption.countDocuments({ tripPlanId: { $eq: tripPlanId } });

const update = (id, data) => TravelDisruption.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();

// Moves a disruption from one of `from` to `to` in ONE step, so two requests can never both apply or undo it.
// null = it was not in one of those statuses.
const claim = (id, from, to) =>
    TravelDisruption.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: { status: to, updatedAt: new Date() } }, { new: false }).lean();

// ---- admin panel: totals only -------------------------------------------------------------------

const between = (from, to) => ({ createdAt: { $gte: from, $lt: to } });

const countByCategory = (from, to) =>
    TravelDisruption.aggregate([{ $match: between(from, to) }, { $group: { _id: "$category", count: { $sum: 1 } } }]);

const countByStatus = (from, to) =>
    TravelDisruption.aggregate([{ $match: between(from, to) }, { $group: { _id: "$status", count: { $sum: 1 } } }]);

export default { create, findById, listByTrip, countByTrip, update, claim, countByCategory, countByStatus };
