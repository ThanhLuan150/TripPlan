// TRIP-005: HTTP-level tests of the weather forecast: who may read it (owner / members, a stranger gets 404), the
// forecast range the provider really has (days beyond it say so instead of showing made-up weather), caching
// (one provider call), provider failures (503 with a code), the AI suggestion (only a PROPOSAL, with a reason;
// refused for a view-only member and for a day without a forecast) and the admin cache tools. The weather provider
// is replaced by a mock, the cache by an in-memory map; routes, auth, access middleware and services are real.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn(), create: vi.fn(), updateById: vi.fn(), deleteByIds: vi.fn() } }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: { create: vi.fn(), deleteByChallengeIds: vi.fn(), findByUserAndChallenges: vi.fn() } }));
vi.mock("../../src/repositories/tripDayProposalRepository.js", () => ({ default: { create: vi.fn(), findOwned: vi.fn(), remove: vi.fn(), removeByDay: vi.fn() } }));
vi.mock("../../src/repositories/weatherCacheRepository.js", () => ({ default: { findFresh: vi.fn(), save: vi.fn(), countByKind: vi.fn(), removeAll: vi.fn() } }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/services/weatherProvider.js", () => ({
    PROVIDER: { name: "Open-Meteo", url: "https://open-meteo.com/" },
    default: { fetchForecast: vi.fn(), providerState: vi.fn(() => ({ blockedUntil: null })), resetProviderState: vi.fn() },
}));
vi.mock("../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));
vi.mock("../../src/utils/geocode.js", () => ({ getLocationFromNameLocation: vi.fn() }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { default: challengeRepository } = await import("../../src/repositories/challengeRepository.js");
const { default: challengeProgressRepository } = await import("../../src/repositories/challengeProgressRepository.js");
const { default: proposalRepository } = await import("../../src/repositories/tripDayProposalRepository.js");
const { default: weatherCacheRepository } = await import("../../src/repositories/weatherCacheRepository.js");
const { default: weatherProvider } = await import("../../src/services/weatherProvider.js");
const { default: permissionRepository } = await import("../../src/repositories/permissionRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { startChat, getResponseText } = await import("../../src/utils/gemini.js");
const { getLocationFromNameLocation } = await import("../../src/utils/geocode.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const OWNER = "64b000000000000000000001";
const EDITOR = "64b000000000000000000002";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const DAY_1 = "64b0000000000000000000d1";
const DAY_2 = "64b0000000000000000000d2";
const DAY_3 = "64b0000000000000000000d3";
const CHA_1 = "64b0000000000000000000e1";
const CHA_2 = "64b0000000000000000000e2";
const PROPOSAL_ID = "64b0000000000000000000c1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = `/trip-plan/${TRIP_ID}/weather`;
const memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };
const sendMessage = vi.fn();

// the real "today" decides which days the provider's window covers: the trip is built around it
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Da Lat", location: "Lâm Đồng", startDate: `${day(1)}T00:00:00.000Z`, endDate: `${day(40)}T00:00:00.000Z`, status: "active" };
const dayDocs = [
    { _id: DAY_1, day: 1, title: "Ngày 1", date: new Date(`${day(1)}T00:00:00.000Z`), transportCost: 1, foodCost: 2, otherCost: 3 },
    { _id: DAY_2, day: 2, title: "Ngày 2", date: new Date(`${day(3)}T00:00:00.000Z`), transportCost: 1, foodCost: 2, otherCost: 3 },
    { _id: DAY_3, day: 3, title: "Ngày 3", date: new Date(`${day(40)}T00:00:00.000Z`), transportCost: 1, foodCost: 2, otherCost: 3 },
];
const places = {
    [DAY_1]: [{ _id: CHA_1, nameLocation: "Hồ Xuân Hương", challengeSummary: "Đi dạo", points: 20, latitude: "11.94", longitude: "108.44" }],
    [DAY_2]: [{ _id: CHA_2, nameLocation: "Langbiang", challengeSummary: "Leo núi", points: 30, latitude: "12.04", longitude: "108.44" }],
    [DAY_3]: [],
};
// 16 days from today at the destination: day 1 rainy, the rest fine
const forecast = () => ({
    timezone: "UTC",
    days: Array.from({ length: 16 }, (_, i) => ({ date: day(i), weatherCode: i === 1 ? 63 : 1, tempMin: 16, tempMax: 26, precipProbability: i === 1 ? 85 : 10, precipSum: i === 1 ? 14 : 0, windMax: 12 })),
});

const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body ? r.send(body) : r;
};
const aiDay = (extra = {}) => ({ title: "Ngày trong nhà", activities: [{ name_location: "Bảo tàng", challenge_summary: "Tham quan", level_of_difficult: 20, province: "Lâm Đồng" }], transportCost: 1, foodCost: 2, otherCost: 3, ...extra });

let cache;
beforeEach(() => {
    vi.resetAllMocks();
    cache = new Map();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    permissionRepository.findByRole?.mockResolvedValue?.([]);
    userRepository.findById.mockImplementation(async (id) => account(id));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (String(userId) === OWNER && id === TRIP_ID ? trip : null));
    tripPlanRepository.findById.mockResolvedValue(trip);
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => memberships[String(userId)] ?? null);
    tripDayRepository.findByTripId.mockResolvedValue(dayDocs);
    challengeRepository.findByTripDayId.mockImplementation(async (id) => places[String(id)] ?? []);
    challengeProgressRepository.findByUserAndChallenges.mockResolvedValue([]);
    weatherCacheRepository.findFresh.mockImplementation(async (key) => cache.get(key) ?? null);
    weatherCacheRepository.save.mockImplementation(async (key, kind, data, expiresAt, fetchedAt = new Date()) => {
        cache.set(key, { key, kind, data, expiresAt, fetchedAt });
    });
    weatherProvider.providerState.mockReturnValue({ blockedUntil: null });
    weatherProvider.fetchForecast.mockImplementation(async () => forecast());
    getLocationFromNameLocation.mockResolvedValue({ latitude: 11.94, longitude: 108.46 });
    startChat.mockReturnValue({ sendMessage });
    sendMessage.mockResolvedValue({});
    proposalRepository.create.mockImplementation(async (data) => ({ _id: PROPOSAL_ID, ...data }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /trip-plan/:id/weather", () => {
    it("needs sign-in, and a stranger or an unknown trip gets 404", async () => {
        expect((await send("get", base)).status).toBe(401);
        expect((await send("get", base, STRANGER)).status).toBe(404);
        expect((await send("get", `/trip-plan/not-an-id/weather`, OWNER)).status).toBe(404);
        expect(weatherProvider.fetchForecast).not.toHaveBeenCalled();
    });

    it.each([["owner", OWNER], ["edit member", EDITOR], ["view member", VIEWER]])("the %s sees the forecast, the warnings and the real forecast range", async (_, who) => {
        const res = await send("get", base, who);

        expect(res.status).toBe(200);
        const { weather } = res.body;
        expect(weather).toMatchObject({ available: true, provider: { name: "Open-Meteo" }, maxDays: 16, range: { from: day(0), to: day(15) }, today: day(0), warningDays: 1, location: { name: "Lâm Đồng", timezone: "UTC" } });
        expect(weather.days[0]).toMatchObject({ dayId: DAY_1, date: day(1), status: "forecast", warning: { level: "caution", reasons: ["rain"] }, forecast: { condition: "rain", precipProbability: 85, tempMax: 26 } });
        expect(weather.days[1]).toMatchObject({ status: "forecast", warning: null });
        // 40 days away: nothing is made up, and the date its forecast should appear is given
        expect(weather.days[2]).toMatchObject({ date: day(40), status: "beyond_range", forecast: null, availableFrom: day(25) });
    });

    it("asks the provider once for everybody who looks at the same destination", async () => {
        await send("get", base, OWNER);
        await send("get", base, EDITOR);
        await send("get", base, VIEWER);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledTimes(1);
        expect(weatherProvider.fetchForecast).toHaveBeenCalledWith({ latitude: 11.94, longitude: 108.46 });
    });

    it("says the weather is unavailable (200, no made-up data) when the destination cannot be located", async () => {
        getLocationFromNameLocation.mockResolvedValue(undefined);
        challengeRepository.findByTripDayId.mockResolvedValue([]);
        const res = await send("get", base, OWNER);
        expect(res.status).toBe(200);
        expect(res.body.weather).toMatchObject({ available: false, reason: "NO_LOCATION", range: null });
        expect(res.body.weather.days.every((d) => d.status === "unavailable")).toBe(true);
    });

    it("answers 503 with a code when the provider is busy or down, and 502 when it refuses", async () => {
        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "The weather service is busy, try again later", { code: "WEATHER_RATE_LIMITED", retryAfter: 120 }));
        let res = await send("get", base, OWNER);
        expect(res.status).toBe(503);
        expect(res.body).toMatchObject({ code: "WEATHER_RATE_LIMITED", retryAfter: 120 });

        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "down", { code: "WEATHER_UNAVAILABLE" }));
        res = await send("get", base, OWNER);
        expect(res.body.code).toBe("WEATHER_UNAVAILABLE");

        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(502, "refused", { code: "WEATHER_PROVIDER_ERROR" }));
        expect((await send("get", base, OWNER)).status).toBe(502);
    });
});

