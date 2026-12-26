import { createHash } from "node:crypto";
import mongoose from "mongoose";
import repository from "../repositories/culturalRepository.js";
import adminRepository from "../repositories/culturalAdminRepository.js";
import tripDayRepository from "../repositories/tripDayRepository.js";
import challengeRepository from "../repositories/challengeRepository.js";
import tripAccessService from "./tripAccessService.js";
import admin from "./culturalAdminService.js";
import aiService from "./culturalAiService.js";
import {
    COUNTRY_CODES, CULTURE_CATEGORIES, CULTURE_SCENARIOS, DEFAULT_COUNTRY, MAX_DESTINATION, MAX_LIST, MAX_LIST_ITEM, MAX_QUESTION,
} from "./culturalConstants.js";
import { cleanText, presentAnswerContent, presentGuideContent } from "./culturalRules.js";
import HttpError from "../utils/HttpError.js";
import { currentLanguage, languageName } from "../utils/requestLanguage.js";
import { AI_LANGUAGES, BUNDLED_LANGUAGES } from "../utils/worldLanguages.js";

// AI-012 AI Cultural Intelligence. Guides and questions belong to ONE person: another id answers 404.

const DAY_MS = 24 * 60 * 60 * 1000;
export const PAGE_SIZE = 20;
const MAX_GUIDES = 50;
const MAX_SOURCES = 20;
const LANGUAGES = [...BUNDLED_LANGUAGES, ...AI_LANGUAGES];

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);

const countryName = (code) => {
    try {
        return new Intl.DisplayNames([currentLanguage()], { type: "region" }).of(code) ?? code;
    } catch {
        return code;
    }
};
const nativeName = (code) => {
    try {
        return new Intl.DisplayNames([code], { type: "language" }).of(code) ?? languageName(code);
    } catch {
        return languageName(code);
    }
};

const options = async () => ({
    categories: CULTURE_CATEGORIES,
    scenarios: CULTURE_SCENARIOS,
    countries: COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name)),
    languages: LANGUAGES.map((code) => ({ code, name: nativeName(code) })),
});

// ---- reading the request -------------------------------------------------------------------------

const readDestination = (value) => {
    const name = cleanText(value, MAX_DESTINATION + 1);
    if (name.length < 2 || name.length > MAX_DESTINATION) throw bad(`destination must have 2 to ${MAX_DESTINATION} characters`, "INVALID_DESTINATION");
    return name;
};
const readCountry = (value) => {
    if (value === undefined || value === "") return DEFAULT_COUNTRY;
    const code = typeof value === "string" ? value.toUpperCase() : "";
    if (!COUNTRY_CODES.includes(code)) throw bad("Unknown country", "INVALID_COUNTRY");
    return code;
};
const readLanguage = (value) => {
    if (value === undefined || value === "") return currentLanguage();
    if (!LANGUAGES.includes(value)) throw bad("Unsupported language", "INVALID_LANGUAGE");
    return value;
};
const readList = (value, field) => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > MAX_LIST || value.some((item) => typeof item !== "string" || item.trim().length > MAX_LIST_ITEM)) {
        throw bad(`${field} must be a list of at most ${MAX_LIST} texts of ${MAX_LIST_ITEM} characters`, "INVALID_LIST");
    }
    return [...new Set(value.map((item) => cleanText(item, MAX_LIST_ITEM)).filter(Boolean))];
};
const readDate = (value) => {
    if (value === undefined || value === null || value === "") return "";
    const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw bad("Dates must look like 2026-12-31", "INVALID_DATES");
    return value;
};
const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");

const openTrip = async (user, value) => {
    if (value === undefined || value === null || value === "") return null;
    const access = await tripAccessService.resolve(value, user._id);
    if (!access) throw notFound("trip");
    return access.trip;
};

const placesOfTrip = async (tripId) => {
    const days = await tripDayRepository.findByTripId(tripId);
    const places = [];
    for (const tripDay of days) places.push(...(await challengeRepository.findByTripDayId(tripDay._id)));
    return [...new Set(places.map((place) => cleanText(place.nameLocation, MAX_LIST_ITEM)).filter(Boolean))].slice(0, MAX_LIST);
};

