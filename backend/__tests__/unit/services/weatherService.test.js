import { beforeEach, describe, expect, it, vi } from "vitest";
import service from "../../../src/services/weatherService.js";
import weatherCacheRepository from "../../../src/repositories/weatherCacheRepository.js";
import tripDayRepository from "../../../src/repositories/tripDayRepository.js";
import challengeRepository from "../../../src/repositories/challengeRepository.js";
import weatherProvider from "../../../src/services/weatherProvider.js";
import { getLocationFromNameLocation } from "../../../src/utils/geocode.js";
import HttpError from "../../../src/utils/HttpError.js";

vi.mock("../../../src/repositories/weatherCacheRepository.js", () => ({ default: { findFresh: vi.fn(), save: vi.fn(), countByKind: vi.fn(), removeAll: vi.fn() } }));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../../src/services/weatherProvider.js", () => ({
    PROVIDER: { name: "Open-Meteo", url: "https://open-meteo.com/" },
    default: { fetchForecast: vi.fn(), providerState: vi.fn(), resetProviderState: vi.fn() },
}));
vi.mock("../../../src/utils/geocode.js", () => ({ getLocationFromNameLocation: vi.fn() }));

const NOW = new Date("2026-12-16T03:00:00Z"); // 10:00 on 16 December in Vietnam
const D1 = "64b0000000000000000000d1";
const D2 = "64b0000000000000000000d2";
const D3 = "64b0000000000000000000d3";
const D4 = "64b0000000000000000000d4";
const trip = { _id: "t1", nameTrip: "Đà Lạt", location: "Lâm Đồng", startDate: new Date("2026-12-18T00:00:00Z") };

// 16 days from 2026-12-16 to 2026-12-31 at the destination
const forecastDays = () =>
    Array.from({ length: 16 }, (_, i) => ({
        date: new Date(Date.parse("2026-12-16T00:00:00Z") + i * 86_400_000).toISOString().slice(0, 10),
        weatherCode: 1, tempMin: 16, tempMax: 26, precipProbability: 10, precipSum: 0, windMax: 12,
    }));
const rainy = (date) => forecastDays().map((d) => (d.date === date ? { ...d, weatherCode: 63, precipProbability: 85, precipSum: 14 } : d));

const dayDocs = [
    { _id: D1, day: 1, title: "Ngày 1", date: new Date("2026-12-17T00:00:00Z") },
    { _id: D2, day: 2, title: "Ngày 2", date: new Date("2026-12-20T00:00:00Z") },
    { _id: D3, day: 3, title: "Ngày 3", date: new Date("2027-01-05T00:00:00Z") },
    { _id: D4, day: 4, title: "Ngày 4", date: new Date("2026-12-10T00:00:00Z") },
];
const places = {
    [D1]: [{ _id: "c1", nameLocation: "Hồ Xuân Hương", latitude: "11.94", longitude: "108.44" }, { _id: "c2", nameLocation: "Chưa có vị trí" }],
    [D2]: [{ _id: "c3", nameLocation: "Langbiang", latitude: "12.04", longitude: "108.44" }],
    [D3]: [], [D4]: [],
};

let cache;
const useCache = () => {
    cache = new Map();
    weatherCacheRepository.findFresh.mockImplementation(async (key) => cache.get(key) ?? null);
    weatherCacheRepository.save.mockImplementation(async (key, kind, data, expiresAt, fetchedAt = new Date()) => {
        cache.set(key, { key, kind, data, expiresAt, fetchedAt });
    });
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    useCache();
    tripDayRepository.findByTripId.mockResolvedValue(dayDocs);
    challengeRepository.findByTripDayId.mockImplementation(async (id) => places[id] ?? []);
    getLocationFromNameLocation.mockResolvedValue({ latitude: 11.9404, longitude: 108.4583 });
    weatherProvider.fetchForecast.mockImplementation(async () => ({ timezone: "Asia/Ho_Chi_Minh", days: forecastDays() }));
    weatherProvider.providerState.mockReturnValue({ blockedUntil: null });
});

