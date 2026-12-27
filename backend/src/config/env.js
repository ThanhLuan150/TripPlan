import { configDotenv } from "dotenv";

// Load .env once, here. Everything else imports values from this module
// instead of reading process.env directly.
configDotenv();

const env = {
    port: Number(process.env.PORT) || 8080,
    nodeEnv: process.env.NODE_ENV || "development",
    corsOrigin: process.env.CORS_ORIGIN || "*",
    // public address of this backend, used in uploaded image URLs
    // (default: taken from the request, e.g. http://localhost:8080)
    publicUrl: (process.env.PUBLIC_URL || "").replace(/\/+$/, ""),
    // public address of the web app, used to build share links (/shared/:token) for
    // clients that do not know it, e.g. the mobile app. Empty = clients build their own.
    webUrl: (process.env.WEB_URL || "").replace(/\/+$/, ""),
    maxImageMb: Number(process.env.MAX_IMAGE_MB) || 5,
    // requests per client IP and 15 minutes: all routes / the /auth routes
    rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 600,
    rateLimitAuthMax: Number(process.env.RATE_LIMIT_AUTH_MAX) || 40,
    // number of reverse proxies in front of the API (nginx, a load balancer...),
    // so the limits see the real client IP; leave empty when there is none
    trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 0,

    // schedule reminders (NOTIFICATION-001): the background job that creates them
    reminders: {
        enabled: (process.env.REMINDER_SCHEDULER ?? "on").toLowerCase() !== "off",
        intervalSeconds: Math.max(10, Number(process.env.REMINDER_INTERVAL_SECONDS) || 60),
    },

    mongodbUri: process.env.MONGODB_URI,
    mongodbDbName: process.env.MONGODB_DB_NAME,

    accessTokenSecret: process.env.ACCESS_TOKEN_SECRET,
    refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET,

    geminiApiKey: process.env.API_KEY_CHAT,
    geminiModel: process.env.MODEL_NAME,
    // tried in order when MODEL_NAME is overloaded / unavailable
    geminiFallbacks: (process.env.MODEL_FALLBACKS ?? "").split(",").map((m) => m.trim()).filter(Boolean),

    hereApiKey: process.env.HERE_API_KEY,

    // open accessibility data of OpenStreetMap (AI-011): Overpass API, no key
    overpassUrl: process.env.OVERPASS_API_URL || "https://overpass-api.de/api/interpreter",

    // reference texts about landmarks (AI-014): Wikipedia API, no key. {lang} is replaced by "en" or "vi"
    wikipediaUrl: (process.env.WIKIPEDIA_API_URL || "https://{lang}.wikipedia.org").replace(/\/+$/, ""),

    // weather forecast (TRIP-005): Open-Meteo. The free endpoint needs no key; a paid plan sets WEATHER_API_KEY
    // (and then the "customer" endpoint is used unless WEATHER_API_URL says otherwise).
    weather: {
        apiKey: process.env.WEATHER_API_KEY || "",
        baseUrl: (process.env.WEATHER_API_URL || (process.env.WEATHER_API_KEY ? "https://customer-api.open-meteo.com" : "https://api.open-meteo.com")).replace(/\/+$/, ""),
        // days the provider is asked for (Open-Meteo gives at most 16, today included)
        forecastDays: Math.min(16, Math.max(1, Number(process.env.WEATHER_FORECAST_DAYS) || 16)),
        // a stored forecast is used for this long, then fetched again (never served after that)
        cacheMinutes: Math.max(1, Number(process.env.WEATHER_CACHE_MINUTES) || 60),
        timeoutMs: Math.max(1000, Number(process.env.WEATHER_TIMEOUT_MS) || 8000),
        // after the provider answers "too many requests", no call is made for this long (or its Retry-After)
        cooldownMinutes: Math.max(1, Number(process.env.WEATHER_COOLDOWN_MINUTES) || 10),
    },

    // exchange rates (TRIP-006): open.er-api.com (ExchangeRate-API open access): free, NO key, ~160 currencies incl. VND,
    // refreshed once a day by the provider. A paid key switches to v6.exchangerate-api.com (same answer format).
    // No rate is written in the code: every rate comes from the provider (or from its cached answer).
    currency: {
        apiKey: process.env.EXCHANGE_RATE_API_KEY || "",
        baseUrl: (process.env.EXCHANGE_RATE_API_URL || (process.env.EXCHANGE_RATE_API_KEY ? "https://v6.exchangerate-api.com/v6" : "https://open.er-api.com/v6")).replace(/\/+$/, ""),
        // a stored table of rates is used for this long, then fetched again
        cacheMinutes: Math.max(1, Number(process.env.EXCHANGE_RATE_CACHE_MINUTES) || 360),
        // when the provider is down, the last table is still served (flagged `stale`) for this long, never longer
        staleHours: Math.max(1, Number(process.env.EXCHANGE_RATE_STALE_HOURS) || 72),
        timeoutMs: Math.max(1000, Number(process.env.EXCHANGE_RATE_TIMEOUT_MS) || 8000),
        // after the provider answers "too many requests", no call is made for this long (or its Retry-After)
        cooldownMinutes: Math.max(1, Number(process.env.EXCHANGE_RATE_COOLDOWN_MINUTES) || 30),
    },

    mailUser: process.env.USERNAME_MAIL,
    mailPassword: process.env.PASSWORD_MAIL,

    admin: {
        username: process.env.ADMIN_USERNAME,
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
    },
};

const required = ["mongodbUri", "accessTokenSecret", "refreshTokenSecret"];
const missing = required.filter((key) => !env[key]);
if (missing.length > 0) {
    console.warn(`[env] Missing required settings in .env: ${missing.join(", ")}`);
}

export default env;
