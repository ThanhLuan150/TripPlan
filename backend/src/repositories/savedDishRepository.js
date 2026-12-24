import SavedDish from "../models/SavedDish.js";

const listByUser = (userId) => SavedDish.find({ userId: { $eq: userId } }).sort({ createdAt: -1 }).lean();
const countByUser = (userId) => SavedDish.countDocuments({ userId: { $eq: userId } });

// saving the same dish twice gives the first copy back
const save = (userId, dishId, dish) =>
    SavedDish.findOneAndUpdate(
        { userId: { $eq: userId }, dishId: { $eq: dishId } },
        { $setOnInsert: { userId, dishId, dish, createdAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const findByDishIds = (userId, dishIds) => SavedDish.find({ userId: { $eq: userId }, dishId: { $in: dishIds } }).select("dishId").lean();

// false when the person has no such saved dish
const removeOwned = async (id, userId) => (await SavedDish.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } })).deletedCount > 0;

export default { listByUser, countByUser, save, findByDishIds, removeOwned };
