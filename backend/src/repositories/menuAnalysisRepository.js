import MenuAnalysis from "../models/MenuAnalysis.js";
import RecognizedDish from "../models/RecognizedDish.js";

// AI-010: menu analyses and the dishes read from them. Every lookup of a person's data names the owner.

const create = async (data) => (await MenuAnalysis.create(data)).toObject();
const update = (id, data) => MenuAnalysis.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
const findOwned = (id, userId) => MenuAnalysis.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();
const listByUser = (userId, { skip, limit }) =>
    MenuAnalysis.find({ userId: { $eq: userId } }).sort({ createdAt: -1 }).skip(skip).limit(limit).select("-extractedText").lean();
const countByUser = (userId) => MenuAnalysis.countDocuments({ userId: { $eq: userId } });

const remove = async (id) => {
    await RecognizedDish.deleteMany({ analysisId: { $eq: id } });
    await MenuAnalysis.deleteOne({ _id: { $eq: id } });
};

// analyses that still have a photo and are older than `before`
const listImagesOlderThan = (before, limit) =>
    MenuAnalysis.find({ imageReference: { $ne: null }, createdAt: { $lt: before } }).limit(limit).select("imageReference").lean();

const countImages = () => MenuAnalysis.countDocuments({ imageReference: { $ne: null } });

const createDishes = async (dishes) => (await RecognizedDish.insertMany(dishes)).map((dish) => dish.toObject());
const listDishes = (analysisId) => RecognizedDish.find({ analysisId: { $eq: analysisId } }).sort({ position: 1 }).lean();
const findDishOwned = (id, userId) => RecognizedDish.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();

// keeps the latest `keep` questions of a dish
const addQuestion = (dishId, entry, keep) =>
    RecognizedDish.findByIdAndUpdate(dishId, { $push: { "metadata.questions": { $each: [entry], $slice: -keep } } }, { new: true }).lean();

export default {
    create, update, findOwned, listByUser, countByUser, remove, listImagesOlderThan, countImages,
    createDishes, listDishes, findDishOwned, addQuestion,
};