describe("GET /trip-plan/:id/weather/days/:dayId", () => {
    it("gives the weather of the day at the destination and at each place", async () => {
        const res = await send("get", `${base}/days/${DAY_1}`, VIEWER);

        expect(res.status).toBe(200);
        expect(res.body.weather.day).toMatchObject({ dayId: DAY_1, status: "forecast", warning: { reasons: ["rain"] } });
        expect(res.body.weather.places).toEqual([
            expect.objectContaining({ challengeId: CHA_1, name: "Hồ Xuân Hương", latitude: 11.94, longitude: 108.44, status: "forecast", forecast: expect.objectContaining({ condition: "rain" }) }),
        ]);
    });

    it("404 for a day of another trip, or a stranger", async () => {
        expect((await send("get", `${base}/days/64b0000000000000000000ff`, OWNER)).status).toBe(404);
        expect((await send("get", `${base}/days/${DAY_1}`, STRANGER)).status).toBe(404);
    });
});

describe("POST /trip-plan/:id/weather/ai-suggestion", () => {
    const post = (who, body = { dayId: DAY_1 }) => send("post", `${base}/ai-suggestion`, who, body);

    it("proposes an indoor day for a rainy day with the reason, and saves NOTHING", async () => {
        getResponseText.mockReturnValue(JSON.stringify(aiDay({ reason: "Ngày 1 có mưa 85% nên chuyển vào trong nhà" })));

        const res = await post(OWNER);

        expect(res.status).toBe(200);
        expect(res.body.proposal).toMatchObject({ id: PROPOSAL_ID, dayId: DAY_1, day: { title: "Ngày trong nhà", reason: "Ngày 1 có mưa 85% nên chuyển vào trong nhà" } });
        expect(res.body.weather).toMatchObject({ mode: "indoor", day: { status: "forecast", warning: { reasons: ["rain"] } }, provider: { name: "Open-Meteo" } });
        expect(res.body.current).toMatchObject({ id: DAY_1 });
        const prompt = sendMessage.mock.calls[0][0];
        expect(prompt).toContain("UNFAVOURABLE (rain)");
        expect(prompt).toContain("TRONG NHÀ");
        expect(prompt).not.toContain(`day 3 (${day(40)})`); // no forecast there, none is invented
        // the itinerary is untouched until the user accepts through /day-regeneration/apply
        expect(tripDayRepository.updateById).not.toHaveBeenCalled();
        expect(challengeRepository.create).not.toHaveBeenCalled();
        expect(challengeRepository.updateById).not.toHaveBeenCalled();
        expect(challengeRepository.deleteByIds).not.toHaveBeenCalled();
        expect(tripPlanRepository.updateById).not.toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "useAi" }));
    });

    it("an edit member may ask, on a good day the AI is told outdoors is welcome", async () => {
        getResponseText.mockReturnValue(JSON.stringify(aiDay()));
        const res = await post(EDITOR, { dayId: DAY_2 });
        expect(res.status).toBe(200);
        expect(res.body.weather.mode).toBe("outdoor");
        expect(sendMessage.mock.calls[0][0]).toContain("NGOÀI TRỜI");
        expect(res.body.proposal.day).not.toHaveProperty("reason");
    });

    it("a view-only member gets 403, a stranger 404, and the AI is not asked", async () => {
        expect((await post(VIEWER)).status).toBe(403);
        expect((await post(STRANGER)).status).toBe(404);
        expect((await post(undefined)).status).toBe(401);
        expect(startChat).not.toHaveBeenCalled();
    });

    it("answers 409 for a day beyond the forecast range and does not ask the AI", async () => {
        const res = await post(OWNER, { dayId: DAY_3 });
        expect(res.status).toBe(409);
        expect(res.body).toMatchObject({ code: "WEATHER_NOT_AVAILABLE", status: "beyond_range", availableFrom: day(25) });
        expect(startChat).not.toHaveBeenCalled();
    });

    it("answers 409 for a missing day and 503 when the provider fails, without asking the AI", async () => {
        expect((await post(OWNER, {})).status).toBe(409);
        cache.clear();
        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "down", { code: "WEATHER_UNAVAILABLE" }));
        expect((await post(OWNER)).status).toBe(503);
        expect(startChat).not.toHaveBeenCalled();
    });

    it("keeps the itinerary and says so when the AI answer is invalid", async () => {
        getResponseText.mockReturnValue("not json");
        const res = await post(OWNER);
        expect(res.status).toBe(502);
        expect(res.body.code).toBe("AI_INVALID_RESPONSE");
        expect(proposalRepository.create).not.toHaveBeenCalled();
        expect(tripDayRepository.updateById).not.toHaveBeenCalled();
    });
});

