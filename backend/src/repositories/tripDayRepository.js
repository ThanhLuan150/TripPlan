import TripDay from "../models/TripDay.js";

const create = (data) => TripDay.create(data);

const findByTripId = (tripId) => TripDay.find({ tripId }).sort({ day: 1 });

const findById = (id) => TripDay.findById(id);

const updateById = (id, update) => TripDay.findByIdAndUpdate(id, { $set: update }, { new: true });

// Days whose date is inside [from, to] (the scheduler's daily reminder)
const findByDateBetween = (from, to) => TripDay.find({ date: { $gte: from, $lte: to } }).lean();

export default { findByDateBetween, create, findById, findByTripId, updateById };
