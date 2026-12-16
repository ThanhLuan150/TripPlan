import mongoose from "mongoose";
import env from "../config/env.js";
import weatherCacheRepository from "../repositories/weatherCacheRepository.js";
import tripDayRepository from "../repositories/tripDayRepository.js";
import challengeRepository from "../repositories/challengeRepository.js";
import weatherProvider, { PROVIDER } from "./weatherProvider.js";
import HttpError from "../utils/HttpError.js";
import { getLocationFromNameLocation } from "../utils/geocode.js";
import { isDomesticLocation } from "../utils/provinces.js";
import { localNow, ymdOf, isValidTimezone } from "../utils/timezone.js";
import { assessDay, conditionOf, isFavourable, isWet } from "../utils/weatherCodes.js";

// Weather of a trip (TRIP-005): the forecast of the destination for each day of the trip, and of each place of a day.
//
//  - Only what the provider really has is shown: its forecast window (today .. today + N days, N <= 16) is returned
//    as `range`, a day before it is "past" and a day after it is "beyond_range" (with the date its forecast should
//    appear). Nothing is estimated for those days.
//  - Provider answers are cached for WEATHER_CACHE_MINUTES (MongoDB) per map point rounded to 2 decimals (~1 km), so
//    places close to each other, and every person looking at the same trip, share one provider call. Concurrent
//    requests for the same point share one call too. An expired entry is never used again as current data.
//  - A provider failure is an error code (WEATHER_*), never made-up data.
//  - Dates are calendar dates in the time zone of the point; a trip date is a calendar date (UTC part of the stored value).

const DAY_MS = 24 * 60 * 60 * 1000;
const GEO_TTL_MS = 30 * DAY_MS;
const MAX_PLACES = 10;

const inflight = new Map();

