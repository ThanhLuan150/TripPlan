import TripChange from "../models/TripChange.js";

const create = (data) => TripChange.create(data);

const listByTrip = (tripId, skip, limit) =>
    TripChange.find({ tripId }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean();

const countByTrip = (tripId) => TripChange.countDocuments({ tripId });

export default { create, listByTrip, countByTrip };
