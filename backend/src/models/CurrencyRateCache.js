import mongoose from "mongoose";

// TRIP-006: the last table of exchange rates the provider answered (one document per base currency, always "USD").
// `expiresAt` is when it stops being CURRENT (the code then asks the provider again); the document itself stays
// until `deleteAt` so that, if the provider is down, the last table can still be served flagged as `stale`.
// MongoDB removes the document when `deleteAt` passes.
const CurrencyRateCacheSchema = mongoose.Schema({
    base: { type: String, required: true, unique: true },
    rates: { type: mongoose.Schema.Types.Mixed, required: true },
    // when the provider computed the rates
    providerUpdatedAt: { type: Date, required: true },
    fetchedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    deleteAt: { type: Date, required: true, index: { expires: 0 } },
});

const CurrencyRateCache = mongoose.model("CurrencyRateCache", CurrencyRateCacheSchema);

export default CurrencyRateCache;