describe("getTripWeather", () => {
    it("gives each day its forecast, or says why it has none: past, beyond the provider's range", async () => {
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", days: rainy("2026-12-17") });

        const weather = await service.getTripWeather(trip, NOW);

        expect(weather).toMatchObject({
            available: true,
            reason: null,
            provider: { name: "Open-Meteo" },
            today: "2026-12-16",
            range: { from: "2026-12-16", to: "2026-12-31" },
            maxDays: 16,
            location: { name: "Lâm Đồng", latitude: 11.94, longitude: 108.46, timezone: "Asia/Ho_Chi_Minh" },
            warningDays: 1,
        });
        const [d1, d2, d3, d4] = weather.days;
        expect(d1).toMatchObject({ dayId: D1, day: 1, date: "2026-12-17", status: "forecast", forecast: { condition: "rain", tempMin: 16, tempMax: 26, precipProbability: 85 }, warning: { level: "caution", reasons: ["rain"] } });
        expect(d2).toMatchObject({ date: "2026-12-20", status: "forecast", warning: null, forecast: { condition: "mostly_clear" } });
        // 5 January is 20 days away: no forecast yet, and when it should appear (the window is 16 days: 15 days ahead)
        expect(d3).toMatchObject({ date: "2027-01-05", status: "beyond_range", forecast: null, warning: null, availableFrom: "2026-12-21" });
        expect(d4).toMatchObject({ date: "2026-12-10", status: "past", forecast: null, availableFrom: null });
    });

    it("counts a day without its own date from the first day of the trip", async () => {
        tripDayRepository.findByTripId.mockResolvedValue([{ _id: D1, day: 2, title: "Ngày 2" }, { _id: D2, day: 1 }]);
        const weather = await service.getTripWeather({ ...trip, startDate: new Date("2026-12-18T00:00:00Z") }, NOW);
        expect(weather.days.map((d) => d.date)).toEqual(["2026-12-19", "2026-12-18"]);
        expect(weather.days[0].status).toBe("forecast");

        const noDate = await service.getTripWeather({ ...trip, startDate: undefined }, NOW);
        expect(noDate.days.map((d) => d.status)).toEqual(["no_date", "no_date"]);
        expect(noDate.days[0].date).toBeNull();
    });

    it("works out 'today' in the time zone of the destination, not of the server", async () => {
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Pacific/Auckland", days: forecastDays() });
        // 03:00 UTC on 16 December is 16:00 in Auckland the same day, but 20:00 UTC the day before is already the 16th there
        const weather = await service.getTripWeather(trip, new Date("2026-12-15T20:00:00Z"));
        expect(weather.today).toBe("2026-12-16");
        expect(weather.location.timezone).toBe("Pacific/Auckland");
        // an unknown time zone from the provider falls back to UTC
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Mars/Olympus", days: forecastDays() });
        cache.clear();
        expect((await service.getTripWeather(trip, NOW)).location.timezone).toBe("UTC");
    });

    it("asks the provider once and serves the stored forecast until it expires (rounded to 2 decimals)", async () => {
        await service.getTripWeather(trip, NOW);
        await service.getTripWeather(trip, NOW);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(1);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledWith({ latitude: 11.94, longitude: 108.46 });
        const [key, kind, data, expiresAt, fetchedAt] = weatherCacheRepository.save.mock.calls.find((call) => call[1] === "forecast");
        expect(key).toBe("forecast:11.94,108.46");
        expect(kind).toBe("forecast");
        expect(data.days).toHaveLength(16);
        expect(expiresAt.getTime() - fetchedAt.getTime()).toBe(60 * 60 * 1000); // WEATHER_CACHE_MINUTES

        // the stored forecast is gone (expired): the provider is asked again, the old data is not reused
        cache.delete(key);
        await service.getTripWeather(trip, NOW);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(2);
    });

    it("shares one provider call between requests that arrive together", async () => {
        let release;
        weatherProvider.fetchForecast.mockImplementation(() => new Promise((resolve) => { release = () => resolve({ timezone: "Asia/Ho_Chi_Minh", days: forecastDays() }); }));
        const first = service.getTripWeather(trip, NOW);
        const second = service.getTripWeather(trip, NOW);
        await vi.waitFor(() => expect(release).toBeTypeOf("function"));
        release();
        await Promise.all([first, second]);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(1);
    });

    it("finds the destination once and remembers it for 30 days", async () => {
        await service.getTripWeather(trip, NOW);
        await service.getTripWeather(trip, NOW);
        expect(getLocationFromNameLocation).toHaveBeenCalledTimes(1);
        expect(getLocationFromNameLocation).toHaveBeenCalledWith("Lâm Đồng", "", true);
        const geo = weatherCacheRepository.save.mock.calls.find((call) => call[1] === "geo");
        expect(geo[0]).toBe("geo:lâm đồng");
        expect(geo[2]).toEqual({ latitude: 11.9404, longitude: 108.4583 });
        expect(geo[3].getTime() - Date.now()).toBeGreaterThan(29 * 86_400_000);
    });

    it("uses the middle of the places of the trip when the destination name finds nothing, else says it is unavailable", async () => {
        getLocationFromNameLocation.mockResolvedValue(undefined);
        const weather = await service.getTripWeather(trip, NOW);
        expect(weather.available).toBe(true);
        expect(weather.location).toMatchObject({ latitude: 11.99, longitude: 108.44 });
        expect(weatherCacheRepository.save.mock.calls.some((call) => call[1] === "geo")).toBe(false); // a guess is not remembered

        challengeRepository.findByTripDayId.mockResolvedValue([{ _id: "c9", nameLocation: "x", latitude: "abc", longitude: "" }]);
        const none = await service.getTripWeather(trip, NOW);
        expect(none).toMatchObject({ available: false, reason: "NO_LOCATION", location: null, range: null, warningDays: 0 });
        expect(none.days).toHaveLength(4);
        expect(none.days[0]).toMatchObject({ status: "unavailable", forecast: null });
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(1); // nothing was asked for the second try
    });

    it("does not look for a place when the trip has no destination name, and survives a failing geocoder", async () => {
        getLocationFromNameLocation.mockRejectedValue(new Error("down"));
        const weather = await service.getTripWeather({ ...trip, location: "  " }, NOW);
        expect(getLocationFromNameLocation).not.toHaveBeenCalled();
        expect(weather.location.name).toBe("");
        const abroad = await service.getTripWeather({ ...trip, location: "Tokyo" }, NOW);
        expect(getLocationFromNameLocation).toHaveBeenCalledWith("Tokyo", "", false);
        expect(abroad.available).toBe(true);
    });

    it("passes on the errors of the provider instead of making data up", async () => {
        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "busy", { code: "WEATHER_RATE_LIMITED" }));
        await expect(service.getTripWeather(trip, NOW)).rejects.toMatchObject({ status: 503, body: { code: "WEATHER_RATE_LIMITED" } });
        expect(weatherCacheRepository.save.mock.calls.some((call) => call[1] === "forecast")).toBe(false);
    });
});

