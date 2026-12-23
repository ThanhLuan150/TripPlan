import RecoverySuggestion from "../models/RecoverySuggestion.js";

const createMany = async (docs) => (await RecoverySuggestion.insertMany(docs)).map((doc) => doc.toObject());

const listByDisruption = (disruptionId) => RecoverySuggestion.find({ disruptionId }).sort({ createdAt: 1, _id: 1 }).lean();

const setStatus = (id, status) => RecoverySuggestion.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean();

// a new analysis or a new set of options replaces the ones not used; the applied / undone ones stay (history)
const removeProposed = (disruptionId) => RecoverySuggestion.deleteMany({ disruptionId, status: "proposed" });

export default { createMany, listByDisruption, setStatus, removeProposed };
