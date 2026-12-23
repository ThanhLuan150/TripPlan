import TravelAssistantSettings, { TRAVEL_ASSISTANT_KEY } from "../models/TravelAssistantSettings.js";

const get = () => TravelAssistantSettings.findOne({ key: TRAVEL_ASSISTANT_KEY }).lean();

// Only the fields sent are changed; the document is created on the first save.
const save = (update) =>
    TravelAssistantSettings.findOneAndUpdate(
        { key: TRAVEL_ASSISTANT_KEY },
        { $set: { ...update, updatedAt: new Date() } },
        { new: true, upsert: true },
    ).lean();

export default { get, save };
