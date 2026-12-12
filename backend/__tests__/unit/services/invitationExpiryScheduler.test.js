import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ expireDue: vi.fn(), env: { reminders: { enabled: true, intervalSeconds: 60 } } }));
vi.mock("../../../src/services/tripInvitationService.js", () => ({ default: { expireDue: mocks.expireDue } }));
vi.mock("../../../src/config/env.js", () => ({ default: mocks.env }));

const { tick, startInvitationExpiryScheduler, stopInvitationExpiryScheduler } = await import("../../../src/services/invitationExpiryScheduler.js");

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.env.reminders = { enabled: true, intervalSeconds: 60 };
});
afterEach(() => {
    stopInvitationExpiryScheduler();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("invitation expiry scheduler", () => {
    it("expires the due invitations every interval", async () => {
        mocks.expireDue.mockResolvedValue(0);
        expect(startInvitationExpiryScheduler()).toBe(true);
        await vi.advanceTimersByTimeAsync(180000);
        expect(mocks.expireDue).toHaveBeenCalledTimes(3);
    });

    it("starts once, can be stopped and respects the off switch", async () => {
        mocks.expireDue.mockResolvedValue(0);
        expect(startInvitationExpiryScheduler()).toBe(true);
        expect(startInvitationExpiryScheduler()).toBe(false);
        stopInvitationExpiryScheduler();
        await vi.advanceTimersByTimeAsync(120000);
        expect(mocks.expireDue).not.toHaveBeenCalled();
        mocks.env.reminders.enabled = false;
        expect(startInvitationExpiryScheduler()).toBe(false);
    });

    it("logs how many expired, survives an error and never overlaps a running pass", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.expireDue.mockResolvedValueOnce(2);
        await expect(tick()).resolves.toBe(2);
        expect(log).toHaveBeenCalledWith(expect.stringContaining("2 invitation"));

        mocks.expireDue.mockRejectedValueOnce(new Error("db"));
        await expect(tick()).resolves.toBe(0);
        expect(error).toHaveBeenCalledWith(expect.stringContaining("db"));

        let release;
        mocks.expireDue.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
        const first = tick();
        await expect(tick()).resolves.toBe(0);
        expect(mocks.expireDue).toHaveBeenCalledTimes(3);
        release(0);
        await first;
    });
});
