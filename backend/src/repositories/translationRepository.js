import Translation from "../models/Translation.js";

const find = (lang, platform) => Translation.findOne({ lang, platform }).lean();

const save = (lang, platform, sourceHash, data) =>
    Translation.findOneAndUpdate(
        { lang, platform },
        { lang, platform, sourceHash, data, createdAt: new Date() },
        { upsert: true, new: true },
    ).lean();

const list = () => Translation.find({}, { lang: 1, platform: 1, sourceHash: 1, createdAt: 1 }).sort({ lang: 1, platform: 1 }).lean();

const remove = (lang, platform) => Translation.deleteOne({ lang, platform });

export default { find, save, list, remove };
