import TravelMessage from "../models/TravelMessage.js";

// All the messages of a conversation, oldest first (the caller has already checked it is the person's own)
const findByConversation = (conversationId, limit = 400) =>
    TravelMessage.find({ conversationId: { $eq: conversationId } }).sort({ createdAt: 1 }).limit(limit).lean();

// The latest `limit` messages, oldest first: the history the AI is given
const findRecent = async (conversationId, limit) => {
    const latest = await TravelMessage.find({ conversationId: { $eq: conversationId } }).sort({ createdAt: -1 }).limit(limit).lean();
    return latest.reverse();
};

const createMany = async (docs) => (await TravelMessage.insertMany(docs)).map((doc) => (doc.toObject ? doc.toObject() : doc));

const removeByConversation = (conversationId) => TravelMessage.deleteMany({ conversationId: { $eq: conversationId } });

// admin panel: a count only, never a message
const countAll = () => TravelMessage.countDocuments({});

export default { findByConversation, findRecent, createMany, removeByConversation, countAll };
