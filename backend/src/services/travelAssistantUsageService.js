import usageRepository from "../repositories/travelAssistantUsageRepository.js";
import HttpError from "../utils/HttpError.js";

// Usage of the Live Travel Copilot (AI-008): the quota of each person, and the one-row-per-request log the admin
// panel reads. A row never holds a question, an answer or any trip data.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WINDOWS = [
    { scope: "day", ms: DAY_MS, limit: "dailyLimit" },
    { scope: "hour", ms: HOUR_MS, limit: "hourlyLimit" },
];

// Writes one row. Never throws: a failure to count must not take the answer away from the person who asked.
const record = async ({ userId, status, code, latencyMs }) => {
    try {
        await usageRepository.record({ userId, status, ...(code && { code }), ...(latencyMs !== undefined && { latencyMs }) });
    } catch (err) {
        console.error(`[copilot] usage not recorded: ${err.message}`);
    }
};

// A person may get `hourlyLimit` answers in any rolling hour and `dailyLimit` in any rolling 24 hours (only answered
// requests count: a request the provider failed does not use up a person's quota). Over the limit -> 429 with
// when to try again; the refusal is logged for the admin panel.
const check = async (userId, settings, now = new Date()) => {
    let blocked = null;
    for (const { scope, ms, limit } of WINDOWS) {
        const max = settings[limit];
        const times = await usageRepository.latestOkSince(userId, new Date(now.getTime() - ms), max);
        if (times.length >= max) {
            // the oldest of the counted requests is the one whose age frees the next slot
            const retryAfterSeconds = Math.max(1, Math.ceil((new Date(times[max - 1]).getTime() + ms - now.getTime()) / 1000));
            if (!blocked || retryAfterSeconds > blocked.retryAfterSeconds) {
                blocked = { scope, limit: max, retryAfterSeconds };
            }
        }
    }
    if (blocked) {
        await record({ userId, status: "rate_limited", code: blocked.scope });
        throw new HttpError(429, "You have used up your Travel Copilot quota for now", { code: "COPILOT_RATE_LIMITED", ...blocked });
    }
};

export default { check, record };
