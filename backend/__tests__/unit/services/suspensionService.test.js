import { beforeEach, describe, expect, it, vi } from "vitest";
import suspensionService, { MAX_DAYS } from "../../../src/services/suspensionService.js";
import userRepository from "../../../src/repositories/userRepository.js";
import suspensionRepository from "../../../src/repositories/suspensionRepository.js";
import activityLogService from "../../../src/services/activityLogService.js";

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { updateById: vi.fn() } }));
vi.mock("../../../src/repositories/suspensionRepository.js", () => ({ default: { create: vi.fn(), listByUser: vi.fn(), findDue: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const DAY = 86_400_000;
const suspended = (extra = {}) => ({ _id: "u1", username: "traveler", isActive: "suspended", suspendReason: "Spam", suspendedUntil: new Date(Date.now() - 1000), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.updateById.mockImplementation(async (id, update) => ({ _id: id, username: "traveler", ...update }));
    suspensionRepository.create.mockResolvedValue({});
});

describe("parseDays", () => {
    it.each([[undefined], [null], [""], ["indefinite"]])("%j means indefinite", (value) => {
        expect(suspensionService.parseDays(value)).toBeNull();
    });

    it("accepts whole days, also as a string", () => {
        expect(suspensionService.parseDays(7)).toBe(7);
        expect(suspensionService.parseDays("30")).toBe(30);
        expect(suspensionService.parseDays(MAX_DAYS)).toBe(MAX_DAYS);
    });

    it.each([[0], [-1], [2.5], ["x"], [MAX_DAYS + 1], [NaN]])("refuses %j", (value) => {
        expect(() => suspensionService.parseDays(value)).toThrowError(expect.objectContaining({ status: 400 }));
    });
});

describe("suspensionUpdate", () => {
    it("sets the end date from the length, the author and ends the sessions", () => {
        const now = new Date("2026-12-01T00:00:00Z");
        const update = suspensionService.suspensionUpdate({ username: "boss" }, { reason: "  Spam  ", days: 3 }, now);

        expect(update).toEqual({
            isActive: "suspended",
            suspendReason: "Spam",
            suspendedAt: now,
            suspendedUntil: new Date(now.getTime() + 3 * DAY),
            suspendedBy: "boss",
            refreshToken: "",
        });
    });

    it("has no end date without a length, requires a reason and cuts it to 500 characters", () => {
        expect(suspensionService.suspensionUpdate({ username: "boss" }, { reason: "abc", days: null }).suspendedUntil).toBeNull();
        expect(() => suspensionService.suspensionUpdate({ username: "boss" }, { reason: " a ", days: null })).toThrowError(expect.objectContaining({ status: 400 }));
        expect(suspensionService.suspensionUpdate({ username: "boss" }, { reason: "x".repeat(900) }).suspendReason).toHaveLength(500);
    });
});

describe("expireIfDue", () => {
    it("restores an account whose end date passed, with a history row by the system and a log entry", async () => {
        const result = await suspensionService.expireIfDue(suspended());

        expect(userRepository.updateById).toHaveBeenCalledWith("u1", expect.objectContaining({ isActive: "active", suspendReason: "", suspendedAt: null, suspendedUntil: null }));
        expect(result.isActive).toBe("active");
        expect(suspensionRepository.create).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", kind: "expire", actorName: "system", reason: "Spam" }));
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "expireSuspension", actorName: "system" }));
    });

    it.each([
        ["still running", suspended({ suspendedUntil: new Date(Date.now() + DAY) })],
        ["indefinite", suspended({ suspendedUntil: null })],
        ["an active account", { _id: "u1", isActive: "active" }],
    ])("leaves %s alone", async (_label, user) => {
        expect(await suspensionService.expireIfDue(user)).toBe(user);
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });
});

describe("expireDue", () => {
    it("restores every due account and counts them", async () => {
        suspensionRepository.findDue.mockResolvedValue([suspended(), suspended({ _id: "u2" })]);

        expect(await suspensionService.expireDue(new Date())).toBe(2);
        expect(userRepository.updateById).toHaveBeenCalledTimes(2);
        expect(suspensionRepository.create).toHaveBeenCalledTimes(2);
    });

    it("does nothing when nobody is due", async () => {
        suspensionRepository.findDue.mockResolvedValue([]);
        expect(await suspensionService.expireDue()).toBe(0);
    });
});

describe("history and notice", () => {
    it("shapes the rows for the admin", async () => {
        suspensionRepository.listByUser.mockResolvedValue([{ _id: "h1", kind: "suspend", reason: "Spam", until: new Date("2027-01-01"), days: 5, actorName: "boss", createdAt: new Date("2026-12-27") }]);

        expect(await suspensionService.history("u1")).toEqual([
            { id: "h1", kind: "suspend", reason: "Spam", until: new Date("2027-01-01"), days: 5, actor: "boss", at: new Date("2026-12-27") },
        ]);
    });

    it("the notice for the user carries the code, the reason and the end date", () => {
        expect(suspensionService.notice(suspended({ suspendedUntil: null }))).toEqual({ code: "ACCOUNT_SUSPENDED", reason: "Spam", until: null, suspendedAt: null });
    });
});
