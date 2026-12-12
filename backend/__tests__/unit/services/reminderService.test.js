import { beforeEach, describe, expect, it, vi } from "vitest";
import reminderService from "../../../src/services/reminderService.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import tripDayRepository from "../../../src/repositories/tripDayRepository.js";
import challengeRepository from "../../../src/repositories/challengeRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";
import notificationRepository from "../../../src/repositories/notificationRepository.js";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findActiveStartingOrEndingBetween: vi.fn(), findActiveByIds: vi.fn() } }));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { findByDateBetween: vi.fn() } }));
vi.mock("../../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findActiveReminderTargets: vi.fn() } }));
vi.mock("../../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn() } }));

const USER = "64b000000000000000000001";
const TRIP = "64b0000000000000000000a1";
const DAY = "64b0000000000000000000d1";

// Trip 2026-12-20 .. 2026-12-24 in Da Lat; the user lives in Ho Chi Minh City (UTC+7) unless a test says otherwise
const trip = (extra = {}) => ({ _id: TRIP, userId: USER, nameTrip: "Đà Lạt", location: "Đà Lạt", startDate: new Date("2026-12-20T00:00:00Z"), endDate: new Date("2026-12-24T00:00:00Z"), ...extra });
const day = (ymd, extra = {}) => ({ _id: DAY, tripId: TRIP, day: 0, title: "Ngày 1", date: new Date(`${ymd}T00:00:00Z`), ...extra });
const user = (reminderSettings) => ({ _id: USER, reminderSettings });

// local Ho Chi Minh time -> the UTC moment
const hcm = (ymd, hhmm) => new Date(new Date(`${ymd}T${hhmm}:00Z`).getTime() - 7 * 3600000);

let trips;
let days;
let accounts;

const created = () => notificationRepository.createOnce.mock.calls.map(([n]) => n);
const types = () => created().map((n) => n.type);

beforeEach(() => {
    vi.resetAllMocks();
    trips = [trip()];
    days = [];
    accounts = [user({ timezone: "Asia/Ho_Chi_Minh" })];
    tripPlanRepository.findActiveStartingOrEndingBetween.mockImplementation(async () => trips);
    tripPlanRepository.findActiveByIds.mockImplementation(async (ids) => trips.filter((t) => ids.includes(String(t._id))));
    tripDayRepository.findByDateBetween.mockImplementation(async () => days);
    userRepository.findActiveReminderTargets.mockImplementation(async () => accounts);
    challengeRepository.findByTripDayId.mockResolvedValue([]);
    notificationRepository.createOnce.mockResolvedValue(true);
});

describe("trip start reminder", () => {
    it("is sent once the reminder time of the day `daysBefore` days earlier is reached (default 3 days, 08:00)", async () => {
        // 2026-12-17 07:59 local: too early
        expect(await reminderService.run(hcm("2026-12-17", "07:59"))).toBe(0);
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();

        // 08:00 local: due
        expect(await reminderService.run(hcm("2026-12-17", "08:00"))).toBe(1);
        expect(created()[0]).toMatchObject({
            userId: USER,
            tripId: TRIP,
            type: "trip_start",
            dedupeKey: `trip_start:${TRIP}:2026-12-20`,
            data: { tripName: "Đà Lạt", location: "Đà Lạt", startDate: "2026-12-20", endDate: "2026-12-24", daysBefore: 3 },
            notificationDate: new Date("2026-12-17T01:00:00Z"),
        });
    });

    it("keeps saying how many days are left, and still sends on the start day", async () => {
        await reminderService.run(hcm("2026-12-19", "09:00"));
        expect(created()[0].data.daysBefore).toBe(1);
        notificationRepository.createOnce.mockClear();
        await reminderService.run(hcm("2026-12-20", "09:00"));
        expect(created().find((n) => n.type === "trip_start").data.daysBefore).toBe(0);
    });

    it("is not sent after the start date has passed", async () => {
        await reminderService.run(hcm("2026-12-21", "09:00"));
        expect(types()).not.toContain("trip_start");
    });

    it("uses the configured number of days before and time", async () => {
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripTime: "18:30", tripStart: { enabled: true, daysBefore: 7 } })];
        expect(await reminderService.run(hcm("2026-12-13", "18:29"))).toBe(0);
        expect(await reminderService.run(hcm("2026-12-13", "18:30"))).toBe(1);
        expect(created()[0].dedupeKey).toBe(`trip_start:${TRIP}:2026-12-20`);
    });

    it("is not sent when it is turned off", async () => {
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripStart: { enabled: false } })];
        await reminderService.run(hcm("2026-12-18", "10:00"));
        expect(types()).not.toContain("trip_start");
    });
});

