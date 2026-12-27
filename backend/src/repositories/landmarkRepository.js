import LandmarkRecognition from "../models/LandmarkRecognition.js";
import LandmarkCandidate from "../models/LandmarkCandidate.js";
import LandmarkConversation from "../models/LandmarkConversation.js";
import SavedLandmark from "../models/SavedLandmark.js";

// AI-014: recognitions, their candidates, the questions and the saved collection. Every lookup of a person's data names the owner.

const create = async (data) => (await LandmarkRecognition.create(data)).toObject();
const update = (id, data) => LandmarkRecognition.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
const findOwned = (id, userId) => LandmarkRecognition.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();
const listByUser = (userId, { skip, limit }) =>
    LandmarkRecognition.find({ userId: { $eq: userId } }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
const countByUser = (userId) => LandmarkRecognition.countDocuments({ userId: { $eq: userId } });

const remove = async (id) => {
    await LandmarkConversation.deleteMany({ recognitionId: { $eq: id } });
    await LandmarkCandidate.deleteMany({ recognitionId: { $eq: id } });
    await LandmarkRecognition.deleteOne({ _id: { $eq: id } });
};

const listImagesOlderThan = (before, limit) =>
    LandmarkRecognition.find({ imageReference: { $ne: null }, createdAt: { $lt: before } }).limit(limit).select("imageReference").lean();
const countImages = () => LandmarkRecognition.countDocuments({ imageReference: { $ne: null } });

const createCandidates = async (rows) => (await LandmarkCandidate.insertMany(rows)).map((row) => row.toObject());
const listCandidates = (recognitionId) => LandmarkCandidate.find({ recognitionId: { $eq: recognitionId } }).sort({ position: 1 }).lean();
// the first candidate of each recognition, for the history list
const listTopCandidates = (recognitionIds) => LandmarkCandidate.find({ recognitionId: { $in: recognitionIds }, position: { $in: [0, 1] } }).sort({ position: 1 }).lean();

const addConversation = async (data) => (await LandmarkConversation.create(data)).toObject();
const listConversations = (recognitionId, userId) =>
    LandmarkConversation.find({ recognitionId: { $eq: recognitionId }, userId: { $eq: userId } }).sort({ createdAt: 1 }).limit(100).lean();

const listSaved = (userId) => SavedLandmark.find({ userId: { $eq: userId } }).sort({ createdAt: -1 }).lean();
const countSaved = (userId) => SavedLandmark.countDocuments({ userId: { $eq: userId } });
const findSavedByCandidates = (userId, candidateIds) =>
    SavedLandmark.find({ userId: { $eq: userId }, candidateId: { $in: candidateIds } }).select("candidateId").lean();
const save = (userId, candidateId, data) =>
    SavedLandmark.findOneAndUpdate(
        { userId: { $eq: userId }, candidateId: { $eq: candidateId } },
        { $setOnInsert: { ...data, userId, candidateId, createdAt: new Date() } },
        { new: true, upsert: true },
    ).lean();
const findSavedOwned = (id, userId) => SavedLandmark.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();
const removeSavedOwned = async (id, userId) => (await SavedLandmark.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } })).deletedCount > 0;

export default {
    create, update, findOwned, listByUser, countByUser, remove, listImagesOlderThan, countImages,
    createCandidates, listCandidates, listTopCandidates, addConversation, listConversations,
    listSaved, countSaved, findSavedByCandidates, save, findSavedOwned, removeSavedOwned,
};
