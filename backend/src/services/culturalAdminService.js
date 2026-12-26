import mongoose from "mongoose";
import env from "../config/env.js";
import repository from "../repositories/culturalAdminRepository.js";
import content from "../repositories/culturalRepository.js";
import activityLogService from "./activityLogService.js";
import { configuredModels } from "./travelAssistantSettingsService.js";
import { COUNTRY_CODES, CULTURE_CATEGORIES, GUIDE_STATUSES, SOURCE_KINDS, SOURCE_STATUSES } from "./culturalConstants.js";
import { presentAnswerContent, presentGuideContent } from "./culturalRules.js";
import { CULTURAL_BOUNDS, CULTURAL_DEFAULTS, MAX_BLOCKED_TERMS, MAX_TERM_LENGTH } from "../models/CulturalSettings.js";
import { CULTURAL_USAGE_RETENTION_DAYS } from "../models/CulturalUsage.js";
import { MAX_INFORMATION } from "../models/CulturalSource.js";
import HttpError from "../utils/HttpError.js";

// AI-012: settings, quota and usage of the cultural assistant, and everything the admin panel manages.
// Nothing here says who asked or generated anything.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NUMBERS = ["hourlyLimit", "dailyLimit", "timeoutSeconds", "cacheDays"];
const SWITCHES = ["enabled", "showUnsourced"];
const FIELDS = [...SWITCHES, ...NUMBERS, "preferredModel", "blockedTerms"];
const CONTENT_LIMIT = 50;
export const PERIODS = [7, 14, 30];

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const line = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const actorName = (actor) => actor?.username ?? actor?.fullname ?? "";
const log = (actor, target, level = "info") => activityLogService.record({ actor, action: "updateCultural", target, level });

// ---- settings, quota, usage ----------------------------------------------------------------------

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? CULTURAL_DEFAULTS[field]])),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

const getSettings = async () => present(await repository.getSettings());

const readTerms = (value) => {
    if (!Array.isArray(value) || value.some((term) => typeof term !== "string" || term.trim().length > MAX_TERM_LENGTH)) {
        throw bad(`blockedTerms must be a list of texts of at most ${MAX_TERM_LENGTH} characters`, "INVALID_SETTINGS");
    }
    // a one letter term would remove nearly everything
    const terms = [...new Set(value.map((term) => line(term, MAX_TERM_LENGTH).toLowerCase()).filter((term) => term.length > 1))];
    if (terms.length > MAX_BLOCKED_TERMS) throw bad(`At most ${MAX_BLOCKED_TERMS} blocked terms`, "INVALID_SETTINGS");
    return terms;
};

const validate = (body, current) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw bad("Send a JSON object", "INVALID_BODY");
    const changes = {};
    for (const field of SWITCHES) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "boolean") throw bad(`${field} must be true or false`, "INVALID_SETTINGS");
        changes[field] = body[field];
    }
    for (const field of NUMBERS) {
        if (body[field] === undefined) continue;
        const [min, max] = CULTURAL_BOUNDS[field];
        if (!Number.isInteger(body[field]) || body[field] < min || body[field] > max) {
            throw bad(`${field} must be a whole number from ${min} to ${max}`, "INVALID_SETTINGS");
        }
        changes[field] = body[field];
    }
    if (body.preferredModel !== undefined) {
        const model = typeof body.preferredModel === "string" ? body.preferredModel.trim() : null;
        if (model === null || (model !== "" && !configuredModels().includes(model))) {
            throw bad("preferredModel must be empty or one of the configured models", "INVALID_MODEL");
        }
        changes.preferredModel = model;
    }
    if (body.blockedTerms !== undefined) changes.blockedTerms = readTerms(body.blockedTerms);
    if (Object.keys(changes).length === 0) throw bad("Send at least one setting to change", "NO_SETTINGS");
    const next = { ...current, ...changes };
    if (next.dailyLimit < next.hourlyLimit) throw bad("dailyLimit cannot be lower than hourlyLimit", "INVALID_LIMITS");
    return changes;
};

const updateSettings = async (actor, body) => {
    const current = await getSettings();
    const changes = validate(body, current);
    const changed = Object.entries(changes).filter(([field, value]) => String(current[field]) !== String(value));
    if (changed.length === 0) return { message: "Settings unchanged", settings: current };
    const saved = await repository.saveSettings({ ...Object.fromEntries(changed), updatedBy: actorName(actor) });
    await log(actor, changed.map(([field, value]) => `${field}=${value}`).join(", "), changes.enabled === false ? "warning" : "info");
    return { message: "Settings saved", settings: present(saved) };
};

// Writes one usage row. Never throws: counting must not take the answer away from the person who asked.
const record = async ({ userId, kind, status, code, latencyMs }) => {
    try {
        await repository.recordUsage({ userId, kind, status, ...(code && { code }), ...(latencyMs !== undefined && { latencyMs }) });
    } catch (err) {
        console.error(`[cultural] usage not recorded: ${err.message}`);
    }
};

