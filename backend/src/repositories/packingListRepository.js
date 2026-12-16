import PackingList from "../models/PackingList.js";

// Every query is scoped to the trip AND the person: somebody else's list never matches.
const findByTripUser = (tripId, userId) => PackingList.findOne({ tripId: { $eq: tripId }, userId: { $eq: userId } }).lean();

// Creates the list when there is none and returns the stored one either way (safe to repeat, and safe when
// two requests arrive together: the unique index keeps a single list). `created` tells which happened.
const ensure = async (tripId, userId) => {
    const now = new Date();
    const result = await PackingList.findOneAndUpdate(
        { tripId: { $eq: tripId }, userId: { $eq: userId } },
        { $setOnInsert: { tripId, userId, customCategories: [], aiNotes: [], createdAt: now, updatedAt: now } },
        { new: true, upsert: true, includeResultMetadata: true },
    );
    return { list: result.value.toObject(), created: !result.lastErrorObject?.updatedExisting };
};

const touch = { $set: { updatedAt: new Date() } };

const addCategory = (id, name) =>
    PackingList.findByIdAndUpdate(id, { $push: { customCategories: { name } }, ...touch }, { new: true }).lean();

const renameCategory = (id, categoryId, name) =>
    PackingList.findOneAndUpdate(
        { _id: id, "customCategories._id": categoryId },
        { $set: { "customCategories.$.name": name, updatedAt: new Date() } },
        { new: true },
    ).lean();

const removeCategory = (id, categoryId) =>
    PackingList.findOneAndUpdate({ _id: id, "customCategories._id": categoryId }, { $pull: { customCategories: { _id: categoryId } }, ...touch }, { new: true }).lean();

// what the AI said about this list the last time it wrote suggestions
const setAi = (id, aiNotes) =>
    PackingList.findByIdAndUpdate(id, { $set: { aiNotes, aiGeneratedAt: new Date(), updatedAt: new Date() } }, { new: true }).lean();

const remove = (id) => PackingList.findByIdAndDelete(id);

// admin panel: counts only, never the content of a list
const statsAll = async () => {
    const [lists, withAi] = await Promise.all([PackingList.countDocuments({}), PackingList.countDocuments({ aiGeneratedAt: { $exists: true, $ne: null } })]);
    return { lists, withAi };
};

export default { findByTripUser, ensure, addCategory, renameCategory, removeCategory, setAi, remove, statsAll };
