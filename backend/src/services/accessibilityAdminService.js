import mongoose from "mongoose";
import env from "../config/env.js";
import repository from "../repositories/accessibilityAdminRepository.js";
import destinationRepository from "../repositories/accessibilityRepository.js";
import activityLogService from "./activityLogService.js";
import { configuredModels } from "./travelAssistantSettingsService.js";
import { BUILTIN_CATEGORIES, mergeCategories } from "./accessibilityRules.js";
import { destinationKey, readName, readProvince } from "./accessibilityPlace.js";
import { ACCESSIBILITY_BOUNDS, ACCESSIBILITY_DEFAULTS } from "../models/AccessibilitySettings.js";
import { ACCESSIBILITY_USAGE_RETENTION_DAYS } from "../models/AccessibilityUsage.js";
import { FACT_STATUSES, MAX_FACTS, MAX_NOTE_LENGTH } from "../models/AccessibilityDestination.js";
import { SOURCE_STATUSES } from "../models/AccessibilitySource.js";
import HttpError from "../utils/HttpError.js";

// AI-011: the settings, quota and usage of the accessibility assistant, and everything the admin panel manages.
// The admin sees COUNTS ONLY about people: never what they need or an assessment.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NUMBERS = ["hourlyLimit", "dailyLimit", "timeoutSeconds", "cacheDays"];
const SWITCHES = ["enabled", "openDataEnabled"];
const FIELDS = [...SWITCHES, ...NUMBERS, "preferredModel"];
const MAX_CUSTOM_CATEGORIES = 20;
export const PERIODS = [7, 14, 30];

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const actorName = (actor) => actor?.username ?? actor?.fullname ?? "";

const log = (actor, target, level = "info") => activityLogService.record({ actor, action: "updateAccessibility", target, level });

// ---- settings, quota, usage -------------------------------------------------------------------

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? ACCESSIBILITY_DEFAULTS[field]])),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

const getSettings = async () => present(await repository.getSettings());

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
        const [min, max] = ACCESSIBILITY_BOUNDS[field];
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
    if (Object.keys(changes).length === 0) throw bad("Send at least one setting to change", "NO_SETTINGS");
    const next = { ...current, ...changes };
    if (next.dailyLimit < next.hourlyLimit) throw bad("dailyLimit cannot be lower than hourlyLimit", "INVALID_LIMITS");
    return changes;
};

const updateSettings = async (actor, body) => {
    const current = await getSettings();
    const changes = validate(body, current);
    const changed = Object.entries(changes).filter(([field, value]) => current[field] !== value);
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
        console.error(`[accessibility] usage not recorded: ${err.message}`);
    }
};

