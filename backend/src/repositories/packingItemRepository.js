import PackingItem from "../models/PackingItem.js";

// Every query is scoped to the list (which belongs to one trip and one person): an item of another list never matches.
const findByList = (listId) => PackingItem.find({ listId: { $eq: listId } }).sort({ createdAt: 1, _id: 1 }).lean();

const findOne = (id, listId) => PackingItem.findOne({ _id: id, listId: { $eq: listId } }).lean();

const create = (data) => PackingItem.create(data);

const createMany = (docs) => (docs.length ? PackingItem.insertMany(docs) : Promise.resolve([]));

const update = (id, data) => PackingItem.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();

// marking sets the time, unmarking clears it
const setPacked = (id, packed) =>
    PackingItem.findByIdAndUpdate(
        id,
        packed ? { $set: { packed: true, packedAt: new Date(), updatedAt: new Date() } } : { $set: { packed: false, updatedAt: new Date() }, $unset: { packedAt: 1 } },
        { new: true },
    ).lean();

const remove = (id) => PackingItem.findByIdAndDelete(id);

const removeMany = (ids) => (ids.length ? PackingItem.deleteMany({ _id: { $in: ids } }) : Promise.resolve({ deletedCount: 0 }));

const removeByList = (listId) => PackingItem.deleteMany({ listId: { $eq: listId } });

// the items of a deleted custom category go to another category instead of disappearing
const moveCategory = (listId, from, to) => PackingItem.updateMany({ listId: { $eq: listId }, category: from }, { $set: { category: to, updatedAt: new Date() } });

// admin panel: counts only
const statsAll = async () => {
    const [items, packed] = await Promise.all([PackingItem.countDocuments({}), PackingItem.countDocuments({ packed: true })]);
    return { items, packed };
};

export default { findByList, findOne, create, createMany, update, setPacked, remove, removeMany, removeByList, moveCategory, statsAll };