// what a trip offers to personalise a guide with
const tripContext = async (user, id) => {
    const trip = await openTrip(user, id);
    if (!trip) throw notFound("trip");
    return {
        tripPlanId: String(trip._id),
        destination: trip.location ?? "",
        startDate: day(trip.startDate),
        endDate: day(trip.endDate),
        pointsOfInterest: await placesOfTrip(trip._id),
    };
};

const readPlace = (body, trip) => {
    const destinationName = readDestination(body.destination ?? trip?.location);
    const countryCode = readCountry(body.countryCode);
    return { destinationName, countryCode, destinationId: `${countryCode}:${destinationName.toLowerCase()}` };
};

// ---- settings and sources ------------------------------------------------------------------------

const prepare = async () => {
    const settings = await admin.getSettings();
    if (!settings.enabled) throw new HttpError(503, "The cultural guide is switched off right now", { code: "CULTURAL_DISABLED" });
    return { ...settings, ai: { timeoutMs: settings.timeoutSeconds * 1000, preferredModel: settings.preferredModel || null } };
};

// official regulations first, then what is about this country
const retrieve = async (countryCode) =>
    (await adminRepository.findActiveSources(countryCode))
        .sort((a, b) => Number(b.kind === "official") - Number(a.kind === "official") || Number(Boolean(b.countryCode)) - Number(Boolean(a.countryCode)))
        .slice(0, MAX_SOURCES);

// one AI call: counted against the quota, its outcome recorded without any content
const track = async (user, kind, settings, call) => {
    await admin.admit(user._id, kind, settings);
    const startedAt = Date.now();
    try {
        const result = await call();
        await admin.record({ userId: user._id, kind, status: "ok", latencyMs: Date.now() - startedAt });
        return result;
    } catch (err) {
        const code = err.body?.code ?? "AI_ERROR";
        await admin.record({ userId: user._id, kind, status: code === "AI_INVALID_RESPONSE" ? "blocked" : "failed", code, latencyMs: Date.now() - startedAt });
        throw err;
    }
};

// ---- guides --------------------------------------------------------------------------------------

const guideHead = (row, now) => ({
    id: String(row._id),
    destinationId: row.destinationId,
    destinationName: row.destinationName,
    countryCode: row.countryCode,
    language: row.language,
    tripPlanId: row.tripPlanId ? String(row.tripPlanId) : null,
    startDate: row.startDate,
    endDate: row.endDate,
    saved: row.saved,
    generatedAt: row.generatedAt,
    expiresAt: row.expiresAt,
    stale: new Date(row.expiresAt) <= now,
});

const presentGuide = (row, sources, settings, { cached = false, now = new Date() } = {}) => ({
    ...guideHead(row, now),
    activities: row.activities,
    pointsOfInterest: row.pointsOfInterest,
    ...presentGuideContent(row.content, sources, settings),
    cached,
});

const generate = async (user, body = {}) => {
    const settings = await prepare();
    const trip = await openTrip(user, body.tripPlanId);
    const startDate = readDate(body.startDate) || day(trip?.startDate);
    const endDate = readDate(body.endDate) || day(trip?.endDate) || startDate;
    if (startDate && endDate < startDate) throw bad("The end date is before the start date", "INVALID_DATES");
    const request = {
        ...readPlace(body, trip),
        language: readLanguage(body.language),
        startDate,
        endDate,
        activities: readList(body.activities, "activities") ?? [],
        // an empty list means "none"; a list left out takes the places of the trip
        pointsOfInterest: readList(body.pointsOfInterest, "pointsOfInterest") ?? (trip ? await placesOfTrip(trip._id) : []),
    };
    const sources = await retrieve(request.countryCode);
    const cacheKey = createHash("sha256")
        .update(JSON.stringify([request, sources.map((s) => [String(s._id), s.updatedAt]), settings.showUnsourced, settings.blockedTerms]))
        .digest("hex");
    const now = new Date();
    const cached = await repository.findFreshGuide(user._id, cacheKey, now);
    if (cached) return presentGuide(cached, sources, settings, { cached: true, now });

    const { content, flags } = await track(user, "guide", settings, () => aiService.generateGuide(request, sources, settings));
    const row = await repository.createGuide({
        userId: user._id,
        ...request,
        tripPlanId: trip?._id ?? null,
        content,
        sourceReferences: presentGuideContent(content, sources, settings).sourceReferences,
        cacheKey,
        flags,
        generatedAt: now,
        expiresAt: new Date(now.getTime() + settings.cacheDays * DAY_MS),
    });
    return presentGuide(row, sources, settings, { now });
};