describe("trip end reminder", () => {
    it("is sent the day before the end date (default 1 day) at the reminder time", async () => {
        expect(await reminderService.run(hcm("2026-12-23", "07:00"))).toBe(0);
        expect(await reminderService.run(hcm("2026-12-23", "08:00"))).toBe(1);
        expect(created()[0]).toMatchObject({ type: "trip_end", dedupeKey: `trip_end:${TRIP}:2026-12-24`, data: { endDate: "2026-12-24", daysBefore: 1 } });
    });

    it("never fires before the trip has started, even with a large daysBefore", async () => {
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripEnd: { enabled: true, daysBefore: 14 }, tripStart: { enabled: false } })];
        await reminderService.run(hcm("2026-12-19", "09:00"));
        expect(types()).toEqual([]);
        await reminderService.run(hcm("2026-12-20", "09:00"));
        expect(types()).toEqual(["trip_end"]);
    });

    it("is not sent when it is turned off, or after the trip ended", async () => {
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripEnd: { enabled: false } })];
        await reminderService.run(hcm("2026-12-23", "09:00"));
        expect(types()).toEqual([]);
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh" })];
        await reminderService.run(hcm("2026-12-25", "09:00"));
        expect(types()).toEqual([]);
    });
});

describe("daily itinerary reminder", () => {
    beforeEach(() => {
        days = [day("2026-12-21", { day: 1, title: "Hồ Xuân Hương" })];
        challengeRepository.findByTripDayId.mockResolvedValue([{ nameLocation: "Hồ Xuân Hương" }, { nameLocation: "Chợ Đà Lạt" }, { nameLocation: undefined }]);
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripStart: { enabled: false }, tripEnd: { enabled: false } })];
    });

    it("tells the evening before what the next day holds, with its activities", async () => {
        expect(await reminderService.run(hcm("2026-12-20", "19:59"))).toBe(0);
        expect(await reminderService.run(hcm("2026-12-20", "20:00"))).toBe(1);
        expect(created()[0]).toMatchObject({
            type: "daily_itinerary",
            tripId: TRIP,
            tripDayId: DAY,
            dedupeKey: `daily_itinerary:${TRIP}:2026-12-21`,
            data: { tripName: "Đà Lạt", date: "2026-12-21", dayNumber: 2, title: "Hồ Xuân Hương", activities: ["Hồ Xuân Hương", "Chợ Đà Lạt"], activityCount: 3 },
            notificationDate: new Date("2026-12-20T13:00:00Z"),
        });
    });

    it("is not sent for a day other than tomorrow, or when the day has no plan", async () => {
        await reminderService.run(hcm("2026-12-21", "20:00")); // tomorrow = 22nd: no such day
        await reminderService.run(hcm("2026-12-19", "20:00")); // tomorrow = 20th
        expect(types()).toEqual([]);
    });

    it("is not sent when turned off, and uses the configured time", async () => {
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripStart: { enabled: false }, tripEnd: { enabled: false }, daily: { enabled: false } })];
        await reminderService.run(hcm("2026-12-20", "23:00"));
        expect(types()).toEqual([]);
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh", tripStart: { enabled: false }, tripEnd: { enabled: false }, daily: { enabled: true, time: "21:15" } })];
        expect(await reminderService.run(hcm("2026-12-20", "21:14"))).toBe(0);
        expect(await reminderService.run(hcm("2026-12-20", "21:15"))).toBe(1);
    });

    it("also catches a trip that is found through its days only (starts and ends outside the window)", async () => {
        trips = [trip({ startDate: new Date("2026-12-10T00:00:00Z"), endDate: new Date("2026-12-30T00:00:00Z") })];
        tripPlanRepository.findActiveStartingOrEndingBetween.mockResolvedValue([]);
        expect(await reminderService.run(hcm("2026-12-20", "20:30"))).toBe(1);
        expect(tripPlanRepository.findActiveByIds).toHaveBeenCalledWith([TRIP]);
    });
});