describe("getDayWeather", () => {
    it("adds the forecast of each place at its own coordinates, and says when a place has none", async () => {
        weatherProvider.fetchForecast.mockImplementation(async ({ latitude }) => ({ timezone: "Asia/Ho_Chi_Minh", days: latitude === 11.94 ? forecastDays() : rainy("2026-12-17") }));
        places[D1] = [{ _id: "c1", nameLocation: "Hồ Xuân Hương", latitude: "11.94", longitude: "108.44" }, { _id: "c2", nameLocation: "Thác", latitude: "12.50", longitude: "108.90" }, { _id: "c3", nameLocation: "Chưa có vị trí" }];

        const result = await service.getDayWeather(trip, D1, NOW);

        expect(result.day).toMatchObject({ dayId: D1, status: "forecast" });
        expect(result.places).toHaveLength(3);
        expect(result.places[0]).toMatchObject({ challengeId: "c1", name: "Hồ Xuân Hương", latitude: 11.94, longitude: 108.44, status: "forecast", warning: null });
        expect(result.places[1]).toMatchObject({ status: "forecast", warning: { reasons: ["rain"] } });
        expect(result.places[2]).toMatchObject({ status: "no_location", forecast: null, latitude: null });
        expect(result.range).toEqual({ from: "2026-12-16", to: "2026-12-31" });
    });

    it("places of a day outside the range have no forecast either, and places close together share one call", async () => {
        places[D3] = [{ _id: "c4", nameLocation: "A", latitude: "11.94", longitude: "108.44" }, { _id: "c5", nameLocation: "B", latitude: "11.941", longitude: "108.441" }];
        const result = await service.getDayWeather(trip, D3, NOW);
        expect(result.places.map((p) => p.status)).toEqual(["beyond_range", "beyond_range"]);
        expect(result.places[0].availableFrom).toBe("2026-12-21");
        // the destination (11.94, 108.46) and the two places (11.94, 108.44) -> two points, so two calls
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(2);
    });

    it("has no place forecast when the destination is unknown, and refuses a day of another trip", async () => {
        getLocationFromNameLocation.mockResolvedValue(undefined);
        challengeRepository.findByTripDayId.mockResolvedValue([{ _id: "c1", nameLocation: "x" }]);
        const result = await service.getDayWeather(trip, D1, NOW);
        expect(result).toMatchObject({ available: false, reason: "NO_LOCATION" });
        expect(result.places[0].status).toBe("no_location");

        for (const dayId of ["64b0000000000000000000ff", "nope", undefined]) {
            await expect(service.getDayWeather(trip, dayId, NOW)).rejects.toMatchObject({ status: 404, body: { code: "DAY_NOT_FOUND" } });
        }
    });
});

