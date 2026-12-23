// AI-008: what an admin sees of the Travel Copilot is made of counts only.
import { beforeEach, describe, expect, it, vi } from "vitest";
import adminService, { PERIODS } from "../../../src/services/travelAssistantAdminService.js";
import adminRepository from "../../../src/repositories/adminRepository.js";
import conversationRepository from "../../../src/repositories/travelConversationRepository.js";
import messageRepository from "../../../src/repositories/travelMessageRepository.js";
import usageRepository from "../../../src/repositories/travelAssistantUsageRepository.js";
import settingsService from "../../../src/services/travelAssistantSettingsService.js";

vi.mock("../../../src/repositories/adminRepository.js", () => ({ default: { findUsersByIds: vi.fn() } }));
vi.mock("../../../src/repositories/travelConversationRepository.js", () => ({ default: { countAll: vi.fn() } }));
vi.mock("../../../src/repositories/travelMessageRepository.js", () => ({ default: { countAll: vi.fn() } }));
vi.mock("../../../src/repositories/travelAssistantUsageRepository.js", () => ({
    default: { countByStatus: vi.fn(), countByDay: vi.fn(), countFailures: vi.fn(), topUsers: vi.fn(), distinctUsers: vi.fn() },
}));
vi.mock("../../../src/services/travelAssistantSettingsService.js", () => ({
    default: { get: vi.fn() },
    configuredModels: () => ["model-a", "model-b"],
}));

const NOW = new Date("2026-12-20T15:30:00Z");
const settings = { enabled: true, hourlyLimit: 30, dailyLimit: 150, timeoutSeconds: 25, preferredModel: "", updatedAt: null, updatedBy: "" };

beforeEach(() => {
    vi.resetAllMocks();
    settingsService.get.mockResolvedValue(settings);
    usageRepository.countByStatus.mockResolvedValue([]);
    usageRepository.countByDay.mockResolvedValue([]);
    usageRepository.countFailures.mockResolvedValue([]);
    usageRepository.topUsers.mockResolvedValue([]);
    usageRepository.distinctUsers.mockResolvedValue([]);
    adminRepository.findUsersByIds.mockResolvedValue([]);
    conversationRepository.countAll.mockResolvedValue(0);
    messageRepository.countAll.mockResolvedValue(0);
});

