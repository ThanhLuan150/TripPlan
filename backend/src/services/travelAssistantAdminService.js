import env from "../config/env.js";
import adminRepository from "../repositories/adminRepository.js";
import conversationRepository from "../repositories/travelConversationRepository.js";
import messageRepository from "../repositories/travelMessageRepository.js";
import usageRepository from "../repositories/travelAssistantUsageRepository.js";
import settingsService, { configuredModels } from "./travelAssistantSettingsService.js";
import { TRAVEL_ASSISTANT_BOUNDS, TRAVEL_ASSISTANT_DEFAULTS } from "../models/TravelAssistantSettings.js";
import { USAGE_RETENTION_DAYS } from "../models/TravelAssistantUsage.js";
import HttpError from "../utils/HttpError.js";

// The admin panel's view of the Live Travel Copilot (AI-008): how it is set up, how much it is used and how often
// it fails. COUNTS ONLY: no conversation, title, question, answer or trip is ever returned. A person's private
// conversations stay private; an admin sees how many there are and how the service behaves.

const DAY_MS = 24 * 60 * 60 * 1000;
export const PERIODS = [7, 14, 30];

const startOfUtcDay = (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
const dayKey = (time) => new Date(time).toISOString().slice(0, 10);

const readPeriod = (value) => {
    if (value === undefined || value === "") {
        return 14;
    }
    const days = Number(value);
    if (!PERIODS.includes(days)) {
        throw new HttpError(400, `days must be one of ${PERIODS.join(", ")}`, { code: "INVALID_PERIOD" });
    }
    return days;
};

const overview = async ({ days: requested } = {}, now = new Date()) => {
    const days = readPeriod(requested);
    const firstDay = startOfUtcDay(now) - (days - 1) * DAY_MS;
    const from = new Date(firstDay);
    const to = new Date(startOfUtcDay(now) + DAY_MS);

    const [settings, byStatus, byDay, failures, top, users, conversations, messages] = await Promise.all([
        settingsService.get(),
        usageRepository.countByStatus(from, to),
        usageRepository.countByDay(from, to),
        usageRepository.countFailures(from, to),
        usageRepository.topUsers(from, to, 5),
        usageRepository.distinctUsers(from, to),
        conversationRepository.countAll(),
        messageRepository.countAll(),
    ]);
    const people = await adminRepository.findUsersByIds(top.map((row) => row._id));
    const names = new Map(people.map((person) => [String(person._id), person.fullname || person.username]));

    const status = (name) => byStatus.find((row) => row._id === name);
    const count = (name) => status(name)?.count ?? 0;
    const ok = count("ok");
    const failed = count("failed") + count("blocked");
    const answered = ok + failed;
    const okRow = status("ok");

    const perDay = new Map();
    for (const { _id, count: n } of byDay) {
        const entry = perDay.get(_id.day) ?? { ok: 0, failed: 0, rateLimited: 0 };
        if (_id.status === "ok") entry.ok += n;
        else if (_id.status === "rate_limited") entry.rateLimited += n;
        else entry.failed += n;
        perDay.set(_id.day, entry);
    }
    const models = configuredModels();

    return {
        settings,
        bounds: TRAVEL_ASSISTANT_BOUNDS,
        defaults: TRAVEL_ASSISTANT_DEFAULTS,
        // how the AI is reached: the name, whether it is set up and which models it may use. Never the key.
        provider: { name: "Google Gemini", configured: Boolean(env.geminiApiKey) && models.length > 0, models },
        period: { days, from: from.toISOString(), to: to.toISOString(), retentionDays: USAGE_RETENTION_DAYS },
        stats: {
            conversations,
            messages,
            activeUsers: users.length,
            requests: { total: answered + count("rate_limited"), ok, failed, rateLimited: count("rate_limited") },
            // failed or unanswered requests out of the ones that reached the provider; null while there are none
            failureRate: answered ? Math.round((failed / answered) * 1000) / 1000 : null,
            avgLatencyMs: okRow?.timed ? Math.round(okRow.latency / okRow.timed) : null,
        },
        daily: Array.from({ length: days }, (_, i) => {
            const time = firstDay + i * DAY_MS;
            const entry = perDay.get(dayKey(time)) ?? { ok: 0, failed: 0, rateLimited: 0 };
            return { date: new Date(time).toISOString(), total: entry.ok + entry.failed + entry.rateLimited, ...entry };
        }),
        failures: failures.map((row) => ({ code: row._id, count: row.count })),
        topUsers: top.map((row) => ({ id: String(row._id), name: names.get(String(row._id)) ?? "", requests: row.requests })),
    };
};

export default { overview };
