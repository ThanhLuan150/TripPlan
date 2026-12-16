import mongoose from "mongoose";

// TRIP-005: what the weather provider answered, kept for a short time so the same place is not asked again on
// every request (the free providers limit the calls). Two kinds: "forecast" (daily forecast of a map point) and
// "geo" (coordinates of a destination name). MongoDB deletes a document when `expiresAt` passes, and the code
// never reads one that has passed even if the cleaner has not run yet: an expired forecast is not current data.
export const WEATHER_CACHE_KINDS = ["forecast", "geo"];

const WeatherCacheSchema = mongoose.Schema({
    key: { type: String, required: true, unique: true },
    kind: { type: String, enum: WEATHER_CACHE_KINDS, required: true },
    data: mongoose.Schema.Types.Mixed,
    fetchedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

const WeatherCache = mongoose.model("WeatherCache", WeatherCacheSchema);

export default WeatherCache;
