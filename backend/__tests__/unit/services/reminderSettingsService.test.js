import { beforeEach, describe, expect, it, vi } from "vitest";
import reminderSettingsService, { DEFAULT_SETTINGS, MAX_DAYS_BEFORE, present } from "../../../src/services/reminderSettingsService.js";
import userRepository from "../../../src/repositories/userRepository.js";

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));

const USER = "64b000000000000000000001";
beforeEach(() => vi.resetAllMocks());

describe("defaults", () => {
    it("reminders are on for an account that never set anything", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        const res = await reminderSettingsService.get(USER);
        expect(res.configured).toBe(false);
        expect(res.maxDaysBefore).toBe(MAX_DAYS_BEFORE);
        expect(res.settings).toEqual({
            timezone: DEFAULT_SETTINGS.timezone,
            tripTime: "08:00",
            tripStart: { enabled: true, daysBefore: 3 },
            tripEnd: { enabled: true, daysBefore: 1 },
            daily: { enabled: true, time: "20:00" },
        });
    });

    it("completes a partly stored value and ignores corrupted fields", () => {
        const stored = { timezone: "Nope/Zone", tripTime: "25:00", tripStart: { enabled: false, daysBefore: 99 }, tripEnd: { daysBefore: 5 }, daily: { time: "21:30" } };
        expect(present(stored)).toEqual({
            timezone: DEFAULT_SETTINGS.timezone,
            tripTime: "08:00",
            tripStart: { enabled: false, daysBefore: 3 },
            tripEnd: { enabled: true, daysBefore: 5 },
            daily: { enabled: true, time: "21:30" },
        });
    });

    it("answers 404 for an unknown account", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(reminderSettingsService.get(USER)).rejects.toMatchObject({ status: 404 });
        await expect(reminderSettingsService.save(USER, { tripTime: "09:00" })).rejects.toMatchObject({ status: 404 });
    });
});

describe("save", () => {
    it("changes only what was sent and keeps the rest", async () => {
        userRepository.findById.mockResolvedValue({ reminderSettings: { timezone: "Asia/Tokyo", tripStart: { enabled: true, daysBefore: 2 } } });
        const res = await reminderSettingsService.save(USER, { tripStart: { daysBefore: 7 }, daily: { enabled: false } });
        expect(res.settings.tripStart).toEqual({ enabled: true, daysBefore: 7 });
        expect(res.settings.daily).toEqual({ enabled: false, time: "20:00" });
        expect(res.settings.timezone).toBe("Asia/Tokyo");
        expect(res.configured).toBe(true);
        expect(userRepository.updateById).toHaveBeenCalledWith(USER, { reminderSettings: res.settings });
    });

    it("turns each reminder off and on", async () => {
        for (const key of ["tripStart", "tripEnd", "daily"]) {
            userRepository.findById.mockResolvedValue({ _id: USER });
            const off = await reminderSettingsService.save(USER, { [key]: { enabled: false } });
            expect(off.settings[key].enabled).toBe(false);
            userRepository.findById.mockResolvedValue({ reminderSettings: off.settings });
            expect((await reminderSettingsService.save(USER, { [key]: { enabled: true } })).settings[key].enabled).toBe(true);
        }
    });

    it("sets the time zone and the trip reminder time", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        const res = await reminderSettingsService.save(USER, { timezone: "America/New_York", tripTime: "06:45", daily: { time: "22:00" } });
        expect(res.settings).toMatchObject({ timezone: "America/New_York", tripTime: "06:45", daily: { enabled: true, time: "22:00" } });
    });

    it("accepts the edges: 0 and 14 days before", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        expect((await reminderSettingsService.save(USER, { tripStart: { daysBefore: 0 }, tripEnd: { daysBefore: 14 } })).settings).toMatchObject({
            tripStart: { daysBefore: 0 },
            tripEnd: { daysBefore: 14 },
        });
    });

    it.each([
        ["nothing", {}],
        ["an array", []],
        ["null", null],
        ["an unknown setting", { sms: true }],
        ["a bad time zone", { timezone: "Mars/Base" }],
        ["a time zone that is not text", { timezone: 3 }],
        ["a bad trip time", { tripTime: "8am" }],
        ["a section that is not an object", { tripStart: true }],
        ["an empty section", { tripEnd: {} }],
        ["an unknown field", { tripStart: { color: "red" } }],
        ["a non boolean enabled", { daily: { enabled: "yes" } }],
        ["days before below 0", { tripStart: { daysBefore: -1 } }],
        ["days before above 14", { tripEnd: { daysBefore: 15 } }],
        ["days before that is not whole", { tripStart: { daysBefore: 1.5 } }],
        ["days before as text", { tripStart: { daysBefore: "2" } }],
        ["a bad daily time", { daily: { time: "24:00" } }],
    ])("refuses %s with 400 and writes nothing", async (_name, body) => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        await expect(reminderSettingsService.save(USER, body)).rejects.toMatchObject({ status: 400 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("does not let a prototype key through", () => {
        expect(() => reminderSettingsService.validate(JSON.parse('{"__proto__": {"x": 1}}'))).toThrow();
        expect(() => reminderSettingsService.validate(JSON.parse('{"tripStart": {"__proto__": 1, "toString": 1}}'))).toThrow();
        expect(() => reminderSettingsService.validate(JSON.parse('{"constructor": {"enabled": true}}'))).toThrow();
    });
});
