import RecoveryHistory from "../models/RecoveryHistory.js";

const create = async (data) => (await RecoveryHistory.create(data)).toObject();

const update = (id, data) => RecoveryHistory.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();

const remove = (id) => RecoveryHistory.deleteOne({ _id: id });

const listByDisruption = (disruptionId) => RecoveryHistory.find({ disruptionId }).sort({ createdAt: -1, _id: -1 }).lean();

export default { create, update, remove, listByDisruption };
