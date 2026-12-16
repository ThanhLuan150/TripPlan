import HttpError from "../../../backend/src/utils/HttpError.js";
import { external } from "./state.js";

// Stands in for the weather provider (Open-Meteo): nothing here reaches the network.
// external.weather steers it: { rainy } wet days, { code } any WMO code, { days } the exact days,
// { error: "WEATHER_UNAVAILABLE" | "WEATHER_RATE_LIMITED" | "WEATHER_PROVIDER_ERROR" } the provider failing.
export const PROVIDER = { name: "Open-Meteo", url: "https://open-meteo.com/" };

const TIMEZONE = "Asia/Ho_Chi_Minh";
const FAILURES = {
    WEATHER_UNAVAILABLE: [503, "The weather provider is unavailable"],
    WEATHER_RATE_LIMITED: [503, "The weather provider is busy"],
    WEATHER_PROVIDER_ERROR: [502, "The weather provider returned no forecast"],
};

const ymd = (date) => date.toISOString().slice(0, 10);

// 16 days from today (as the real provider), in the time zone of the point
const autoDays = ({ rainy, code }) => {
    const base = new Date(Date.now() + 7 * 60 * 60 * 1000);
    return Array.from({ length: 16 }, (_, index) => {
        const day = new Date(base.getTime() + index * 24 * 60 * 60 * 1000);
        return {
            date: ymd(day),
            weatherCode: code ?? (rainy ? 63 : 0),
            tempMin: 22,
            tempMax: rainy ? 27 : 31,
            precipProbability: rainy ? 85 : 5,
            precipSum: rainy ? 14 : 0,
            windMax: 12,
        };
    });
};

export const fetchForecast = async () => {
    external.weatherCalls = (external.weatherCalls ?? 0) + 1;
    const steer = external.weather ?? {};
    if (steer.error) {
        const [status, message] = FAILURES[steer.error] ?? FAILURES.WEATHER_UNAVAILABLE;
        throw new HttpError(status, message, { code: steer.error in FAILURES ? steer.error : "WEATHER_UNAVAILABLE" });
    }
    return { timezone: TIMEZONE, days: steer.days ?? autoDays(steer) };
};

export const providerState = () => ({ blockedUntil: null });
export const resetProviderState = () => {};
export const normalize = (body) => body;

export default { fetchForecast, providerState, resetProviderState, PROVIDER };