const addDays = (ymd, days) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const validCoordinates = (latitude, longitude) => {
    const lat = Number(latitude);
    const lon = Number(longitude);
    return latitude !== null && latitude !== undefined && latitude !== "" && longitude !== null && longitude !== undefined && longitude !== "" && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { latitude: lat, longitude: lon } : null;
};
const pointKey = ({ latitude, longitude }) => `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
const roundPoint = ({ latitude, longitude }) => ({ latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)) });

// ---- the forecast of one point (cached) --------------------------------------------

// { timezone, today, range: { from, to }, days: [daily forecast], fetchedAt, expiresAt }
const loadForecast = async (point) => {
    const key = `forecast:${pointKey(point)}`;
    const cached = await weatherCacheRepository.findFresh(key);
    if (cached) {
        return { ...cached.data, fetchedAt: cached.fetchedAt, expiresAt: cached.expiresAt };
    }
    if (!inflight.has(key)) {
        inflight.set(
            key,
            (async () => {
                const fetched = await weatherProvider.fetchForecast(roundPoint(point));
                const fetchedAt = new Date();
                const expiresAt = new Date(fetchedAt.getTime() + env.weather.cacheMinutes * 60 * 1000);
                const data = { timezone: fetched.timezone, days: fetched.days };
                await weatherCacheRepository.save(key, "forecast", data, expiresAt, fetchedAt);
                return { ...data, fetchedAt, expiresAt };
            })().finally(() => inflight.delete(key)),
        );
    }
    return inflight.get(key);
};

// the forecast of a point with what the clients need: today at the point, and the real forecast window
const forecastOf = async (point, now = new Date()) => {
    const forecast = await loadForecast(point);
    const timezone = isValidTimezone(forecast.timezone) ? forecast.timezone : "UTC";
    const dates = forecast.days.map((day) => day.date).sort();
    return {
        ...forecast,
        timezone,
        today: localNow(now, timezone).ymd,
        range: { from: dates[0], to: dates[dates.length - 1] },
        byDate: new Map(forecast.days.map((day) => [day.date, day])),
    };
};

const forecastView = (day) => ({
    date: day.date,
    condition: conditionOf(day.weatherCode),
    weatherCode: day.weatherCode,
    tempMin: day.tempMin,
    tempMax: day.tempMax,
    precipProbability: day.precipProbability,
    precipSum: day.precipSum,
    windMax: day.windMax,
});

// What can be said about ONE date at a point: a forecast, or why there is none.
const dayStatus = (ymd, forecast) => {
    if (!ymd) {
        return { status: "no_date", forecast: null, warning: null, availableFrom: null };
    }
    const found = forecast.byDate.get(ymd);
    if (found) {
        const view = forecastView(found);
        return { status: "forecast", forecast: view, warning: assessDay(found), availableFrom: null };
    }
    if (ymd < forecast.range.from) {
        return { status: "past", forecast: null, warning: null, availableFrom: null };
    }
    // the day the provider's window reaches it (its window is the same length every day)
    const windowDays = Math.round((Date.parse(`${forecast.range.to}T00:00:00Z`) - Date.parse(`${forecast.range.from}T00:00:00Z`)) / DAY_MS);
    return { status: "beyond_range", forecast: null, warning: null, availableFrom: addDays(ymd, -windowDays) };
};

// ---- where is the trip ----------------------------------------------------------------

const placeCoordinates = (challenge) => validCoordinates(challenge.latitude, challenge.longitude);

// Coordinates of the destination name (looked up once, kept 30 days), else the middle of the trip's own places.
const resolveLocation = async (trip, placesOfTrip) => {
    const name = typeof trip.location === "string" ? trip.location.trim() : "";
    if (name) {
        const key = `geo:${name.toLowerCase()}`.slice(0, 200);
        const cached = await weatherCacheRepository.findFresh(key);
        if (cached?.data) {
            return { name, ...cached.data };
        }
        const found = await getLocationFromNameLocation(name, "", isDomesticLocation(name)).catch(() => undefined);
        const point = found ? validCoordinates(found.latitude, found.longitude) : null;
        if (point) {
            await weatherCacheRepository.save(key, "geo", point, new Date(Date.now() + GEO_TTL_MS));
            return { name, ...point };
        }
    }
    const points = placesOfTrip.map(placeCoordinates).filter(Boolean);
    if (points.length > 0) {
        const mean = (key) => points.reduce((total, p) => total + p[key], 0) / points.length;
        return { name, latitude: mean("latitude"), longitude: mean("longitude") };
    }
    return null;
};

// The date of a day of the trip: its own date, else counted from the first day of the trip
const dateOfDay = (trip, day) => {
    const own = day.date ? ymdOf(day.date) : null;
    if (own && own !== "NaN-NaN-NaN") {
        return own;
    }
    if (trip.startDate && Number.isInteger(day.day) && !Number.isNaN(new Date(trip.startDate).getTime())) {
        return addDays(ymdOf(trip.startDate), day.day - 1);
    }
    return null;
};

const loadDays = async (trip) => {
    const days = await tripDayRepository.findByTripId(trip._id);
    return Promise.all(days.map(async (day) => ({ day, challenges: await challengeRepository.findByTripDayId(day._id) })));
};

const unavailable = (reason, itinerary, trip) => ({
    available: false,
    reason,
    provider: PROVIDER,
    location: null,
    range: null,
    today: null,
    fetchedAt: null,
    expiresAt: null,
    maxDays: env.weather.forecastDays,
    days: itinerary.map(({ day }) => ({ dayId: String(day._id), day: day.day, title: day.title ?? "", date: dateOfDay(trip, day), status: "unavailable", forecast: null, warning: null, availableFrom: null })),
    warningDays: 0,
});

// ---- views of a trip ----------------------------------------------------------------------

// The weather of the destination for every day of the trip.
const getTripWeather = async (trip, now = new Date()) => {
    const itinerary = await loadDays(trip);
    const location = await resolveLocation(trip, itinerary.flatMap((entry) => entry.challenges));
    if (!location) {
        return unavailable("NO_LOCATION", itinerary, trip);
    }
    const forecast = await forecastOf(location, now);
    const days = itinerary.map(({ day }) => {
        const date = dateOfDay(trip, day);
        return { dayId: String(day._id), day: day.day, title: day.title ?? "", date, ...dayStatus(date, forecast) };
    });
    return {
        available: true,
        reason: null,
        provider: PROVIDER,
        location: { name: location.name, latitude: roundPoint(location).latitude, longitude: roundPoint(location).longitude, timezone: forecast.timezone },
        range: forecast.range,
        today: forecast.today,
        maxDays: env.weather.forecastDays,
        fetchedAt: forecast.fetchedAt,
        expiresAt: forecast.expiresAt,
        days,
        warningDays: days.filter((day) => day.warning).length,
    };
};

const requireDay = (itinerary, dayId) => {
    const found = mongoose.isValidObjectId(dayId) ? itinerary.find(({ day }) => String(day._id) === String(dayId)) : null;
    if (!found) {
        throw new HttpError(404, "This day is not part of the trip", { code: "DAY_NOT_FOUND" });
    }
    return found;
};

// One day of the trip: the weather of the destination and of each place of that day (a place is forecast at its
// own coordinates; one without coordinates says so instead of borrowing the destination's weather).
const getDayWeather = async (trip, dayId, now = new Date()) => {
    const itinerary = await loadDays(trip);
    const { day, challenges } = requireDay(itinerary, dayId);
    const overview = await getTripWeather(trip, now);
    const dayView = overview.days.find((entry) => entry.dayId === String(day._id));
    const date = dayView.date;
    const places = [];
    for (const challenge of challenges.slice(0, MAX_PLACES)) {
        const point = placeCoordinates(challenge);
        const base = { challengeId: String(challenge._id), name: challenge.nameLocation ?? "", latitude: point?.latitude ?? null, longitude: point?.longitude ?? null };
        if (!point || !overview.available) {
            places.push({ ...base, status: "no_location", forecast: null, warning: null, availableFrom: null });
            continue;
        }
        places.push({ ...base, ...dayStatus(date, await forecastOf(point, now)) });
    }
    return { available: overview.available, reason: overview.reason, provider: PROVIDER, location: overview.location, range: overview.range, today: overview.today, maxDays: overview.maxDays, fetchedAt: overview.fetchedAt, expiresAt: overview.expiresAt, day: dayView, places };
};

// ---- the AI ----------------------------------------------------------------------------------

// What the AI should know: the forecast of the trip days that have one, and how to use it. Never throws: when the
// weather cannot be had the AI simply works without it, as before. `focusDayId` marks the day being rewritten.
const describeForPrompt = (overview, focusDayId = null) => {
    const lines = overview.days
        .filter((entry) => entry.status === "forecast")
        .map((entry) => {
            const f = entry.forecast;
            const parts = [f.condition.replace(/_/g, " "), `${f.tempMin ?? "?"}-${f.tempMax ?? "?"}°C`];
            if (f.precipProbability !== null) parts.push(`chance of rain ${f.precipProbability}%`);
            if (f.precipSum !== null) parts.push(`rain ${f.precipSum} mm`);
            const verdict = entry.warning ? `UNFAVOURABLE (${entry.warning.reasons.join(", ")})` : isFavourable(f, entry.warning) ? "favourable" : "fair";
            return `- day ${entry.day} (${entry.date})${entry.dayId === focusDayId ? " <- the day to change" : ""}: ${parts.join(", ")}; ${verdict}`;
        });
    if (lines.length === 0) {
        return "";
    }
    return `Weather forecast of the destination (real data from ${PROVIDER.name}, only for the days listed; every other day has NO forecast, do not assume its weather):
        ${lines.join("\n        ")}
        Weather rules: on a rainy / stormy / snowy day prefer INDOOR activities (museums, cafés, markets, shows, spas...) and keep outdoor ones short or move them to a better day; on a favourable day outdoor activities (nature, viewpoints, beaches, walks) are welcome; on a day with extreme heat, cold or wind avoid long exposure. When you change a plan because of the weather, say why (in "reason" when the answer format has it, else in the activity summary). Your answer is only a proposal: the user decides.`;
};

const promptContext = async (trip, focusDayId = null) => {
    try {
        const overview = await getTripWeather(trip);
        return overview.available ? describeForPrompt(overview, focusDayId) : "";
    } catch (err) {
        console.warn(`[weather] the AI works without the forecast: ${err.message}`);
        return "";
    }
};

// What the AI should do with ONE day, from its forecast: "indoor" (wet or extreme weather), "outdoor" (a good day)
// or null (nothing to adjust, or no forecast). Throws 409 WEATHER_NOT_AVAILABLE when the day has no forecast.
const adjustmentFor = async (trip, dayId, now = new Date()) => {
    const overview = await getTripWeather(trip, now);
    const entry = overview.days.find((d) => d.dayId === String(dayId));
    if (!overview.available || !entry || entry.status !== "forecast") {
        throw new HttpError(409, "There is no weather forecast for this day yet", { code: "WEATHER_NOT_AVAILABLE", status: entry?.status ?? "unavailable", availableFrom: entry?.availableFrom ?? null });
    }
    const mode = entry.warning ? "indoor" : isFavourable(entry.forecast, entry.warning) ? "outdoor" : "balanced";
    return { mode, wet: isWet(entry.warning), day: entry, range: overview.range, provider: PROVIDER };
};

// ---- admin ------------------------------------------------------------------------------------

const adminOverview = async () => {
    const rows = await weatherCacheRepository.countByKind();
    const count = (kind) => rows.find((row) => row._id === kind)?.count ?? 0;
    return {
        provider: PROVIDER,
        baseUrl: env.weather.baseUrl,
        keyConfigured: Boolean(env.weather.apiKey),
        forecastDays: env.weather.forecastDays,
        cacheMinutes: env.weather.cacheMinutes,
        cooldownMinutes: env.weather.cooldownMinutes,
        blockedUntil: weatherProvider.providerState().blockedUntil,
        cached: { forecasts: count("forecast"), locations: count("geo") },
    };
};

const adminClearCache = async () => {
    const result = await weatherCacheRepository.removeAll();
    weatherProvider.resetProviderState();
    return { message: "Weather cache cleared", removed: result?.deletedCount ?? 0 };
};

export default { getTripWeather, getDayWeather, promptContext, adjustmentFor, adminOverview, adminClearCache };