describe("overview", () => {
    it("has honest empty numbers when nothing was used: no failure rate, no latency, a full empty chart", async () => {
        const result = await adminService.overview({}, NOW);

        expect(result.stats).toEqual({
            conversations: 0,
            messages: 0,
            activeUsers: 0,
            requests: { total: 0, ok: 0, failed: 0, rateLimited: 0 },
            failureRate: null,
            avgLatencyMs: null,
        });
        expect(result.daily).toHaveLength(14);
        expect(result.daily[13]).toEqual({ date: "2026-12-20T00:00:00.000Z", total: 0, ok: 0, failed: 0, rateLimited: 0 });
        expect(result.daily[0].date).toBe("2026-12-07T00:00:00.000Z");
        expect(result.period).toMatchObject({ days: 14, from: "2026-12-07T00:00:00.000Z", to: "2026-12-21T00:00:00.000Z", retentionDays: 90 });
        expect(result.failures).toEqual([]);
        expect(result.topUsers).toEqual([]);
    });

    it("reads the range from the first day to the end of today (UTC)", async () => {
        await adminService.overview({ days: "7" }, NOW);
        expect(usageRepository.countByStatus).toHaveBeenCalledWith(new Date("2026-12-14T00:00:00Z"), new Date("2026-12-21T00:00:00Z"));
    });

    it("adds the outcomes up: failed and blocked are failures, a refused quota is not", async () => {
        usageRepository.countByStatus.mockResolvedValue([
            { _id: "ok", count: 6, latency: 6000, timed: 4 },
            { _id: "failed", count: 3, latency: 90000, timed: 3 },
            { _id: "blocked", count: 1, latency: 500, timed: 1 },
            { _id: "rate_limited", count: 2, latency: 0, timed: 0 },
        ]);

        const { stats } = await adminService.overview({}, NOW);

        expect(stats.requests).toEqual({ total: 12, ok: 6, failed: 4, rateLimited: 2 });
        expect(stats.failureRate).toBe(0.4);
        // only answered requests are timed, and only the ones that were
        expect(stats.avgLatencyMs).toBe(1500);
    });

    it("has no latency when no answered request was timed", async () => {
        usageRepository.countByStatus.mockResolvedValue([{ _id: "ok", count: 2, latency: 0, timed: 0 }]);
        expect((await adminService.overview({}, NOW)).stats.avgLatencyMs).toBeNull();
    });

    it("puts every request on its day with the right column", async () => {
        usageRepository.countByDay.mockResolvedValue([
            { _id: { day: "2026-12-20", status: "ok" }, count: 5 },
            { _id: { day: "2026-12-20", status: "failed" }, count: 1 },
            { _id: { day: "2026-12-20", status: "blocked" }, count: 2 },
            { _id: { day: "2026-12-20", status: "rate_limited" }, count: 4 },
            { _id: { day: "2026-12-19", status: "ok" }, count: 3 },
            { _id: { day: "2020-01-01", status: "ok" }, count: 9 },
        ]);

        const { daily } = await adminService.overview({}, NOW);

        expect(daily.at(-1)).toMatchObject({ total: 12, ok: 5, failed: 3, rateLimited: 4 });
        expect(daily.at(-2)).toMatchObject({ total: 3, ok: 3, failed: 0, rateLimited: 0 });
        expect(daily.reduce((sum, d) => sum + d.total, 0)).toBe(15);
    });

    it("names the heaviest users with their counts, and the reasons for failures", async () => {
        usageRepository.topUsers.mockResolvedValue([{ _id: "u1", requests: 40 }, { _id: "u2", requests: 12 }, { _id: "u3", requests: 1 }]);
        usageRepository.distinctUsers.mockResolvedValue(["u1", "u2", "u3"]);
        usageRepository.countFailures.mockResolvedValue([{ _id: "AI_TIMEOUT", count: 6 }]);
        adminRepository.findUsersByIds.mockResolvedValue([{ _id: "u1", fullname: "Bob" }, { _id: "u2", username: "amy" }]);

        const result = await adminService.overview({}, NOW);

        expect(adminRepository.findUsersByIds).toHaveBeenCalledWith(["u1", "u2", "u3"]);
        expect(result.topUsers).toEqual([
            { id: "u1", name: "Bob", requests: 40 },
            { id: "u2", name: "amy", requests: 12 },
            { id: "u3", name: "", requests: 1 },
        ]);
        expect(result.stats.activeUsers).toBe(3);
        expect(result.failures).toEqual([{ code: "AI_TIMEOUT", count: 6 }]);
    });

    it("describes the provider without its key, and says when it is not set up", async () => {
        const result = await adminService.overview({}, NOW);
        expect(result.provider).toEqual({ name: "Google Gemini", configured: true, models: ["model-a", "model-b"] });
        expect(JSON.stringify(result)).not.toContain("test-gemini-key");
        expect(result.settings).toBe(settings);
    });

    it("only offers 7, 14 or 30 days", async () => {
        expect(PERIODS).toEqual([7, 14, 30]);
        for (const days of ["5", "abc", "0", "31"]) {
            await expect(adminService.overview({ days }, NOW)).rejects.toMatchObject({ status: 400, body: { code: "INVALID_PERIOD" } });
        }
        await expect(adminService.overview({ days: "" }, NOW)).resolves.toMatchObject({ period: { days: 14 } });
        await expect(adminService.overview({ days: 30 }, NOW)).resolves.toMatchObject({ period: { days: 30 } });
    });

    it("uses the current time when none is given", async () => {
        expect((await adminService.overview()).daily).toHaveLength(14);
    });
});
