import FoodPreference from "../models/FoodPreference.js";

const findByUser = (userId) => FoodPreference.findOne({ userId: { $eq: userId } }).lean();

const save = (userId, data) =>
    FoodPreference.findOneAndUpdate(
        { userId: { $eq: userId } },
        { $set: { ...data, updatedAt: new Date() }, $setOnInsert: { userId, createdAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

export default { findByUser, save };
