import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ expireDue: vi.fn(), env: { reminders: { enabled: true, intervalSeconds: 60 } } }));
vi.mock("../../../src/services/suspensionService.js", () => ({ default: { expireDue: mocks.expireDue } }));
vi.mock("../../../src/config/env.js", () => ({ default: mocks.env }));

const { tick, startSuspensionExpiryScheduler, stopSuspensionExpiryScheduler } = await import("../../../src/services/suspensionExpiryScheduler.js");

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.env.reminders = { enabled: true, intervalSeconds: 60 };
});
afterEach(() => {
    stopSuspensionExpiryScheduler();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("suspension expiry scheduler", () => {
    it("restores the due accounts every interval", async () => {
        mocks.expireDue.mockResolvedValue(0);
        expect(startSuspensionExpiryScheduler()).toBe(true);
        await vi.advanceTimersByTimeAsync(180000);
        expect(mocks.expireDue).toHaveBeenCalledTimes(3);
    });

    it("starts once, can be stopped and respects the off switch", async () => {
        mocks.expireDue.mockResolvedValue(0);
        expect(startSuspensionExpiryScheduler()).toBe(true);
        expect(startSuspensionExpiryScheduler()).toBe(false);
        stopSuspensionExpiryScheduler();
        await vi.advanceTimersByTimeAsync(120000);
        expect(mocks.expireDue).not.toHaveBeenCalled();
        mocks.env.reminders.enabled = false;
        expect(startSuspensionExpiryScheduler()).toBe(false);
    });

    it("logs how many were restored and survives an error", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.expireDue.mockResolvedValueOnce(2);
        await expect(tick()).resolves.toBe(2);
        expect(log).toHaveBeenCalledWith(expect.stringContaining("2 account"));

        mocks.expireDue.mockRejectedValueOnce(new Error("db"));
        await expect(tick()).resolves.toBe(0);
        expect(error).toHaveBeenCalledWith(expect.stringContaining("db"));
    });
});