// The person's quota. Over the limit -> 429 with when to try again.
const admit = async (userId, settings, now = new Date()) => {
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
        await record({ userId, kind: "assess", status: "rate_limited", code: blocked.scope });
        throw new HttpError(429, "You have used up your accessibility assessment quota for now", { code: "ACCESSIBILITY_RATE_LIMITED", ...blocked });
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
    const [settings, usage, byDay, failures, users, destinations] = await Promise.all([
        getSettings(),
        repository.countUsage(from, to),
        repository.countByDay(from, to),
        repository.countFailures(from, to),
        repository.distinctUsers(from, to),
        destinationRepository.countListed(),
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
        bounds: ACCESSIBILITY_BOUNDS,
        defaults: ACCESSIBILITY_DEFAULTS,
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: ACCESSIBILITY_USAGE_RETENTION_DAYS },
        stats: {
            activeUsers: users.length,
            destinations,
            requests: { total: ok + failed + rateLimited, ok, failed, rateLimited, openDataFailures: sum((id) => id.kind === "open_data" && id.status === "failed") },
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

// ---- categories -------------------------------------------------------------------------------

const getCategories = async () => mergeCategories(await repository.listCategories());

const readLabels = (body) => {
    const labelEn = text(body?.labelEn, 60);
    const labelVi = text(body?.labelVi, 60);
    if (!labelEn || !labelVi) throw bad("Give the category a name in English and Vietnamese", "INVALID_CATEGORY");
    return { labelEn, labelVi };
};

const readOrder = (value) => {
    if (!Number.isInteger(value) || value < 0 || value > 999) throw bad("order must be a whole number from 0 to 999", "INVALID_CATEGORY");
    return value;
};

const createCategory = async (actor, body) => {
    const labels = readLabels(body);
    const slug = labels.labelEn.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (!slug) throw bad("The English name needs at least one letter or digit", "INVALID_CATEGORY");
    const key = `custom_${slug}`;
    const categories = await getCategories();
    if (categories.some((c) => c.key === key)) throw new HttpError(409, "This category already exists", { code: "CATEGORY_EXISTS" });
    if (categories.filter((c) => !c.builtin).length >= MAX_CUSTOM_CATEGORIES) {
        throw new HttpError(409, `At most ${MAX_CUSTOM_CATEGORIES} extra categories`, { code: "TOO_MANY_CATEGORIES" });
    }
    await repository.saveCategory(key, { ...labels, enabled: true, order: body.order === undefined ? 100 : readOrder(body.order) });
    await log(actor, `category added: ${key}`);
    return { categories: await getCategories() };
};

const updateCategory = async (actor, key, body = {}) => {
    const category = (await getCategories()).find((c) => c.key === key);
    if (!category) throw notFound("category");
    const changes = {};
    if (body.enabled !== undefined) {
        if (typeof body.enabled !== "boolean") throw bad("enabled must be true or false", "INVALID_CATEGORY");
        changes.enabled = body.enabled;
    }
    if (body.order !== undefined) changes.order = readOrder(body.order);
    // built-in names are translated by the apps, so only an added category is renamed
    if (!category.builtin && (body.labelEn !== undefined || body.labelVi !== undefined)) Object.assign(changes, readLabels({ ...category, ...body }));
    if (Object.keys(changes).length === 0) throw bad("Send at least one change", "INVALID_CATEGORY");
    await repository.saveCategory(key, { labelEn: category.labelEn, labelVi: category.labelVi, enabled: category.enabled, order: category.order, ...changes });
    await log(actor, `category ${key}: ${Object.entries(changes).map(([k, v]) => `${k}=${v}`).join(", ")}`);
    return { categories: await getCategories() };
};

const removeCategory = async (actor, key) => {
    if (BUILTIN_CATEGORIES.includes(key)) throw new HttpError(409, "A built-in category can be switched off, not deleted", { code: "BUILTIN_CATEGORY" });
    if (!(await getCategories()).some((c) => c.key === key)) throw notFound("category");
    await repository.removeCategory(key);
    await log(actor, `category deleted: ${key}`, "warning");
    return { categories: await getCategories() };
};

// ---- verified sources -------------------------------------------------------------------------

const presentSource = (source) => ({
    id: String(source._id),
    name: source.name,
    publisher: source.publisher ?? "",
    url: source.url ?? "",
    validForDays: source.validForDays,
    status: source.status,
    createdAt: source.createdAt,
});

const readSource = (body, current = {}) => {
    const next = { ...current, ...body };
    const name = text(next.name, 120);
    if (!name) throw bad("The source needs a name", "INVALID_SOURCE");
    const url = text(next.url, 500);
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw bad("url must start with http:// or https://", "INVALID_SOURCE");
    const validForDays = next.validForDays ?? 180;
    if (!Number.isInteger(validForDays) || validForDays < 1 || validForDays > 1095) throw bad("validForDays must be a whole number from 1 to 1095", "INVALID_SOURCE");
    const status = next.status ?? "active";
    if (!SOURCE_STATUSES.includes(status)) throw bad(`status must be one of ${SOURCE_STATUSES.join(", ")}`, "INVALID_SOURCE");
    return { name, publisher: text(next.publisher, 120), url, validForDays, status };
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

const removeSource = async (actor, id) => {
    const source = await ownSource(id);
    if ((await destinationRepository.countFactsOfSource(source._id)) > 0) {
        throw new HttpError(409, "Places still quote this source: revoke it instead", { code: "SOURCE_IN_USE" });
    }
    await repository.removeSource(source._id);
    await log(actor, `source deleted: ${source.name}`, "warning");
    return { message: "Source deleted" };
};

// ---- places and their verified facts ------------------------------------------------------------

const presentAdminDestination = (row) => ({
    id: String(row._id),
    name: row.name,
    province: row.province,
    address: row.address ?? "",
    facts: (row.facts ?? []).map((f) => ({ category: f.category, status: f.status, note: f.note ?? "", sourceId: String(f.sourceId), verifiedAt: f.verifiedAt })),
    openData: row.openData ? { status: row.openData.status, fetchedAt: row.openData.fetchedAt, facts: row.openData.facts?.length ?? 0 } : null,
    updatedAt: row.updatedAt,
});

const listDestinations = async ({ q } = {}) => ({
    destinations: (await destinationRepository.listListed({ q: text(q, 100) })).map(presentAdminDestination),
});

const createDestination = async (actor, body) => {
    const name = readName(body?.name);
    const province = readProvince(body?.province);
    const row = await destinationRepository.ensureDestination(destinationKey(name, province), { name, province, listed: true });
    // a place somebody had only typed becomes public once an admin records it
    const listed = row.listed ? row : await destinationRepository.updateDestination(row._id, { listed: true });
    await log(actor, `place added: ${name}`);
    return { destination: presentAdminDestination(listed) };
};

const ownDestination = async (id) => {
    const row = mongoose.isValidObjectId(id) ? await destinationRepository.findDestination(id) : null;
    if (!row?.listed) throw notFound("place");
    return row;
};

const readFacts = async (body) => {
    if (!Array.isArray(body?.facts) || body.facts.length > MAX_FACTS) throw bad(`facts must be a list of at most ${MAX_FACTS}`, "INVALID_FACTS");
    const [categories, sources] = await Promise.all([getCategories(), repository.listSources()]);
    const keys = new Set(categories.map((c) => c.key));
    const active = new Set(sources.filter((s) => s.status === "active").map((s) => String(s._id)));
    return body.facts.map((fact) => {
        if (!keys.has(fact?.category)) throw bad("Unknown category", "INVALID_FACTS");
        if (!FACT_STATUSES.includes(fact.status)) throw bad(`status must be one of ${FACT_STATUSES.join(", ")}`, "INVALID_FACTS");
        // a fact without a checked source is not a verified fact
        if (!active.has(String(fact.sourceId))) throw bad("Every fact needs an active verified source", "SOURCE_REQUIRED");
        const verifiedAt = fact.verifiedAt ? new Date(fact.verifiedAt) : new Date();
        if (Number.isNaN(verifiedAt.getTime()) || verifiedAt.getTime() > Date.now() + DAY_MS) throw bad("verifiedAt must be a past date", "INVALID_FACTS");
        return { category: fact.category, status: fact.status, note: text(fact.note, MAX_NOTE_LENGTH), sourceId: String(fact.sourceId), verifiedAt };
    });
};

const saveFacts = async (actor, id, body) => {
    const row = await ownDestination(id);
    const facts = await readFacts(body);
    const saved = await destinationRepository.updateDestination(row._id, { facts });
    await log(actor, `${row.name}: ${facts.length} verified fact(s)`);
    return { destination: presentAdminDestination(saved) };
};

const removeDestination = async (actor, id) => {
    const row = await ownDestination(id);
    await destinationRepository.removeDestination(row._id);
    await log(actor, `place deleted: ${row.name}`, "warning");
    return { message: "Place deleted" };
};

export default {
    getSettings, updateSettings, record, admit, overview, getCategories, createCategory, updateCategory, removeCategory,
    listSources, createSource, updateSource, removeSource, listDestinations, createDestination, saveFacts, removeDestination,
};
