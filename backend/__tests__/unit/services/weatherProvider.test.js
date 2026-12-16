import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import provider, { fetchForecast, normalize, resetProviderState } from "../../../src/services/weatherProvider.js";

vi.mock("axios", () => ({ default: { get: vi.fn() } }));

const body = (extra = {}) => ({
    timezone: "Asia/Ho_Chi_Minh",
    daily: {
        time: ["2026-12-16", "2026-12-17"],
        weather_code: [3, 61],
        temperature_2m_max: [27.46, 24],
        temperature_2m_min: [18.04, 17.5],
        precipitation_probability_max: [10, null],
        precipitation_sum: [0, 12.34],
        wind_speed_10m_max: [12.26, 30],
    },
    ...extra,
});
const failure = (status, headers = {}, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, headers, data } });

beforeEach(() => {
    resetProviderState();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("normalize", () => {
    it("turns the daily arrays into one object per day, rounded, with null for what is missing", () => {
        expect(normalize(body())).toEqual({
            timezone: "Asia/Ho_Chi_Minh",
            days: [
                { date: "2026-12-16", weatherCode: 3, tempMin: 18, tempMax: 27.5, precipProbability: 10, precipSum: 0, windMax: 12.3 },
                { date: "2026-12-17", weatherCode: 61, tempMin: 17.5, tempMax: 24, precipProbability: null, precipSum: 12.3, windMax: 30 },
            ],
        });
    });

    it("keeps a day when a whole series is missing, drops a day without a proper date and refuses an empty answer", () => {
        const sparse = body();
        delete sparse.daily.precipitation_probability_max;
        sparse.daily.time[1] = "tomorrow";
        const result = normalize(sparse);
        expect(result.days).toHaveLength(1);
        expect(result.days[0].precipProbability).toBeNull();
        expect(normalize(body({ timezone: undefined })).timezone).toBeNull();
        for (const bad of [null, {}, { daily: {} }, { daily: { time: [] } }, { daily: { time: ["x"] } }]) {
            expect(() => normalize(bad)).toThrow(expect.objectContaining({ status: 502, body: { code: "WEATHER_PROVIDER_ERROR" } }));
        }
    });
});

describe("fetchForecast", () => {
    it("asks Open-Meteo for the daily forecast at the point in the time zone of the point", async () => {
        axios.get.mockResolvedValue({ data: body() });

        const result = await fetchForecast({ latitude: 11.94, longitude: 108.44 });

        expect(result.days).toHaveLength(2);
        const [url, options] = axios.get.mock.calls[0];
        expect(url).toBe("https://api.open-meteo.com/v1/forecast");
        expect(options.params).toMatchObject({ latitude: 11.94, longitude: 108.44, timezone: "auto", forecast_days: 16 });
        expect(options.params.daily).toContain("precipitation_probability_max");
        expect(options.params).not.toHaveProperty("apikey"); // the free endpoint needs no key
        expect(options.timeout).toBe(8000);
    });

    it("retries once after a network error or a 5xx, then gives WEATHER_UNAVAILABLE", async () => {
        axios.get.mockRejectedValueOnce(new Error("socket hang up")).mockResolvedValueOnce({ data: body() });
        await expect(fetchForecast({ latitude: 1, longitude: 2 })).resolves.toMatchObject({ timezone: "Asia/Ho_Chi_Minh" });
        expect(axios.get).toHaveBeenCalledTimes(2);

        axios.get.mockReset();
        axios.get.mockRejectedValue(failure(503));
        await expect(fetchForecast({ latitude: 1, longitude: 2 })).rejects.toMatchObject({ status: 503, body: { code: "WEATHER_UNAVAILABLE" } });
        expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it("on 429 stops at once and makes no call for the time the provider asked (Retry-After)", async () => {
        axios.get.mockRejectedValue(failure(429, { "retry-after": "120" }));

        await expect(fetchForecast({ latitude: 1, longitude: 2 })).rejects.toMatchObject({ status: 503, body: { code: "WEATHER_RATE_LIMITED", retryAfter: 120 } });
        expect(axios.get).toHaveBeenCalledTimes(1);
        expect(provider.providerState().blockedUntil).toBeInstanceOf(Date);

        axios.get.mockClear();
        await expect(fetchForecast({ latitude: 3, longitude: 4 })).rejects.toMatchObject({ body: { code: "WEATHER_RATE_LIMITED" } });
        expect(axios.get).not.toHaveBeenCalled(); // not even asked while waiting

        resetProviderState();
        expect(provider.providerState().blockedUntil).toBeNull();
        axios.get.mockResolvedValue({ data: body() });
        await expect(fetchForecast({ latitude: 3, longitude: 4 })).resolves.toBeDefined();
    });

    it("uses the configured wait when Retry-After is missing, and reads a date", async () => {
        axios.get.mockRejectedValue(failure(429));
        await expect(fetchForecast({ latitude: 1, longitude: 2 })).rejects.toMatchObject({ body: { retryAfter: 600 } });
        resetProviderState();
        axios.get.mockRejectedValue(failure(429, { "retry-after": new Date(Date.now() + 90_000).toUTCString() }));
        const err = await fetchForecast({ latitude: 1, longitude: 2 }).catch((e) => e);
        expect(err.body.retryAfter).toBeGreaterThan(60);
        expect(err.body.retryAfter).toBeLessThanOrEqual(90);
    });

    it("answers WEATHER_PROVIDER_ERROR (no retry) when the provider refuses the request or the key", async () => {
        for (const status of [400, 401, 403]) {
            axios.get.mockReset();
            axios.get.mockRejectedValue(failure(status, {}, { reason: "bad" }));
            await expect(fetchForecast({ latitude: 1, longitude: 2 })).rejects.toMatchObject({ status: 502, body: { code: "WEATHER_PROVIDER_ERROR" } });
            expect(axios.get).toHaveBeenCalledTimes(1);
        }
    });

    it("does not retry an answer it cannot read", async () => {
        axios.get.mockResolvedValue({ data: { daily: {} } });
        await expect(fetchForecast({ latitude: 1, longitude: 2 })).rejects.toMatchObject({ body: { code: "WEATHER_PROVIDER_ERROR" } });
        expect(axios.get).toHaveBeenCalledTimes(1);
    });
});

describe("configuration", () => {
    it("sends the key to the paid endpoint when WEATHER_API_KEY is set", async () => {
        vi.resetModules();
        process.env.WEATHER_API_KEY = "secret";
        process.env.WEATHER_FORECAST_DAYS = "7";
        try {
            const { default: axiosMock } = await import("axios");
            const fresh = await import("../../../src/services/weatherProvider.js");
            axiosMock.get.mockResolvedValue({ data: body() });
            await fresh.fetchForecast({ latitude: 1, longitude: 2 });
            const [url, options] = axiosMock.get.mock.calls[0];
            expect(url).toBe("https://customer-api.open-meteo.com/v1/forecast");
            expect(options.params).toMatchObject({ apikey: "secret", forecast_days: 7 });
        } finally {
            delete process.env.WEATHER_API_KEY;
            delete process.env.WEATHER_FORECAST_DAYS;
        }
    });
});
