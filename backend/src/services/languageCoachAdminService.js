import mongoose from "mongoose";
import env from "../config/env.js";
import repository from "../repositories/languageCoachAdminRepository.js";
import data from "../repositories/languageCoachRepository.js";
import activityLogService from "./activityLogService.js";
import { configuredModels } from "./travelAssistantSettingsService.js";
import {
    DEFAULT_LEVEL_INSTRUCTIONS, DEFAULT_SCENARIOS, DEFAULT_TARGET_LANGUAGES, LEVELS, MAX_DESCRIPTION, MAX_INSTRUCTION,
    MAX_NAME, MAX_PROMPT, SCENARIO_CATEGORIES,
} from "./languageCoachConstants.js";
import { cleanText } from "./languageCoachRules.js";
import { LANGUAGE_COACH_BOUNDS, LANGUAGE_COACH_DEFAULTS } from "../models/LanguageCoachSettings.js";
import { LANGUAGE_USAGE_RETENTION_DAYS } from "../models/LanguageCoachUsage.js";
import HttpError from "../utils/HttpError.js";
import { AI_LANGUAGES, BUNDLED_LANGUAGES, languageEnglishName } from "../utils/worldLanguages.js";

// AI-013: settings, quota and usage of the coach, and everything the admin panel manages.
// Conversations are private: the panel only sees counts.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NUMBERS = ["hourlyLimit", "dailyLimit", "timeoutSeconds", "maxTurns"];
const FIELDS = ["enabled", ...NUMBERS, "preferredModel"];
export const LANGUAGES = [...BUNDLED_LANGUAGES, ...AI_LANGUAGES];
export const PERIODS = [7, 14, 30];

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const actorName = (actor) => actor?.username ?? actor?.fullname ?? "";
const log = (actor, target, level = "info") => activityLogService.record({ actor, action: "updateLanguageCoach", target, level });

// ---- settings, quota, usage ----------------------------------------------------------------------

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? LANGUAGE_COACH_DEFAULTS[field]])),
    targetLanguages: stored?.targetLanguages?.length ? stored.targetLanguages : [...DEFAULT_TARGET_LANGUAGES],
    levels: LEVELS.map((key) => {
        const found = stored?.levels?.find((level) => level.key === key);
        return { key, enabled: found?.enabled ?? true, instruction: found?.instruction || DEFAULT_LEVEL_INSTRUCTIONS[key] };
    }),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

const getSettings = async () => present(await repository.getSettings());

const readLanguages = (value, { allowEmpty = false, code = "INVALID_SETTINGS" } = {}) => {
    if (!Array.isArray(value) || value.some((item) => !LANGUAGES.includes(item))) throw bad("Unknown language in the list", code);
    if (!allowEmpty && value.length === 0) throw bad("Offer at least one language", code);
    return [...new Set(value)];
};

const readLevels = (value, current) => {
    if (!Array.isArray(value) || value.some((level) => !LEVELS.includes(level?.key))) throw bad(`levels must name ${LEVELS.join(", ")}`, "INVALID_SETTINGS");
    const next = current.map((level) => {
        const change = value.find((item) => item.key === level.key);
        if (!change) return level;
        if (change.enabled !== undefined && typeof change.enabled !== "boolean") throw bad("enabled must be true or false", "INVALID_SETTINGS");
        return {
            key: level.key,
            enabled: change.enabled ?? level.enabled,
            // an empty instruction goes back to the built-in one
            instruction: change.instruction === undefined ? level.instruction : cleanText(change.instruction, MAX_INSTRUCTION) || DEFAULT_LEVEL_INSTRUCTIONS[level.key],
        };
    });
    if (!next.some((level) => level.enabled)) throw bad("Keep at least one level switched on", "INVALID_SETTINGS");
    return next;
};

const validate = (body, current) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw bad("Send a JSON object", "INVALID_BODY");
    const changes = {};
    if (body.enabled !== undefined) {
        if (typeof body.enabled !== "boolean") throw bad("enabled must be true or false", "INVALID_SETTINGS");
        changes.enabled = body.enabled;
    }
    for (const field of NUMBERS) {
        if (body[field] === undefined) continue;
        const [min, max] = LANGUAGE_COACH_BOUNDS[field];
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
    if (body.targetLanguages !== undefined) changes.targetLanguages = readLanguages(body.targetLanguages);
    if (body.levels !== undefined) changes.levels = readLevels(body.levels, current.levels);
    if (Object.keys(changes).length === 0) throw bad("Send at least one setting to change", "NO_SETTINGS");
    const next = { ...current, ...changes };
    if (next.dailyLimit < next.hourlyLimit) throw bad("dailyLimit cannot be lower than hourlyLimit", "INVALID_LIMITS");
    return changes;
};

const updateSettings = async (actor, body) => {
    const current = await getSettings();
    const changes = validate(body, current);
    const changed = Object.entries(changes).filter(([field, value]) => JSON.stringify(current[field]) !== JSON.stringify(value));
    if (changed.length === 0) return { message: "Settings unchanged", settings: current };
    const saved = await repository.saveSettings({ ...Object.fromEntries(changed), updatedBy: actorName(actor) });
    const target = changed.map(([field, value]) => (field === "levels" ? field : `${field}=${value}`)).join(", ");
    await log(actor, target, changes.enabled === false ? "warning" : "info");
    return { message: "Settings saved", settings: present(saved) };
};

