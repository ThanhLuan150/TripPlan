// TRIP-005: what the WMO weather codes of the forecast mean, and when a day counts as "unfavourable".
// The apps translate the keys (weather.condition.*, weather.reason.*): the server never sends display text.

const inRange = (code, from, to) => code >= from && code <= to;

// WMO code -> condition key
export const conditionOf = (code) => {
    if (code === 0) return "clear";
    if (code === 1) return "mostly_clear";
    if (code === 2) return "partly_cloudy";
    if (code === 3) return "overcast";
    if (code === 45 || code === 48) return "fog";
    if (inRange(code, 51, 57)) return "drizzle";
    if (inRange(code, 61, 67)) return code === 65 || code === 67 ? "heavy_rain" : "rain";
    if (inRange(code, 71, 77)) return "snow";
    if (inRange(code, 80, 82)) return code === 82 ? "heavy_rain" : "showers";
    if (code === 85 || code === 86) return "snow";
    if (inRange(code, 95, 99)) return "thunderstorm";
    return "unknown";
};

export const THRESHOLDS = {
    rainProbability: 60, // % chance of rain from which a day is a rainy day
    rainAmount: 5, // mm in the day
    heavyRainAmount: 25, // mm in the day
    heat: 35, // °C (max)
    extremeHeat: 39,
    cold: 5, // °C (min)
    wind: 40, // km/h (max)
    galeWind: 62,
};

const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

// The reasons a day is a poor one for being outside, with a level: "caution" (take care) or "severe" (avoid
// being outside). null when nothing is wrong. `forecast` is the normalized daily forecast (see weatherProvider).
export const assessDay = (forecast) => {
    if (!forecast) {
        return null;
    }
    const code = number(forecast.weatherCode);
    const probability = number(forecast.precipProbability);
    const amount = number(forecast.precipSum);
    const max = number(forecast.tempMax);
    const min = number(forecast.tempMin);
    const wind = number(forecast.windMax);
    const reasons = [];
    const severe = [];

    if (code !== null && inRange(code, 95, 99)) {
        reasons.push("storm");
        severe.push("storm");
    }
    const heavy = (code !== null && (code === 65 || code === 67 || code === 82)) || (amount !== null && amount >= THRESHOLDS.heavyRainAmount);
    const rainy = (code !== null && (inRange(code, 61, 67) || inRange(code, 80, 82))) || (probability !== null && probability >= THRESHOLDS.rainProbability) || (amount !== null && amount >= THRESHOLDS.rainAmount);
    if (heavy) {
        reasons.push("heavy_rain");
        severe.push("heavy_rain");
    } else if (rainy && !reasons.includes("storm")) {
        reasons.push("rain");
    }
    if (code !== null && (inRange(code, 71, 77) || code === 85 || code === 86)) {
        reasons.push("snow");
    }
    if (max !== null && max >= THRESHOLDS.heat) {
        reasons.push("heat");
        if (max >= THRESHOLDS.extremeHeat) severe.push("heat");
    }
    if (min !== null && min <= THRESHOLDS.cold) {
        reasons.push("cold");
    }
    if (wind !== null && wind >= THRESHOLDS.wind) {
        reasons.push("wind");
        if (wind >= THRESHOLDS.galeWind) severe.push("wind");
    }
    if (code === 45 || code === 48) {
        reasons.push("fog");
    }
    if (reasons.length === 0) {
        return null;
    }
    return { level: severe.length > 0 ? "severe" : "caution", reasons };
};

// A wet day: the AI prefers indoor activities
export const isWet = (warning) => Boolean(warning?.reasons.some((reason) => ["storm", "heavy_rain", "rain", "snow"].includes(reason)));

// A good day for the outdoors: nothing wrong, and not even a real chance of rain
export const isFavourable = (forecast, warning) => {
    if (!forecast || warning) {
        return false;
    }
    const probability = number(forecast.precipProbability);
    return (probability === null || probability < 30) && number(forecast.weatherCode) !== null && forecast.weatherCode <= 3;
};
