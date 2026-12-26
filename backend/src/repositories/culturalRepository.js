import CulturalGuide from "../models/CulturalGuide.js";
import CulturalQuery from "../models/CulturalQuery.js";

// AI-012: guides and questions. Every read and write of a person's data names the owner.

const createGuide = async (data) => (await CulturalGuide.create(data)).toObject();
const findGuideOwned = (id, userId) => CulturalGuide.findOne({ _id: { $eq: id }, userId: { $eq: userId }, status: "visible" }).lean();
const findFreshGuide = (userId, cacheKey, now) =>
    CulturalGuide.findOne({ userId: { $eq: userId }, cacheKey: { $eq: cacheKey }, status: "visible", expiresAt: { $gt: now } }).sort({ generatedAt: -1 }).lean();
const listGuides = (userId, { saved, limit }) =>
    CulturalGuide.find({ userId: { $eq: userId }, status: "visible", ...(saved && { saved: true }) }).sort({ generatedAt: -1 }).limit(limit).lean();
const setSaved = (id, userId, saved) =>
    CulturalGuide.findOneAndUpdate({ _id: { $eq: id }, userId: { $eq: userId }, status: "visible" }, { $set: { saved } }, { new: true }).lean();
const removeGuideOwned = (id, userId) => CulturalGuide.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });

const createQuery = async (data) => (await CulturalQuery.create(data)).toObject();
const listQueries = (userId, { skip, limit }) => CulturalQuery.find({ userId: { $eq: userId } }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
const countQueries = (userId) => CulturalQuery.countDocuments({ userId: { $eq: userId } });
const removeQueryOwned = (id, userId) => CulturalQuery.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });

// ---- what the admin panel reads: never whose it is ----------------------------------------------

const adminFilter = ({ flagged, hidden }) => ({ ...(flagged && { "flags.0": { $exists: true } }), ...(hidden && { status: "hidden" }) });
const adminListGuides = (filter, limit) =>
    CulturalGuide.find(adminFilter(filter)).select("-userId -tripPlanId -activities -pointsOfInterest -startDate -endDate -cacheKey").sort({ generatedAt: -1 }).limit(limit).lean();
const adminFindGuide = (id) => CulturalGuide.findById(id).select("-userId").lean();
const setGuideStatus = (id, status) => CulturalGuide.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean();
const removeGuide = (id) => CulturalGuide.deleteOne({ _id: { $eq: id } });
const listFlaggedAnswers = (limit) =>
    CulturalQuery.find({ "flags.0": { $exists: true } }).select("answer flags destinationName countryCode language createdAt").sort({ createdAt: -1 }).limit(limit).lean();
const removeQuery = (id) => CulturalQuery.deleteOne({ _id: { $eq: id } });

const countContent = async () => {
    const [guides, savedGuides, hiddenGuides, flaggedGuides, questions, flaggedAnswers] = await Promise.all([
        CulturalGuide.countDocuments({}),
        CulturalGuide.countDocuments({ saved: true }),
        CulturalGuide.countDocuments({ status: "hidden" }),
        CulturalGuide.countDocuments({ "flags.0": { $exists: true } }),
        CulturalQuery.countDocuments({}),
        CulturalQuery.countDocuments({ "flags.0": { $exists: true } }),
    ]);
    return { guides, savedGuides, hiddenGuides, flaggedGuides, questions, flaggedAnswers };
};

export default {
    createGuide, findGuideOwned, findFreshGuide, listGuides, setSaved, removeGuideOwned, createQuery, listQueries, countQueries,
    removeQueryOwned, adminListGuides, adminFindGuide, setGuideStatus, removeGuide, listFlaggedAnswers, removeQuery, countContent,
};