const listGuides = async (user, query = {}) => {
    const rows = await repository.listGuides(user._id, { saved: query.saved === "true", limit: MAX_GUIDES });
    const now = new Date();
    return { guides: rows.map((row) => guideHead(row, now)) };
};

const ownGuide = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findGuideOwned(id, user._id) : null;
    if (!row) throw notFound("guide");
    return row;
};

const presentStored = async (row) => {
    const [sources, settings] = await Promise.all([adminRepository.listSources(), admin.getSettings()]);
    return presentGuide(row, sources, settings, { cached: true });
};

const getGuide = async (user, id) => presentStored(await ownGuide(user, id));

const saveGuide = async (user, id, body) => {
    if (typeof body?.saved !== "boolean") throw bad("saved must be true or false", "INVALID_BODY");
    await ownGuide(user, id);
    return presentStored(await repository.setSaved(id, user._id, body.saved));
};

const removeGuide = async (user, id) => {
    await ownGuide(user, id);
    await repository.removeGuideOwned(id, user._id);
    return { message: "Guide deleted" };
};

// ---- questions -----------------------------------------------------------------------------------

const presentQuery = (row, sources, settings) => {
    const { content, sourceReferences } = presentAnswerContent(row.answer, sources, settings);
    return {
        id: String(row._id),
        question: row.question,
        ...content,
        sourceReferences,
        destinationId: row.destinationId,
        destinationName: row.destinationName,
        countryCode: row.countryCode,
        language: row.language,
        tripPlanId: row.tripPlanId ? String(row.tripPlanId) : null,
        createdAt: row.createdAt,
    };
};

const ask = async (user, body = {}) => {
    const settings = await prepare();
    const question = cleanText(body.question, MAX_QUESTION + 1);
    if (question.length < 3 || question.length > MAX_QUESTION) throw bad(`question must have 3 to ${MAX_QUESTION} characters`, "INVALID_QUESTION");
    const trip = await openTrip(user, body.tripPlanId);
    const request = { ...readPlace(body, trip), language: readLanguage(body.language) };
    const sources = await retrieve(request.countryCode);
    const { content, flags } = await track(user, "question", settings, () => aiService.answerQuestion({ ...request, question }, sources, settings));
    const row = await repository.createQuery({
        userId: user._id,
        ...request,
        tripPlanId: trip?._id ?? null,
        question,
        answer: content,
        sourceReferences: presentAnswerContent(content, sources, settings).sourceReferences,
        flags,
        createdAt: new Date(),
    });
    return presentQuery(row, sources, settings);
};

const history = async (user, query = {}) => {
    const page = Math.max(1, Math.min(1000, Number.parseInt(query.page, 10) || 1));
    const [rows, total, sources, settings] = await Promise.all([
        repository.listQueries(user._id, { skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
        repository.countQueries(user._id),
        adminRepository.listSources(),
        admin.getSettings(),
    ]);
    return { queries: rows.map((row) => presentQuery(row, sources, settings)), page, total, hasMore: page * PAGE_SIZE < total };
};

const removeQuery = async (user, id) => {
    const result = mongoose.isValidObjectId(id) ? await repository.removeQueryOwned(id, user._id) : null;
    if (!result?.deletedCount) throw notFound("question");
    return { message: "Question deleted" };
};

export default { options, tripContext, generate, listGuides, getGuide, saveGuide, removeGuide, ask, history, removeQuery };
