import CurrencyRateCache from "../models/CurrencyRateCache.js";

// the stored table of a base currency, current or not (the service decides with `expiresAt`); null when none
const find = (base) => CurrencyRateCache.findOne({ base: { $eq: base } }).lean();

const save = (base, data) =>
    CurrencyRateCache.findOneAndUpdate({ base: { $eq: base } }, { $set: { base, ...data } }, { upsert: true, new: true }).lean();

// admin: how many tables are stored, and removing them all
const count = () => CurrencyRateCache.countDocuments({});
const removeAll = () => CurrencyRateCache.deleteMany({});

export default { find, save, count, removeAll };