describe("promptContext (AI)", () => {
    it("lists only the days that have a forecast, marks the unfavourable ones and the day to change, and tells the AI the rules", async () => {
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", days: rainy("2026-12-17") });

        const text = await service.promptContext(trip, D1);

        expect(text).toContain("day 1 (2026-12-17) <- the day to change: rain, 16-26°C, chance of rain 85%, rain 14 mm; UNFAVOURABLE (rain)");
        expect(text).toContain("day 2 (2026-12-20): mostly clear, 16-26°C, chance of rain 10%, rain 0 mm; favourable");
        expect(text).not.toContain("day 3"); // beyond the range: nothing is invented
        expect(text).not.toContain("day 4");
        expect(text).toContain("INDOOR");
        expect(text).toContain("do not assume");
        expect(text).toContain("the user decides");
    });

    it("is empty when there is no forecast to give, or the weather cannot be had (the AI works as before)", async () => {
        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "down", { code: "WEATHER_UNAVAILABLE" }));
        await expect(service.promptContext(trip)).resolves.toBe("");

        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", days: forecastDays() });
        tripDayRepository.findByTripId.mockResolvedValue([dayDocs[2], dayDocs[3]]);
        await expect(service.promptContext(trip)).resolves.toBe("");

        getLocationFromNameLocation.mockResolvedValue(undefined);
        challengeRepository.findByTripDayId.mockResolvedValue([]);
        await expect(service.promptContext(trip)).resolves.toBe("");
    });
});

describe("adjustmentFor", () => {
    it("is indoor on a wet day, outdoor on a good day, balanced in between", async () => {
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", days: rainy("2026-12-17") });
        await expect(service.adjustmentFor(trip, D1, NOW)).resolves.toMatchObject({ mode: "indoor", wet: true, day: { dayId: D1 }, provider: { name: "Open-Meteo" } });
        await expect(service.adjustmentFor(trip, D2, NOW)).resolves.toMatchObject({ mode: "outdoor", wet: false });

        cache.clear();
        weatherProvider.fetchForecast.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", days: forecastDays().map((d) => ({ ...d, weatherCode: 51, precipProbability: 40 })) });
        await expect(service.adjustmentFor(trip, D2, NOW)).resolves.toMatchObject({ mode: "balanced" });
    });

    it("refuses with 409 when the day has no forecast (beyond the range, in the past, unknown day)", async () => {
        await expect(service.adjustmentFor(trip, D3, NOW)).rejects.toMatchObject({ status: 409, body: { code: "WEATHER_NOT_AVAILABLE", status: "beyond_range", availableFrom: "2026-12-21" } });
        await expect(service.adjustmentFor(trip, D4, NOW)).rejects.toMatchObject({ status: 409, body: { code: "WEATHER_NOT_AVAILABLE", status: "past" } });
        await expect(service.adjustmentFor(trip, "64b0000000000000000000ff", NOW)).rejects.toMatchObject({ status: 409, body: { status: "unavailable" } });
    });
});

describe("admin", () => {
    it("shows how the provider is set up and what is stored, never the key", async () => {
        weatherCacheRepository.countByKind.mockResolvedValue([{ _id: "forecast", count: 4 }, { _id: "geo", count: 2 }]);
        weatherProvider.providerState.mockReturnValue({ blockedUntil: new Date("2026-12-16T04:00:00Z") });

        const overview = await service.adminOverview();

        expect(overview).toEqual({
            provider: { name: "Open-Meteo", url: "https://open-meteo.com/" },
            baseUrl: "https://api.open-meteo.com",
            keyConfigured: false,
            forecastDays: 16,
            cacheMinutes: 60,
            cooldownMinutes: 10,
            blockedUntil: new Date("2026-12-16T04:00:00Z"),
            cached: { forecasts: 4, locations: 2 },
        });
        weatherCacheRepository.countByKind.mockResolvedValue([]);
        expect((await service.adminOverview()).cached).toEqual({ forecasts: 0, locations: 0 });
    });

    it("empties the cache and the provider's cool down", async () => {
        weatherCacheRepository.removeAll.mockResolvedValue({ deletedCount: 6 });
        await expect(service.adminClearCache()).resolves.toEqual({ message: "Weather cache cleared", removed: 6 });
        expect(weatherProvider.resetProviderState).toHaveBeenCalled();
        weatherCacheRepository.removeAll.mockResolvedValue(undefined);
        expect((await service.adminClearCache()).removed).toBe(0);
    });
});
