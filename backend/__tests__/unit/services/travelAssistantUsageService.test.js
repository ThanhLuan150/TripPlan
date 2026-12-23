import { beforeEach, describe, expect, it, vi } from "vitest";
import usageService from "../../../src/services/travelAssistantUsageService.js";
import usageRepository from "../../../src/repositories/travelAssistantUsageRepository.js";

vi.mock("../../../src/repositories/travelAssistantUsageRepository.js", () => ({ default: { record: vi.fn(), latestOkSince: vi.fn() } }));

const NOW = new Date("2026-12-20T12:00:00Z");
const minutesAgo = (minutes) => new Date(NOW.getTime() - minutes * 60000);
const settings = { hourlyLimit: 2, dailyLimit: 4 };

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("record", () => {
    it("writes one row with what is given and nothing else", async () => {
        await usageService.record({ userId: "u1", status: "failed", code: "AI_BUSY", latencyMs: 120 });
        expect(usageRepository.record).toHaveBeenCalledWith({ userId: "u1", status: "failed", code: "AI_BUSY", latencyMs: 120 });

        await usageService.record({ userId: "u1", status: "ok" });
        expect(usageRepository.record).toHaveBeenLastCalledWith({ userId: "u1", status: "ok" });

        await usageService.record({ userId: "u1", status: "ok", latencyMs: 0 });
        expect(usageRepository.record).toHaveBeenLastCalledWith({ userId: "u1", status: "ok", latencyMs: 0 });
    });

    it("never fails the request it describes", async () => {
        usageRepository.record.mockRejectedValue(new Error("db down"));
        await expect(usageService.record({ userId: "u1", status: "ok" })).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining("db down"));
    });
});

describe("check", () => {
    it("lets a person with quota left through, asking about the last day and the last hour", async () => {
        usageRepository.latestOkSince.mockResolvedValue([minutesAgo(5)]);

        await expect(usageService.check("u1", settings, NOW)).resolves.toBeUndefined();

        expect(usageRepository.latestOkSince).toHaveBeenCalledWith("u1", new Date(NOW.getTime() - 24 * 3600000), 4);
        expect(usageRepository.latestOkSince).toHaveBeenCalledWith("u1", new Date(NOW.getTime() - 3600000), 2);
        expect(usageRepository.record).not.toHaveBeenCalled();
    });

    it("refuses over the hourly limit and says when the next slot frees: when the oldest counted request ages out", async () => {
        usageRepository.latestOkSince.mockImplementation(async (userId, since, limit) => (limit === 2 ? [minutesAgo(10), minutesAgo(40)] : []));

        const error = await usageService.check("u1", settings, NOW).catch((e) => e);

        expect(error.status).toBe(429);
        expect(error.body).toEqual({ code: "COPILOT_RATE_LIMITED", scope: "hour", limit: 2, retryAfterSeconds: 20 * 60 });
        expect(usageRepository.record).toHaveBeenCalledWith({ userId: "u1", status: "rate_limited", code: "hour" });
    });

    it("refuses over the daily limit", async () => {
        usageRepository.latestOkSince.mockImplementation(async (userId, since, limit) => (limit === 4 ? [1, 2, 3, 4].map((n) => minutesAgo(n * 100)) : []));

        const error = await usageService.check("u1", settings, NOW).catch((e) => e);

        expect(error.body).toMatchObject({ scope: "day", limit: 4 });
        expect(error.body.retryAfterSeconds).toBe(24 * 3600 - 400 * 60);
    });

    it("when both limits are used up, tells the longer wait", async () => {
        usageRepository.latestOkSince.mockImplementation(async (userId, since, limit) =>
            limit === 4 ? [1, 2, 3, 4].map((n) => minutesAgo(n)) : [minutesAgo(1), minutesAgo(2)],
        );

        const error = await usageService.check("u1", settings, NOW).catch((e) => e);

        expect(error.body.scope).toBe("day");
        expect(error.body.retryAfterSeconds).toBeGreaterThan(3600);
    });

    it("never says to wait less than a second", async () => {
        usageRepository.latestOkSince.mockImplementation(async (userId, since, limit) => (limit === 2 ? [NOW, new Date(NOW.getTime() - 3600000)] : []));
        const error = await usageService.check("u1", settings, NOW).catch((e) => e);
        expect(error.body.retryAfterSeconds).toBe(1);
    });

    it("uses the current time when none is given", async () => {
        usageRepository.latestOkSince.mockResolvedValue([]);
        await usageService.check("u1", settings);
        expect(usageRepository.latestOkSince.mock.calls[0][1]).toBeInstanceOf(Date);
    });
});