describe("the weather in the other AI tools", () => {
    it("the AI edit and the day regeneration get the forecast too, and still work when the weather fails", async () => {
        getResponseText.mockReturnValue(JSON.stringify(aiDay()));
        let res = await send("post", `/trip-plan/${TRIP_ID}/day-regeneration`, OWNER, { dayId: DAY_2 });
        expect(res.status).toBe(200);
        expect(sendMessage.mock.calls[0][0]).toContain("Weather forecast of the destination");

        cache.clear();
        weatherProvider.fetchForecast.mockRejectedValue(new HttpError(503, "down", { code: "WEATHER_UNAVAILABLE" }));
        res = await send("post", `/trip-plan/${TRIP_ID}/day-regeneration`, OWNER, { dayId: DAY_2 });
        expect(res.status).toBe(200);
        expect(sendMessage.mock.calls[1][0]).not.toContain("Weather forecast of the destination");
    });
});

describe("admin: /admin/weather/cache", () => {
    it("is for admins only and empties the cache, recording it in the log", async () => {
        weatherCacheRepository.removeAll.mockResolvedValue({ deletedCount: 5 });

        expect((await send("delete", "/admin/weather/cache", OWNER)).status).toBe(403);
        expect((await send("delete", "/admin/weather/cache")).status).toBe(401);
        expect(weatherCacheRepository.removeAll).not.toHaveBeenCalled();

        const res = await send("delete", "/admin/weather/cache", ADMIN);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ message: "Weather cache cleared", removed: 5 });
        expect(weatherProvider.resetProviderState).toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "clearWeatherCache", level: "warning" }));
    });
});
