import mongoose from "mongoose";
import env from "../config/env.js";
import repository from "../repositories/landmarkAdminRepository.js";
import recognitionRepository from "../repositories/landmarkRepository.js";
import activityLogService from "./activityLogService.js";
import { configuredModels } from "./travelAssistantSettingsService.js";
import { LANDMARK_BOUNDS, LANDMARK_DEFAULTS } from "../models/LandmarkSettings.js";
import { LANDMARK_USAGE_RETENTION_DAYS } from "../models/LandmarkUsage.js";
import { LANDMARK_SOURCE_STATUSES, MAX_SOURCE_INFORMATION, MAX_SOURCE_LANDMARKS } from "../models/LandmarkSource.js";
import HttpError from "../utils/HttpError.js";

// AI-014: the settings, quota and usage of landmark recognition, and what the admin panel manages. The admin sees
// COUNTS AND ERROR CODES ONLY: never a photo, a landmark, a question or who asked.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SWITCHES = ["enabled", "wikipediaEnabled"];
const NUMBERS = ["hourlyLimit", "dailyLimit", "timeoutSeconds", "maxImageMb", "retentionDays", "maxCandidates"];
const FIELDS = [...SWITCHES, ...NUMBERS, "preferredModel"];
const RECENT_FAILURES = 20;
export const PERIODS = [7, 14, 30];

const bad = (message, code) => new HttpError(400, message, { code });

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? LANDMARK_DEFAULTS[field]])),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

const getSettings = async () => present(await repository.getSettings());

const validate = (body, current) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw bad("Send a JSON object", "INVALID_BODY");
    }
    const changes = {};
    for (const field of SWITCHES) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "boolean") throw bad(`${field} must be true or false`, "INVALID_SETTINGS");
        changes[field] = body[field];
    }
    for (const field of NUMBERS) {
        if (body[field] === undefined) continue;
        const [min, max] = LANDMARK_BOUNDS[field];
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
    if (changed.length === 0) {
        return { message: "Settings unchanged", settings: current };
    }
    const saved = await repository.saveSettings({ ...Object.fromEntries(changed), updatedBy: actor?.username ?? actor?.fullname ?? "" });
    await activityLogService.record({
        actor,
        action: "updateLandmarks",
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
        console.error(`[landmark] usage not recorded: ${err.message}`);
    }
};

// The switch and the person's quota. Over the limit -> 429 with when to try again. Returns the settings.
const admit = async (userId, kind, now = new Date()) => {
    const settings = await getSettings();
    if (!settings.enabled) {
        throw new HttpError(503, "Landmark recognition is switched off right now", { code: "LANDMARK_DISABLED" });
    }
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
        throw new HttpError(429, "You have used up your landmark recognition quota for now", { code: "LANDMARK_RATE_LIMITED", ...blocked });
    }
    return settings;
};