describe("time zones", () => {
    it("reads the reminder time in the OWNER's zone: the same moment is due in one zone and not in another", async () => {
        // 2026-12-17 01:00 UTC = 08:00 in Ho Chi Minh, but 17:00 on the 16th in Los Angeles
        const moment = new Date("2026-12-17T01:00:00Z");
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh" })];
        expect(await reminderService.run(moment)).toBe(1);

        notificationRepository.createOnce.mockClear();
        accounts = [user({ timezone: "America/Los_Angeles" })];
        expect(await reminderService.run(moment)).toBe(0);
        // Los Angeles reaches 08:00 on the 17th at 16:00 UTC
        expect(await reminderService.run(new Date("2026-12-17T16:00:00Z"))).toBe(1);
        expect(created()[0].notificationDate).toEqual(new Date("2026-12-17T16:00:00Z"));
    });

    it("uses the local DATE for the end of the window: still the start day in Los Angeles, already the next day in Tokyo", async () => {
        accounts = [user({ timezone: "Asia/Tokyo", tripEnd: { enabled: false } })];
        // 2026-12-20 16:00 UTC = 21 December 01:00 in Tokyo: the trip has started, reminder window closed
        expect(await reminderService.run(new Date("2026-12-20T16:00:00Z"))).toBe(0);
        accounts = [user({ timezone: "America/Los_Angeles", tripEnd: { enabled: false } })];
        // same moment = 20 December 08:00 in Los Angeles: start day, still sent
        expect(await reminderService.run(new Date("2026-12-20T16:00:00Z"))).toBe(1);
    });

    it("computes tomorrow in the user's zone, not the server's", async () => {
        days = [day("2026-12-21")];
        accounts = [user({ timezone: "Pacific/Auckland", tripStart: { enabled: false }, tripEnd: { enabled: false } })]; // UTC+13 in December
        // 2026-12-20 07:00 UTC = 20:00 on the 20th in Auckland -> tomorrow is the 21st
        expect(await reminderService.run(new Date("2026-12-20T07:00:00Z"))).toBe(1);
        notificationRepository.createOnce.mockClear();
        accounts = [user({ timezone: "UTC", tripStart: { enabled: false }, tripEnd: { enabled: false } })];
        // same moment in UTC is 07:00 on the 20th: before 20:00
        expect(await reminderService.run(new Date("2026-12-20T07:00:00Z"))).toBe(0);
    });

    it("falls back to the default zone when the stored one is invalid", async () => {
        accounts = [user({ timezone: "Mars/Base" })];
        expect(await reminderService.run(hcm("2026-12-17", "08:00"))).toBe(1);
    });
});

describe("no duplicates", () => {
    it("counts only the notifications that were really created", async () => {
        days = [day("2026-12-21")];
        trips = [trip({ startDate: new Date("2026-12-21T00:00:00Z"), endDate: new Date("2026-12-24T00:00:00Z") })];
        // at 20:00 on the 20th the start (3 days before is long past, still before start) and the daily reminder are due
        const at = hcm("2026-12-20", "20:00");
        expect(await reminderService.run(at)).toBe(2);
        expect(types().sort()).toEqual(["daily_itinerary", "trip_start"]);

        // the second pass finds them already stored: each createOnce answers false
        notificationRepository.createOnce.mockResolvedValue(false);
        expect(await reminderService.run(at)).toBe(0);
        expect(notificationRepository.createOnce).toHaveBeenCalledTimes(4);
    });

    it("always asks with the same key for the same event, however often it runs", async () => {
        await reminderService.run(hcm("2026-12-18", "09:00"));
        await reminderService.run(hcm("2026-12-18", "09:01"));
        await reminderService.run(hcm("2026-12-19", "09:00"));
        const keys = created().filter((n) => n.type === "trip_start").map((n) => n.dedupeKey);
        expect(new Set(keys).size).toBe(1);
    });

    it("sends a new reminder when the trip is moved to other dates", async () => {
        await reminderService.run(hcm("2026-12-18", "09:00"));
        trips = [trip({ startDate: new Date("2026-12-28T00:00:00Z"), endDate: new Date("2026-12-30T00:00:00Z") })];
        await reminderService.run(hcm("2026-12-26", "09:00"));
        const keys = created().filter((n) => n.type === "trip_start").map((n) => n.dedupeKey);
        expect(keys).toEqual([`trip_start:${TRIP}:2026-12-20`, `trip_start:${TRIP}:2026-12-28`]);
    });
});

describe("who gets reminders", () => {
    it("skips a trip whose owner is not active (deleted, suspended, not confirmed)", async () => {
        accounts = [];
        expect(await reminderService.run(hcm("2026-12-18", "09:00"))).toBe(0);
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });

    it("does nothing without trips", async () => {
        trips = [];
        expect(await reminderService.run(hcm("2026-12-18", "09:00"))).toBe(0);
        expect(userRepository.findActiveReminderTargets).not.toHaveBeenCalled();
    });

    it("reminds each owner by their own settings", async () => {
        const OTHER = "64b000000000000000000002";
        trips = [trip(), trip({ _id: "64b0000000000000000000a2", userId: OTHER })];
        accounts = [user({ timezone: "Asia/Ho_Chi_Minh" }), { _id: OTHER, reminderSettings: { timezone: "Asia/Ho_Chi_Minh", tripStart: { enabled: false } } }];
        await reminderService.run(hcm("2026-12-18", "09:00"));
        expect(created().map((n) => String(n.userId))).toEqual([USER]);
    });

    it("works with the defaults for an account without stored settings, and handles trips without dates", async () => {
        accounts = [{ _id: USER }];
        trips = [trip({ startDate: undefined, endDate: undefined })];
        expect(await reminderService.run(hcm("2026-12-18", "09:00"))).toBe(0);
        trips = [trip()];
        // default zone is Ho Chi Minh
        expect(await reminderService.run(hcm("2026-12-17", "08:00"))).toBe(1);
    });
});
