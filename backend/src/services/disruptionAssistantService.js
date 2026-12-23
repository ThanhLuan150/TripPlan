import env from "../config/env.js";
import repository from "../repositories/disruptionAssistantRepository.js";
import disruptionRepository from "../repositories/travelDisruptionRepository.js";
import activityLogService from "./activityLogService.js";
import { configuredModels } from "./travelAssistantSettingsService.js";
import { DISRUPTION_ASSISTANT_BOUNDS, DISRUPTION_ASSISTANT_DEFAULTS } from "../models/DisruptionAssistantSettings.js";
import { DISRUPTION_USAGE_RETENTION_DAYS } from "../models/DisruptionAssistantUsage.js";
import { DISRUPTION_CATEGORIES, DISRUPTION_STATUSES } from "../models/TravelDisruption.js";
import HttpError from "../utils/HttpError.js";

// AI-009: the settings, quota and usage of the disruption assistant, and the admin panel's view of it. The admin sees
// COUNTS ONLY: never a description, a trip, an itinerary, an analysis or who reported what.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NUMBERS = ["hourlyLimit", "dailyLimit", "timeoutSeconds"];
const FIELDS = ["enabled", ...NUMBERS];
export const PERIODS = [7, 14, 30];

const bad = (message, code) => new HttpError(400, message, { code });

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? DISRUPTION_ASSISTANT_DEFAULTS[field]])),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

const getSettings = async () => present(await repository.getSettings());

const validate = (body, current) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw bad("Send a JSON object", "INVALID_BODY");
    }
    const changes = {};
    if (body.enabled !== undefined) {
        if (typeof body.enabled !== "boolean") throw bad("enabled must be true or false", "INVALID_SETTINGS");
        changes.enabled = body.enabled;
    }
    for (const field of NUMBERS) {
        if (body[field] === undefined) continue;
        const [min, max] = DISRUPTION_ASSISTANT_BOUNDS[field];
        if (!Number.isInteger(body[field]) || body[field] < min || body[field] > max) {
            throw bad(`${field} must be a whole number from ${min} to ${max}`, "INVALID_SETTINGS");
        }
        changes[field] = body[field];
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
    if (changed.length === 0) {
        return { message: "Settings unchanged", settings: current };
    }
    const saved = await repository.saveSettings({ ...Object.fromEntries(changed), updatedBy: actor?.username ?? actor?.fullname ?? "" });
    await activityLogService.record({
        actor,
        action: "updateDisruptionAssistant",
        target: changed.map(([field, value]) => `${field}=${value}`).join(", "),
        level: changes.enabled === false ? "warning" : "info",
    });
    return { message: "Settings saved", settings: present(saved) };
};

// Writes one usage row. Never throws: counting must not take the answer away from the person who asked.
const record = async ({ userId, kind, status, code, latencyMs }) => {
    try {
        await repository.recordUsage({ userId, kind, status, ...(code && { code }), ...(latencyMs !== undefined && { latencyMs }) });
    } catch (err) {
        console.error(`[disruption] usage not recorded: ${err.message}`);
    }
};

// Only answered requests count against a person's quota. Over the limit -> 429 with when to try again.
const checkQuota = async (userId, kind, settings, now = new Date()) => {
    let blocked = null;
    for (const [scope, ms, field] of [["day", DAY_MS, "dailyLimit"], ["hour", HOUR_MS, "hourlyLimit"]]) {
        const max = settings[field];
        const times = await repository.latestOkSince(userId, new Date(now.getTime() - ms), max);
        if (times.length >= max) {
            const retryAfterSeconds = Math.max(1, Math.ceil((new Date(times[max - 1]).getTime() + ms - now.getTime()) / 1000));
            if (!blocked || retryAfterSeconds > blocked.retryAfterSeconds) blocked = { scope, limit: max, retryAfterSeconds };
        }
    }
    if (blocked) {
        await record({ userId, kind, status: "rate_limited", code: blocked.scope });
        throw new HttpError(429, "You have used up your recovery assistant quota for now", { code: "DISRUPTION_RATE_LIMITED", ...blocked });
    }
};

// Runs one AI request for a person: the switch, the quota, and one usage row however it ends.
const runAi = async (userId, kind, work) => {
    const settings = await getSettings();
    if (!settings.enabled) {
        throw new HttpError(503, "The disruption assistant is switched off right now", { code: "DISRUPTION_DISABLED" });
    }
    await checkQuota(userId, kind, settings);
    const startedAt = Date.now();
    try {
        const result = await work({ timeoutMs: settings.timeoutSeconds * 1000 });
        await record({ userId, kind, status: "ok", latencyMs: Date.now() - startedAt });
        return result;
    } catch (err) {
        const code = err.body?.code ?? "AI_ERROR";
        await record({ userId, kind, status: code === "AI_INVALID_RESPONSE" ? "blocked" : "failed", code, latencyMs: Date.now() - startedAt });
        throw err;
    }
};

// ---- admin ------------------------------------------------------------------------------------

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
    const [settings, usage, byDay, failures, users, categories, statuses] = await Promise.all([
        getSettings(),
        repository.countUsage(from, to),
        repository.countByDay(from, to),
        repository.countFailures(from, to),
        repository.distinctUsers(from, to),
        disruptionRepository.countByCategory(from, to),
        disruptionRepository.countByStatus(from, to),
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
    const countOf = (rows, key) => rows.find((row) => row._id === key)?.count ?? 0;
    const models = configuredModels();

    return {
        settings,
        bounds: DISRUPTION_ASSISTANT_BOUNDS,
        defaults: DISRUPTION_ASSISTANT_DEFAULTS,
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: DISRUPTION_USAGE_RETENTION_DAYS },
        stats: {
            disruptions: categories.reduce((total, row) => total + row.count, 0),
            activeUsers: users.length,
            requests: {
                total: ok + failed + rateLimited,
                ok,
                failed,
                rateLimited,
                analysis: sum((id) => id.kind === "analysis"),
                options: sum((id) => id.kind === "options"),
            },
            failureRate: ok + failed ? Math.round((failed / (ok + failed)) * 1000) / 1000 : null,
            avgLatencyMs: timed ? Math.round(okRows.reduce((total, row) => total + row.latency, 0) / timed) : null,
        },
        categories: DISRUPTION_CATEGORIES.map((category) => ({ category, count: countOf(categories, category) })),
        statuses: DISRUPTION_STATUSES.map((status) => ({ status, count: countOf(statuses, status) })),
        daily: Array.from({ length: days }, (_, i) => {
            const time = firstDay + i * DAY_MS;
            const entry = perDay.get(dayKey(time)) ?? { ok: 0, failed: 0, rateLimited: 0 };
            return { date: new Date(time).toISOString(), total: entry.ok + entry.failed + entry.rateLimited, ...entry };
        }),
        failures: failures.map((row) => ({ code: row._id, count: row.count })),
    };
};

export default { getSettings, updateSettings, runAi, checkQuota, overview };
