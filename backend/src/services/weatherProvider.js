import axios from "axios";
import env from "../config/env.js";
import HttpError from "../utils/HttpError.js";

// TRIP-005: the weather provider (Open-Meteo, https://open-meteo.com/en/docs). One call gives the DAILY forecast of
// one map point for the next days: Open-Meteo forecasts up to 16 days from today, so a trip further away than that
// has NO forecast yet (the service reports that range instead of inventing numbers). The dates come back in the
// time zone of the point (timezone=auto), which is what a traveller reads at the destination.
//
// A different provider only has to offer the same function: fetchForecast({ latitude, longitude }) ->
// { timezone, days: [{ date, weatherCode, tempMin, tempMax, precipProbability, precipSum, windMax }] }.

export const PROVIDER = { name: "Open-Meteo", url: "https://open-meteo.com/" };
const DAILY = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "precipitation_sum", "wind_speed_10m_max"];

// state shared by every request of this process: when the provider told us to wait
let blockedUntil = 0;
export const providerState = () => ({ blockedUntil: blockedUntil > Date.now() ? new Date(blockedUntil) : null });
export const resetProviderState = () => {
    blockedUntil = 0;
};

const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);

// seconds from a Retry-After header (a number of seconds or a date), else the configured cool down
const waitMs = (header) => {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0) {
        return Math.min(seconds * 1000, 60 * 60 * 1000);
    }
    const date = Date.parse(header);
    if (Number.isFinite(date) && date > Date.now()) {
        return Math.min(date - Date.now(), 60 * 60 * 1000);
    }
    return env.weather.cooldownMinutes * 60 * 1000;
};

// the provider's answer -> our days; a day without a date is dropped, a missing number stays null
export const normalize = (body) => {
    const daily = body?.daily;
    if (!daily || !Array.isArray(daily.time) || daily.time.length === 0) {
        throw new HttpError(502, "The weather provider returned no forecast", { code: "WEATHER_PROVIDER_ERROR" });
    }
    const at = (name, index) => (Array.isArray(daily[name]) ? number(daily[name][index]) : null);
    const days = daily.time
        .map((date, index) => ({
            date: String(date),
            weatherCode: at("weather_code", index),
            tempMin: round1(at("temperature_2m_min", index)),
            tempMax: round1(at("temperature_2m_max", index)),
            // null when the provider has no chance of rain for that day
            precipProbability: at("precipitation_probability_max", index),
            precipSum: round1(at("precipitation_sum", index)),
            windMax: round1(at("wind_speed_10m_max", index)),
        }))
        .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date));
    if (days.length === 0) {
        throw new HttpError(502, "The weather provider returned no forecast", { code: "WEATHER_PROVIDER_ERROR" });
    }
    return { timezone: typeof body.timezone === "string" ? body.timezone : null, days };
};

const request = (latitude, longitude) =>
    axios.get(`${env.weather.baseUrl}/v1/forecast`, {
        params: {
            latitude,
            longitude,
            daily: DAILY.join(","),
            timezone: "auto",
            forecast_days: env.weather.forecastDays,
            ...(env.weather.apiKey && { apikey: env.weather.apiKey }),
        },
        timeout: env.weather.timeoutMs,
    });

// Asks the provider. Failures become HttpError with a code the apps understand:
//   WEATHER_RATE_LIMITED (429 from the provider, or we are waiting after one), WEATHER_UNAVAILABLE (down, timeout,
//   network), WEATHER_PROVIDER_ERROR (it refused the request, e.g. a wrong key, or answered nonsense).
// One retry for a network error or a 5xx; none for a 429 (it would only make things worse).
export const fetchForecast = async ({ latitude, longitude }) => {
    if (blockedUntil > Date.now()) {
        throw new HttpError(503, "The weather service is busy, try again later", { code: "WEATHER_RATE_LIMITED", retryAfter: Math.ceil((blockedUntil - Date.now()) / 1000) });
    }
    let failure;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            return normalize((await request(latitude, longitude)).data);
        } catch (err) {
            if (err instanceof HttpError) {
                throw err;
            }
            const status = err?.response?.status;
            if (status === 429) {
                const wait = waitMs(err.response.headers?.["retry-after"]);
                blockedUntil = Date.now() + wait;
                console.warn(`[weather] provider rate limit reached: no calls for ${Math.round(wait / 1000)}s`);
                throw new HttpError(503, "The weather service is busy, try again later", { code: "WEATHER_RATE_LIMITED", retryAfter: Math.ceil(wait / 1000) });
            }
            if (status === 401 || status === 403) {
                console.error("[weather] the provider refused WEATHER_API_KEY");
                throw new HttpError(502, "The weather provider refused the request", { code: "WEATHER_PROVIDER_ERROR" });
            }
            if (status && status < 500) {
                console.error(`[weather] provider answered ${status}: ${err.response.data?.reason ?? ""}`);
                throw new HttpError(502, "The weather provider refused the request", { code: "WEATHER_PROVIDER_ERROR" });
            }
            failure = err;
        }
    }
    console.error(`[weather] provider unavailable: ${failure?.message ?? "unknown error"}`);
    throw new HttpError(503, "The weather service is unavailable, try again later", { code: "WEATHER_UNAVAILABLE" });
};

export default { fetchForecast, providerState, resetProviderState, PROVIDER };