// The person's quota. Over the limit -> 429 with when to try again.
const admit = async (userId, kind, settings, now = new Date()) => {
    let blocked = null;
    for (const [scope, ms, field] of [["day", DAY_MS, "dailyLimit"], ["hour", HOUR_MS, "hourlyLimit"]]) {
        const max = settings[field];
        const times = await repository.latestCountedSince(userId, new Date(now.getTime() - ms), max);
        if (times.length >= max) {
            const retryAfterSeconds = Math.max(1, Math.ceil((new Date(times[max - 1]).getTime() + ms - now.getTime()) / 1000));
            if (!blocked || retryAfterSeconds > blocked.retryAfterSeconds) blocked = { scope, limit: max, retryAfterSeconds };
        }
    }
    if (blocked) {
        await record({ userId, kind, status: "rate_limited", code: blocked.scope });
        throw new HttpError(429, "You have used up your cultural guide quota for now", { code: "CULTURAL_RATE_LIMITED", ...blocked });
    }
};

const startOfUtcDay = (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
const dayKey = (time) => new Date(time).toISOString().slice(0, 10);

const readPeriod = (value) => {
    if (value === undefined || value === "") return 14;
    const days = Number(value);
    if (!PERIODS.includes(days)) throw bad(`days must be one of ${PERIODS.join(", ")}`, "INVALID_PERIOD");
    return days;
};

const overview = async ({ days: requested } = {}, now = new Date()) => {
    const days = readPeriod(requested);
    const firstDay = startOfUtcDay(now) - (days - 1) * DAY_MS;
    const from = new Date(firstDay);
    const to = new Date(startOfUtcDay(now) + DAY_MS);
    const [settings, usage, byDay, failures, users, totals] = await Promise.all([
        getSettings(),
        repository.countUsage(from, to),
        repository.countByDay(from, to),
        repository.countFailures(from, to),
        repository.distinctUsers(from, to),
        content.countContent(),
    ]);
    const sum = (test) => usage.filter(({ _id }) => test(_id)).reduce((total, row) => total + row.count, 0);
    const ok = sum((id) => id.status === "ok");
    const failed = sum((id) => id.status === "failed" || id.status === "blocked");
    const rateLimited = sum((id) => id.status === "rate_limited");
    const okRows = usage.filter((row) => row._id.status === "ok");
    const timed = okRows.reduce((total, row) => total + row.timed, 0);
    const perDay = new Map();
    for (const { _id, count } of byDay) {
        const entry = perDay.get(_id.day) ?? { ok: 0, failed: 0, rateLimited: 0 };
        if (_id.status === "ok") entry.ok += count;
        else if (_id.status === "rate_limited") entry.rateLimited += count;
        else entry.failed += count;
        perDay.set(_id.day, entry);
    }
    const models = configuredModels();
    return {
        settings,
        bounds: CULTURAL_BOUNDS,
        defaults: CULTURAL_DEFAULTS,
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: CULTURAL_USAGE_RETENTION_DAYS },
        stats: {
            activeUsers: users.length,
            ...totals,
            requests: { total: ok + failed + rateLimited, ok, failed, rateLimited, guides: sum((id) => id.kind === "guide"), questions: sum((id) => id.kind === "question") },
            failureRate: ok + failed ? Math.round((failed / (ok + failed)) * 1000) / 1000 : null,
            avgLatencyMs: timed ? Math.round(okRows.reduce((total, row) => total + row.latency, 0) / timed) : null,
        },
        daily: Array.from({ length: days }, (_, i) => {
            const time = firstDay + i * DAY_MS;
            const entry = perDay.get(dayKey(time)) ?? { ok: 0, failed: 0, rateLimited: 0 };
            return { date: new Date(time).toISOString(), total: entry.ok + entry.failed + entry.rateLimited, ...entry };
        }),
        failures: failures.map((row) => ({ code: row._id, count: row.count })),
    };
};

// ---- approved sources ----------------------------------------------------------------------------

const presentSource = (source) => ({
    id: String(source._id),
    name: source.name,
    publisher: source.publisher ?? "",
    url: source.url ?? "",
    kind: source.kind,
    countryCode: source.countryCode ?? "",
    categories: source.categories ?? [],
    information: source.information,
    status: source.status,
    createdAt: source.createdAt,
});