// Writes one usage row. Never throws: counting must not take the answer away from the person who asked.
const record = async ({ userId, kind, status, code, latencyMs }) => {
    try {
        await repository.recordUsage({ userId, kind, status, ...(code && { code }), ...(latencyMs !== undefined && { latencyMs }) });
    } catch (err) {
        console.error(`[language-coach] usage not recorded: ${err.message}`);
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
        throw new HttpError(429, "You have used up your practice quota for now", { code: "LANGUAGE_RATE_LIMITED", ...blocked });
    }
};

// ---- scenarios -----------------------------------------------------------------------------------

let seeded = false;
// the eight predefined scenarios exist from the first request on
const ensureScenarios = async () => {
    if (seeded) return;
    await data.insertMissingScenarios(DEFAULT_SCENARIOS);
    seeded = true;
};
export const resetScenarioSeed = () => {
    seeded = false;
};

const presentScenario = (row) => ({
    id: String(row._id),
    builtIn: Boolean(row.key),
    name: row.name,
    nameVi: row.nameVi ?? "",
    description: row.description ?? "",
    descriptionVi: row.descriptionVi ?? "",
    category: row.category,
    difficulty: row.difficulty,
    supportedLanguages: row.supportedLanguages ?? [],
    promptTemplate: row.promptTemplate,
    isActive: row.isActive,
    updatedAt: row.updatedAt,
});

const readScenario = (body, current = {}) => {
    const next = { ...current, ...body };
    const name = cleanText(next.name, MAX_NAME);
    if (!name) throw bad("The scenario needs a name", "INVALID_SCENARIO");
    if (!SCENARIO_CATEGORIES.includes(next.category)) throw bad(`category must be one of ${SCENARIO_CATEGORIES.join(", ")}`, "INVALID_SCENARIO");
    const difficulty = next.difficulty ?? "beginner";
    if (!LEVELS.includes(difficulty)) throw bad(`difficulty must be one of ${LEVELS.join(", ")}`, "INVALID_SCENARIO");
    const promptTemplate = typeof next.promptTemplate === "string" ? next.promptTemplate.trim() : "";
    if (promptTemplate.length < 20 || promptTemplate.length > MAX_PROMPT) {
        throw bad(`promptTemplate must have 20 to ${MAX_PROMPT} characters`, "INVALID_SCENARIO");
    }
    const isActive = next.isActive ?? true;
    if (typeof isActive !== "boolean") throw bad("isActive must be true or false", "INVALID_SCENARIO");
    return {
        name,
        nameVi: cleanText(next.nameVi, MAX_NAME),
        description: cleanText(next.description, MAX_DESCRIPTION),
        descriptionVi: cleanText(next.descriptionVi, MAX_DESCRIPTION),
        category: next.category,
        difficulty,
        supportedLanguages: readLanguages(next.supportedLanguages ?? [], { allowEmpty: true, code: "INVALID_SCENARIO" }),
        promptTemplate,
        isActive,
    };
};

const ownScenario = async (id) => {
    const row = mongoose.isValidObjectId(id) ? await data.findScenario(id) : null;
    if (!row) throw notFound("scenario");
    return row;
};

const listScenarios = async () => {
    await ensureScenarios();
    const [rows, counts] = await Promise.all([data.listScenarios(), data.countByScenario()]);
    const byId = new Map(counts.map((row) => [String(row._id), row]));
    return {
        scenarios: rows.map((row) => ({
            ...presentScenario(row),
            sessions: byId.get(String(row._id))?.sessions ?? 0,
            completed: byId.get(String(row._id))?.completed ?? 0,
        })),
    };
};

const createScenario = async (actor, body) => {
    const row = await data.createScenario(readScenario(body ?? {}));
    await log(actor, `scenario added: ${row.name}`);
    return { scenario: presentScenario(row) };
};

const updateScenario = async (actor, id, body) => {
    const current = await ownScenario(id);
    const row = await data.updateScenario(current._id, readScenario(body ?? {}, presentScenario(current)));
    await log(actor, `scenario ${row.name}: ${row.isActive ? "updated" : "switched off"}`, row.isActive ? "info" : "warning");
    return { scenario: presentScenario(row) };
};

const removeScenario = async (actor, id) => {
    const row = await ownScenario(id);
    if (row.key) throw new HttpError(409, "A predefined scenario cannot be deleted, switch it off instead", { code: "SCENARIO_BUILT_IN" });
    await data.removeScenario(row._id);
    await log(actor, `scenario deleted: ${row.name}`, "warning");
    return { message: "Scenario deleted" };
};

// ---- overview ------------------------------------------------------------------------------------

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
        data.countContent(),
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
        bounds: LANGUAGE_COACH_BOUNDS,
        languages: LANGUAGES.map((code) => ({ code, name: languageEnglishName(code) })),
        categories: SCENARIO_CATEGORIES,
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: LANGUAGE_USAGE_RETENTION_DAYS },
        stats: {
            activeUsers: users.length,
            ...totals,
            requests: { total: ok + failed + rateLimited, ok, failed, rateLimited, starts: sum((id) => id.kind === "start"), replies: sum((id) => id.kind === "reply") },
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

export default {
    getSettings, updateSettings, record, admit, ensureScenarios, listScenarios, createScenario, updateScenario, removeScenario, overview,
};
