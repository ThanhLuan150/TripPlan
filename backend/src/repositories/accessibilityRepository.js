import AccessibilityPreference from "../models/AccessibilityPreference.js";
import AccessibilityAssessment from "../models/AccessibilityAssessment.js";
import AccessibilityDestination from "../models/AccessibilityDestination.js";
import { keywordPattern } from "../utils/searchPattern.js";

// AI-011: preferences, assessments and places. Every lookup of a person's data names the owner.

const findPreference = (userId) => AccessibilityPreference.findOne({ userId: { $eq: userId } }).lean();
const savePreference = (userId, data) =>
    AccessibilityPreference.findOneAndUpdate(
        { userId: { $eq: userId } },
        { $set: { ...data, updatedAt: new Date() }, $setOnInsert: { userId, createdAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

const createAssessment = async (data) => (await AccessibilityAssessment.create(data)).toObject();
const findFreshAssessment = (userId, destinationId, cacheKey, now) =>
    AccessibilityAssessment.findOne({ userId: { $eq: userId }, destinationId: { $eq: destinationId }, cacheKey: { $eq: cacheKey }, expiresAt: { $gt: now } })
        .sort({ assessedAt: -1 })
        .lean();
const findAssessmentOwned = (id, userId) => AccessibilityAssessment.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();

const findDestination = (id) => AccessibilityDestination.findOne({ _id: { $eq: id } }).lean();
const findDestinationByKey = (key) => AccessibilityDestination.findOne({ key: { $eq: key } }).lean();

// creates the place of this key once, even when two requests arrive together
const ensureDestination = (key, data) =>
    AccessibilityDestination.findOneAndUpdate({ key: { $eq: key } }, { $setOnInsert: { ...data, key, createdAt: new Date() } }, { new: true, upsert: true }).lean();

const updateDestination = (id, data) =>
    AccessibilityDestination.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();

const addViewer = (id, userId) => AccessibilityDestination.updateOne({ _id: { $eq: id } }, { $addToSet: { viewers: userId } });

const SEARCH_LIMIT = 300;
const textFilter = (q, province) => ({
    ...(q && { name: new RegExp(keywordPattern(q), "i") }),
    ...(province && { province: { $eq: province } }),
});

// places everybody may see, plus the ones this person typed themselves
const searchDestinations = ({ userId, q, province }) =>
    AccessibilityDestination.find({ ...textFilter(q, province), $or: [{ listed: true }, { viewers: userId }] })
        .sort({ name: 1 })
        .limit(SEARCH_LIMIT)
        .lean();

// the admin panel: public places only (a typed name can be private)
const listListed = ({ q }) =>
    AccessibilityDestination.find({ ...textFilter(q), listed: true }).sort({ updatedAt: -1 }).limit(SEARCH_LIMIT).lean();

const removeDestination = async (id) => {
    await AccessibilityAssessment.deleteMany({ destinationId: { $eq: id } });
    await AccessibilityDestination.deleteOne({ _id: { $eq: id } });
};

const countFactsOfSource = (sourceId) => AccessibilityDestination.countDocuments({ "facts.sourceId": sourceId });
const countListed = () => AccessibilityDestination.countDocuments({ listed: true });

export default {
    findPreference, savePreference, createAssessment, findFreshAssessment, findAssessmentOwned, findDestination,
    findDestinationByKey, ensureDestination, updateDestination, addViewer, searchDestinations, listListed,
    removeDestination, countFactsOfSource, countListed,
};