const readSource = (body, current = {}) => {
    const next = { ...current, ...body };
    const name = line(next.name, 120);
    if (!name) throw bad("The source needs a name", "INVALID_SOURCE");
    const url = line(next.url, 500);
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw bad("url must start with http:// or https://", "INVALID_SOURCE");
    const kind = next.kind ?? "reputable";
    if (!SOURCE_KINDS.includes(kind)) throw bad(`kind must be one of ${SOURCE_KINDS.join(", ")}`, "INVALID_SOURCE");
    // an official regulation has to be checkable
    if (kind === "official" && !url) throw bad("An official source needs a url", "INVALID_SOURCE");
    const countryCode = line(next.countryCode, 2).toUpperCase();
    if (countryCode && !COUNTRY_CODES.includes(countryCode)) throw bad("Unknown country", "INVALID_SOURCE");
    const categories = next.categories ?? [];
    if (!Array.isArray(categories) || categories.some((key) => !CULTURE_CATEGORIES.includes(key))) {
        throw bad(`categories must be a list of: ${CULTURE_CATEGORIES.join(", ")}`, "INVALID_SOURCE");
    }
    const information = line(next.information, MAX_INFORMATION);
    if (!information) throw bad("Write the approved information of this source", "INVALID_SOURCE");
    const status = next.status ?? "active";
    if (!SOURCE_STATUSES.includes(status)) throw bad(`status must be one of ${SOURCE_STATUSES.join(", ")}`, "INVALID_SOURCE");
    return { name, publisher: line(next.publisher, 120), url, kind, countryCode, categories: [...new Set(categories)], information, status };
};

const ownSource = async (id) => {
    const source = mongoose.isValidObjectId(id) ? await repository.findSource(id) : null;
    if (!source) throw notFound("source");
    return source;
};

const listSources = async () => ({ sources: (await repository.listSources()).map(presentSource) });

const createSource = async (actor, body) => {
    const source = await repository.createSource({ ...readSource(body), createdBy: actorName(actor) });
    await log(actor, `source added: ${source.name}`);
    return { source: presentSource(source) };
};

const updateSource = async (actor, id, body) => {
    const current = await ownSource(id);
    const source = await repository.updateSource(current._id, readSource(body ?? {}, presentSource(current)));
    await log(actor, `source ${source.name}: ${source.status}`, source.status === "revoked" ? "warning" : "info");
    return { source: presentSource(source) };
};

// deleting a source removes its backing from every guide at the next read
const removeSource = async (actor, id) => {
    const source = await ownSource(id);
    await repository.removeSource(source._id);
    await log(actor, `source deleted: ${source.name}`, "warning");
    return { message: "Source deleted" };
};

// ---- generated content ---------------------------------------------------------------------------

const guideRow = (row) => ({
    id: String(row._id),
    destinationName: row.destinationName,
    countryCode: row.countryCode,
    language: row.language,
    status: row.status,
    flags: row.flags ?? [],
    saved: row.saved,
    generatedAt: row.generatedAt,
});

const listContent = async ({ filter } = {}) => {
    if (filter !== undefined && !["", "all", "flagged", "hidden"].includes(filter)) throw bad("filter must be all, flagged or hidden", "INVALID_FILTER");
    const [guides, answers, sources, settings] = await Promise.all([
        content.adminListGuides({ flagged: filter === "flagged", hidden: filter === "hidden" }, CONTENT_LIMIT),
        content.listFlaggedAnswers(CONTENT_LIMIT),
        repository.listSources(),
        getSettings(),
    ]);
    return {
        guides: guides.map(guideRow),
        answers: answers.map((row) => ({
            id: String(row._id),
            destinationName: row.destinationName,
            countryCode: row.countryCode,
            language: row.language,
            flags: row.flags,
            createdAt: row.createdAt,
            answer: presentAnswerContent(row.answer, sources, settings).content.answer,
        })),
    };
};

const ownGuide = async (id) => {
    const row = mongoose.isValidObjectId(id) ? await content.adminFindGuide(id) : null;
    if (!row) throw notFound("guide");
    return row;
};

const getGuide = async (id) => {
    const row = await ownGuide(id);
    const [sources, settings] = await Promise.all([repository.listSources(), getSettings()]);
    return { guide: { ...guideRow(row), ...presentGuideContent(row.content, sources, settings) } };
};

const setGuideStatus = async (actor, id, body) => {
    if (!GUIDE_STATUSES.includes(body?.status)) throw bad(`status must be one of ${GUIDE_STATUSES.join(", ")}`, "INVALID_STATUS");
    const current = await ownGuide(id);
    const row = await content.setGuideStatus(current._id, body.status);
    await log(actor, `guide ${row.destinationName}: ${body.status}`, body.status === "hidden" ? "warning" : "info");
    return { guide: guideRow(row) };
};

const removeGuide = async (actor, id) => {
    const row = await ownGuide(id);
    await content.removeGuide(row._id);
    await log(actor, `guide deleted: ${row.destinationName}`, "warning");
    return { message: "Guide deleted" };
};

const removeAnswer = async (actor, id) => {
    const result = mongoose.isValidObjectId(id) ? await content.removeQuery(id) : null;
    if (!result?.deletedCount) throw notFound("answer");
    await log(actor, "flagged answer deleted", "warning");
    return { message: "Answer deleted" };
};

export default {
    getSettings, updateSettings, record, admit, overview, listSources, createSource, updateSource, removeSource,
    listContent, getGuide, setGuideStatus, removeGuide, removeAnswer,
};
