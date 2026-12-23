import TravelConversation from "../models/TravelConversation.js";

// Every query is scoped to the person: somebody else's conversation never matches.
const findOwned = (id, userId) => TravelConversation.findOne({ _id: { $eq: id }, userId: { $eq: userId } }).lean();

const create = async (data) => (await TravelConversation.create(data)).toObject();

// most recently used first; `tripPlanId` narrows it to one trip
const listByUser = (userId, { tripPlanId = null, limit = 100 } = {}) =>
    TravelConversation.find({ userId: { $eq: userId }, ...(tripPlanId && { tripPlanId: { $eq: tripPlanId } }) })
        .sort({ updatedAt: -1 })
        .limit(limit)
        .lean();

const countByUser = (userId) => TravelConversation.countDocuments({ userId: { $eq: userId } });

const rename = (id, title) =>
    TravelConversation.findByIdAndUpdate(id, { $set: { title, autoTitle: false, updatedAt: new Date() } }, { new: true }).lean();

// A message pair was added: bump the counter and the last-used time; name the conversation after the first
// question when the user has not named it (`title`), and remember the day that was asked about.
const recordExchange = (id, { title, selectedDate, messages = 2 }) =>
    TravelConversation.findByIdAndUpdate(
        id,
        {
            $inc: { messageCount: messages },
            $set: { updatedAt: new Date(), ...(title !== undefined && { title }), ...(selectedDate !== undefined && { selectedDate }) },
        },
        { new: true },
    ).lean();

const remove = (id) => TravelConversation.findByIdAndDelete(id);

// admin panel: counts only, never a title or a message
const countAll = () => TravelConversation.countDocuments({});
const countBetween = (from, to) => TravelConversation.countDocuments({ createdAt: { $gte: from, $lt: to } });

export default { findOwned, create, listByUser, countByUser, rename, recordExchange, remove, countAll, countBetween };
