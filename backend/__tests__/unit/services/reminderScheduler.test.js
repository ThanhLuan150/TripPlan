import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ run: vi.fn(), env: { reminders: { enabled: true, intervalSeconds: 60 } } }));
vi.mock("../../../src/services/reminderService.js", () => ({ default: { run: mocks.run } }));
vi.mock("../../../src/config/env.js", () => ({ default: mocks.env }));

const { tick, startReminderScheduler, stopReminderScheduler } = await import("../../../src/services/reminderScheduler.js");

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.env.reminders = { enabled: true, intervalSeconds: 60 };
});
afterEach(() => {
    stopReminderScheduler();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("reminder scheduler", () => {
    it("runs the reminders every interval, with the current time", async () => {
        mocks.run.mockResolvedValue(0);
        expect(startReminderScheduler()).toBe(true);
        expect(mocks.run).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(60000);
        expect(mocks.run).toHaveBeenCalledTimes(1);
        expect(mocks.run.mock.calls[0][0]).toBeInstanceOf(Date);
        await vi.advanceTimersByTimeAsync(120000);
        expect(mocks.run).toHaveBeenCalledTimes(3);
    });

    it("starts only once, and can be stopped", async () => {
        mocks.run.mockResolvedValue(0);
        expect(startReminderScheduler()).toBe(true);
        expect(startReminderScheduler()).toBe(false);
        stopReminderScheduler();
        await vi.advanceTimersByTimeAsync(180000);
        expect(mocks.run).not.toHaveBeenCalled();
    });

    it("does not start when turned off (REMINDER_SCHEDULER=off)", () => {
        mocks.env.reminders.enabled = false;
        expect(startReminderScheduler()).toBe(false);
    });

    it("logs how many notifications it created", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        mocks.run.mockResolvedValue(2);
        await tick();
        expect(log).toHaveBeenCalledWith("[reminders] 2 new notification(s)");
        mocks.run.mockResolvedValue(0);
        await tick();
        expect(log).toHaveBeenCalledTimes(1);
    });

    it("survives a failing pass and tries again at the next one", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.run.mockRejectedValueOnce(new Error("db down")).mockRejectedValueOnce("plain").mockResolvedValue(0);
        await tick();
        await tick();
        await tick();
        expect(error).toHaveBeenCalledWith("[reminders] db down");
        expect(error).toHaveBeenCalledWith("[reminders] plain");
        expect(mocks.run).toHaveBeenCalledTimes(3);
    });

    it("never overlaps two passes", async () => {
        let finish;
        mocks.run.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
        const first = tick();
        await tick(); // skipped: the first is still running
        expect(mocks.run).toHaveBeenCalledTimes(1);
        finish(0);
        await first;
        mocks.run.mockResolvedValue(0);
        await tick();
        expect(mocks.run).toHaveBeenCalledTimes(2);
    });
});
