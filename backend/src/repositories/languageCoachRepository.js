import LanguageScenario from "../models/LanguageScenario.js";
import LanguagePracticeSession from "../models/LanguagePracticeSession.js";
import LanguagePracticeMessage from "../models/LanguagePracticeMessage.js";

// AI-013: scenarios, and each person's sessions and messages. Every read and write of a person's data names the owner.

// adds the built-in scenarios that are missing; what an admin changed stays as it is
const insertMissingScenarios = (rows) =>
    LanguageScenario.bulkWrite(rows.map((row) => ({ updateOne: { filter: { key: row.key }, update: { $setOnInsert: row }, upsert: true } })));
const listScenarios = ({ activeOnly = false } = {}) => LanguageScenario.find(activeOnly ? { isActive: true } : {}).sort({ createdAt: 1, _id: 1 }).lean();
const findScenario = (id) => LanguageScenario.findOne({ _id: { $eq: id } }).lean();
const createScenario = async (data) => (await LanguageScenario.create(data)).toObject();
const updateScenario = (id, data) => LanguageScenario.findByIdAndUpdate(id, { $set: { ...data, updatedAt: new Date() } }, { new: true }).lean();
const removeScenario = (id) => LanguageScenario.deleteOne({ _id: { $eq: id } });

const createSession = async (data) => (await LanguagePracticeSession.create(data)).toObject();
const findSessionOwned = (id, userId) => LanguagePracticeSession.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();
const ownFilter = (userId, status) => ({ userId: { $eq: userId }, ...(status && { status: { $eq: status } }) });
const listSessions = (userId, { status, skip, limit }) =>
    LanguagePracticeSession.find(ownFilter(userId, status)).select("-vocabulary").sort({ startedAt: -1 }).skip(skip).limit(limit).lean();
const countSessions = (userId, status) => LanguagePracticeSession.countDocuments(ownFilter(userId, status));
const listCompleted = (userId, limit) => LanguagePracticeSession.find(ownFilter(userId, "completed")).sort({ completedAt: -1 }).limit(limit).lean();
const listWithVocabulary = (userId, limit) =>
    LanguagePracticeSession.find({ userId: { $eq: userId }, "vocabulary.0": { $exists: true } }).select("vocabulary targetLanguage startedAt").sort({ startedAt: -1 }).limit(limit).lean();

// takes the session for one AI call; null when it is not active or somebody else holds it
const lockSession = (id, userId, now, until) =>
    LanguagePracticeSession.findOneAndUpdate(
        { _id: { $eq: id }, userId: { $eq: userId }, status: "active", $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
        { $set: { lockedUntil: until } },
        { new: true },
    ).lean();
const unlockSession = (id) => LanguagePracticeSession.updateOne({ _id: { $eq: id } }, { $set: { lockedUntil: null } });
const saveTurn = (id, userId, { turnCount, vocabulary }) =>
    LanguagePracticeSession.findOneAndUpdate({ _id: { $eq: id }, userId: { $eq: userId } }, { $set: { turnCount, vocabulary, lockedUntil: null } }, { new: true }).lean();
const completeSession = (id, userId, completedAt) =>
    LanguagePracticeSession.findOneAndUpdate({ _id: { $eq: id }, userId: { $eq: userId }, status: "active" }, { $set: { status: "completed", completedAt } }, { new: true }).lean();
const removeSessionOwned = (id, userId) => LanguagePracticeSession.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });

const addMessages = async (rows) => (await LanguagePracticeMessage.insertMany(rows)).map((row) => row.toObject());
const listMessages = (sessionId) => LanguagePracticeMessage.find({ sessionId: { $eq: sessionId } }).sort({ createdAt: 1, _id: 1 }).lean();
const removeMessages = (sessionId) => LanguagePracticeMessage.deleteMany({ sessionId: { $eq: sessionId } });
// when the person answered, for the practice calendar
const listPracticeTimes = async (userId, since) =>
    (await LanguagePracticeMessage.find({ userId: { $eq: userId }, role: "user", createdAt: { $gte: since } }).select("createdAt").lean()).map((row) => row.createdAt);

// ---- what the admin panel reads: counts only ----------------------------------------------------

const countContent = async () => {
    const [sessions, completedSessions, answers] = await Promise.all([
        LanguagePracticeSession.countDocuments({}),
        LanguagePracticeSession.countDocuments({ status: "completed" }),
        LanguagePracticeMessage.countDocuments({ role: "user" }),
    ]);
    return { sessions, completedSessions, answers };
};
const countByScenario = () =>
    LanguagePracticeSession.aggregate([
        { $group: { _id: "$scenarioId", sessions: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
    ]);

export default {
    insertMissingScenarios, listScenarios, findScenario, createScenario, updateScenario, removeScenario,
    createSession, findSessionOwned, listSessions, countSessions, listCompleted, listWithVocabulary,
    lockSession, unlockSession, saveTurn, completeSession, removeSessionOwned,
    addMessages, listMessages, removeMessages, listPracticeTimes, countContent, countByScenario,
};