// Runs one AI request of an admitted person: one usage row however it ends.
const track = async (userId, kind, settings, work, outcome = () => "ok") => {
    const startedAt = Date.now();
    try {
        const result = await work({ timeoutMs: settings.timeoutSeconds * 1000, preferredModel: settings.preferredModel || null });
        await record({ userId, kind, status: outcome(result), latencyMs: Date.now() - startedAt });
        return result;
    } catch (err) {
        const code = err.body?.code ?? "AI_ERROR";
        const status = code === "AI_INVALID_RESPONSE" ? "blocked" : "failed";
        await record({ userId, kind, status, code, latencyMs: Date.now() - startedAt });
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
    const [settings, usage, byDay, failures, users, storedImages, recentFailures] = await Promise.all([
        getSettings(),
        repository.countUsage(from, to),
        repository.countByDay(from, to),
        repository.countFailures(from, to),
        repository.distinctUsers(from, to),
        recognitionRepository.countImages(),
        repository.listRecentFailures(RECENT_FAILURES),
    ]);

    const sum = (test) => usage.filter(({ _id }) => test(_id)).reduce((total, row) => total + row.count, 0);
    const ok = sum((id) => id.status === "ok");
    const unknown = sum((id) => id.status === "unknown");
    const failed = sum((id) => id.status === "failed" || id.status === "blocked");
    const rateLimited = sum((id) => id.status === "rate_limited");
    const okRows = usage.filter((row) => row._id.status === "ok");
    const timed = okRows.reduce((total, row) => total + row.timed, 0);
    const answered = ok + unknown + failed;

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
        bounds: LANDMARK_BOUNDS,
        defaults: LANDMARK_DEFAULTS,
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: LANDMARK_USAGE_RETENTION_DAYS },
        stats: {
            activeUsers: users.length,
            storedImages,
            requests: {
                total: answered + rateLimited,
                ok,
                unknown,
                failed,
                rateLimited,
                analyses: sum((id) => id.kind === "analyze"),
                questions: sum((id) => id.kind === "question"),
            },
            failureRate: answered ? Math.round((failed / answered) * 1000) / 1000 : null,
            avgLatencyMs: timed ? Math.round(okRows.reduce((total, row) => total + row.latency, 0) / timed) : null,
        },
        daily: Array.from({ length: days }, (_, i) => {
            const time = firstDay + i * DAY_MS;
            const entry = perDay.get(dayKey(time)) ?? { ok: 0, failed: 0, rateLimited: 0 };
            return { date: new Date(time).toISOString(), total: entry.ok + entry.failed + entry.rateLimited, ...entry };
        }),
        failures: failures.map((row) => ({ code: row._id, count: row.count })),
        recentFailures: recentFailures.map(({ kind, status, code, latencyMs, createdAt }) => ({ kind, status, code: code ?? "UNKNOWN", latencyMs: latencyMs ?? null, createdAt })),
    };
};

// ---- trusted sources ------------------------------------------------------------------------------

const line = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

const presentSource = (source) => ({
    id: String(source._id),
    name: source.name,
    publisher: source.publisher ?? "",
    url: source.url ?? "",
    landmarks: source.landmarks ?? [],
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
    if (!Array.isArray(next.landmarks) || next.landmarks.some((item) => typeof item !== "string")) {
        throw bad("landmarks must be a list of names", "INVALID_SOURCE");
    }
    const landmarks = [...new Set(next.landmarks.map((item) => line(item, 160)).filter(Boolean))];
    if (!landmarks.length || landmarks.length > MAX_SOURCE_LANDMARKS) {
        throw bad(`Name 1 to ${MAX_SOURCE_LANDMARKS} landmarks this source is about`, "INVALID_SOURCE");
    }
    const information = line(next.information, MAX_SOURCE_INFORMATION);
    if (!information) throw bad("Write the approved information of this source", "INVALID_SOURCE");
    const status = next.status ?? "active";
    if (!LANDMARK_SOURCE_STATUSES.includes(status)) throw bad(`status must be one of ${LANDMARK_SOURCE_STATUSES.join(", ")}`, "INVALID_SOURCE");
    return { name, publisher: line(next.publisher, 120), url, landmarks, information, status };
};

const logSource = (actor, target, level = "info") => activityLogService.record({ actor, action: "updateLandmarks", target, level });

const ownSource = async (id) => {
    const source = mongoose.isValidObjectId(id) ? await repository.findSource(id) : null;
    if (!source) throw new HttpError(404, "This source does not exist");
    return source;
};

const listSources = async () => ({ sources: (await repository.listSources()).map(presentSource) });

const createSource = async (actor, body) => {
    const source = await repository.createSource({ ...readSource(body), createdBy: actor?.username ?? actor?.fullname ?? "" });
    await logSource(actor, `source added: ${source.name}`);
    return { source: presentSource(source) };
};

const updateSource = async (actor, id, body) => {
    const current = await ownSource(id);
    const source = await repository.updateSource(current._id, readSource(body ?? {}, presentSource(current)));
    await logSource(actor, `source ${source.name}: ${source.status}`, source.status === "revoked" ? "warning" : "info");
    return { source: presentSource(source) };
};

// deleting a source removes its backing from every recognition at the next read
const removeSource = async (actor, id) => {
    const source = await ownSource(id);
    await repository.removeSource(source._id);
    await logSource(actor, `source deleted: ${source.name}`, "warning");
    return { message: "Source deleted" };
};

export default { getSettings, updateSettings, admit, track, overview, listSources, createSource, updateSource, removeSource };
