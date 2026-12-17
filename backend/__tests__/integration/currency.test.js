// TRIP-006: HTTP-level tests of multi-currency: the rate endpoints (cached, provider errors as codes), the default
// currency of a trip, expenses recorded in a currency (the rate of the day is kept, a later rate changes nothing),
// reports and the AI budget shown in another currency, and the admin cache tools. The rate provider is replaced by a
// mock whose table the TEST controls, the repositories by in-memory stores; routes, auth, access middleware and
// services are real.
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
vi.mock("../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findByTrip: vi.fn(), countByTrip: vi.fn(), findOwned: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));
vi.mock("../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn(), save: vi.fn() } }));
vi.mock("../../src/repositories/currencyRateRepository.js", () => ({ default: { find: vi.fn(), save: vi.fn(), count: vi.fn(), removeAll: vi.fn() } }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/services/currencyProvider.js", () => ({
    PROVIDER: { name: "ExchangeRate-API", url: "https://www.exchangerate-api.com/" },
    default: { fetchRates: vi.fn(), providerState: vi.fn(() => ({ blockedUntil: null })), resetProviderState: vi.fn() },
}));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripExpenseRepository } = await import("../../src/repositories/tripExpenseRepository.js");
const { default: tripBudgetEstimateRepository } = await import("../../src/repositories/tripBudgetEstimateRepository.js");
const { default: currencyRateRepository } = await import("../../src/repositories/currencyRateRepository.js");
const { default: currencyProvider } = await import("../../src/services/currencyProvider.js");
const { default: permissionRepository } = await import("../../src/repositories/permissionRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");
const HttpError = (await import("../../src/utils/HttpError.js")).default;

const OWNER = "64b000000000000000000001";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body ? r.send(body) : r;
};

// The provider's table is the test's. 1 USD = 26,000 VND = 150 JPY = 0.8 EUR
const TIME = new Date("2026-12-17T00:00:01Z");
const table = (rates) => ({ base: "USD", rates, updatedAt: TIME, nextUpdateAt: null });
const TODAY = { USD: 1, VND: 26_000, JPY: 150, EUR: 0.8, KWD: 0.3 };
const LATER = { USD: 1, VND: 27_000, JPY: 120, EUR: 0.8, KWD: 0.3 };

let trip;
let expenses;
let nextId;
let storedTable;
beforeEach(() => {
    vi.resetAllMocks();
    trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Tokyo", location: "Tokyo", status: "active" };
    expenses = [];
    nextId = 1;
    storedTable = null;
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    permissionRepository.findByRole?.mockResolvedValue?.([]);
    userRepository.findById.mockImplementation(async (id) => account(id));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (String(userId) === OWNER && id === TRIP_ID ? trip : null));
    tripPlanRepository.findById.mockImplementation(async () => trip);
    tripPlanRepository.updateById.mockImplementation(async (id, update) => {
        trip = { ...trip, ...update.$set };
        return trip;
    });
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (String(userId) === VIEWER ? { role: "view" } : null));
    tripExpenseRepository.countByTrip.mockImplementation(async () => expenses.length);
    tripExpenseRepository.findByTrip.mockImplementation(async () => [...expenses]);
    tripExpenseRepository.findOwned.mockImplementation(async (id) => expenses.find((e) => String(e._id) === id) ?? null);
    tripExpenseRepository.create.mockImplementation(async (data) => {
        const doc = { _id: `64b0000000000000000${String(nextId++).padStart(5, "0")}`, createdAt: new Date(), updatedAt: new Date(), ...data };
        expenses.push(doc);
        return doc;
    });
    tripExpenseRepository.update.mockImplementation(async (id, data) => {
        const doc = expenses.find((e) => String(e._id) === id);
        Object.assign(doc, data);
        return doc;
    });
    tripBudgetEstimateRepository.findByTrip.mockResolvedValue(null);
    currencyRateRepository.find.mockImplementation(async () => storedTable);
    currencyRateRepository.save.mockImplementation(async (base, data) => {
        storedTable = { base, ...data };
        return storedTable;
    });
    currencyProvider.providerState.mockReturnValue({ blockedUntil: null });
    currencyProvider.fetchRates.mockImplementation(async () => table(TODAY));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
});

const ex = `/trip-plan/${TRIP_ID}/expenses`;
const body = (extra = {}) => ({ name: "Ramen", amount: 1000, currency: "JPY", category: "food", date: "2026-03-02", ...extra });
// the day after: the provider now answers other rates and the cached table has expired
const nextDay = () => {
    storedTable = { ...storedTable, expiresAt: new Date(Date.now() - 1000) };
    currencyProvider.fetchRates.mockImplementation(async () => table(LATER));
};

describe("/currency", () => {
    it("needs sign-in", async () => {
        for (const path of ["/currency/currencies", "/currency/rate?from=USD&to=VND", "/currency/convert?amount=1&from=USD&to=VND"]) {
            expect((await send("get", path)).status).toBe(401);
        }
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();
    });

    it("lists the currencies and the ledger currency", async () => {
        const res = await send("get", "/currency/currencies", OWNER);
        expect(res.status).toBe(200);
        expect(res.body.base).toBe("VND");
        expect(res.body.currencies).toEqual(expect.arrayContaining([{ code: "JPY", decimals: 0 }, { code: "USD", decimals: 2 }]));
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled(); // a list is not rate data
    });

    it("gives a rate with the provider's time, and the cache means ONE provider call for many requests", async () => {
        const res = await send("get", "/currency/rate?from=usd&to=vnd", OWNER);
        await send("get", "/currency/rate?from=JPY&to=VND", VIEWER);
        await send("get", "/currency/rate?from=EUR&to=JPY", ADMIN);

        expect(res.status).toBe(200);
        expect(res.body.rate).toMatchObject({ from: "USD", to: "VND", rate: 26_000, stale: false, provider: { name: "ExchangeRate-API" } });
        expect(new Date(res.body.rate.updatedAt)).toEqual(TIME);
        expect(currencyProvider.fetchRates).toHaveBeenCalledTimes(1);
    });

    it("converts and rounds to the smallest unit of the target currency", async () => {
        const toYen = await send("get", "/currency/convert?amount=19.99&from=USD&to=JPY", OWNER);
        const toUsd = await send("get", "/currency/convert?amount=1000000&from=VND&to=USD", OWNER);
        const toDong = await send("get", "/currency/convert?amount=0.01&from=USD&to=VND", OWNER);

        expect(toYen.body.conversion).toMatchObject({ amount: 19.99, rate: 150, result: 2999 }); // 2998.5 -> 2999
        expect(toUsd.body.conversion.result).toBe(38.46);
        expect(toDong.body.conversion.result).toBe(260);
    });

    it("answers 400 for a bad currency or amount, without asking the provider", async () => {
        for (const path of ["/currency/rate?from=USD&to=BTC", "/currency/rate", "/currency/convert?amount=-1&from=USD&to=VND", "/currency/convert?amount=abc&from=USD&to=VND", "/currency/convert?from=USD&to=VND"]) {
            expect((await send("get", path, OWNER)).status).toBe(400);
        }
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();
    });

    it("a provider failure is a 503 with a code the apps understand; a rate limit says when to retry", async () => {
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "busy", { code: "CURRENCY_RATE_LIMITED", retryAfter: 90 }));
        const limited = await send("get", "/currency/rate?from=USD&to=VND", OWNER);
        expect(limited.status).toBe(503);
        expect(limited.body).toMatchObject({ code: "CURRENCY_RATE_LIMITED", retryAfter: 90 });

        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "down", { code: "CURRENCY_UNAVAILABLE" }));
        expect((await send("get", "/currency/convert?amount=1&from=USD&to=VND", OWNER)).body.code).toBe("CURRENCY_UNAVAILABLE");
    });

    it("when the provider is down the last table is still served, flagged stale", async () => {
        await send("get", "/currency/rate?from=USD&to=VND", OWNER);
        storedTable = { ...storedTable, expiresAt: new Date(Date.now() - 1000) };
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "down", { code: "CURRENCY_UNAVAILABLE" }));

        const res = await send("get", "/currency/rate?from=USD&to=VND", OWNER);

        expect(res.status).toBe(200);
        expect(res.body.rate).toMatchObject({ rate: 26_000, stale: true });
    });
});

describe("the default currency of a trip", () => {
    const url = `/trip-plan/${TRIP_ID}/currency`;

    it("an old trip is VND; members can read it, strangers get 404", async () => {
        expect((await send("get", url, OWNER)).body).toMatchObject({ currency: "VND", decimals: 0, ledgerCurrency: "VND" });
        expect((await send("get", url, VIEWER)).status).toBe(200);
        expect((await send("get", url, STRANGER)).status).toBe(404);
        expect((await send("get", url)).status).toBe(401);
    });

    it("only the owner sets it, with a supported code; a view member and a stranger cannot", async () => {
        const ok = await send("put", url, OWNER, { currency: "jpy" });
        expect(ok.status).toBe(200);
        expect(ok.body).toMatchObject({ currency: "JPY", decimals: 0 });
        expect((await send("get", url, VIEWER)).body.currency).toBe("JPY");

        expect((await send("put", url, VIEWER, { currency: "USD" })).status).toBe(404);
        expect((await send("put", url, STRANGER, { currency: "USD" })).status).toBe(404);
        expect((await send("put", url, OWNER, { currency: "BTC" })).status).toBe(400);
        expect((await send("put", url, OWNER, {})).status).toBe(400);
        expect(trip.currency).toBe("JPY");
    });

    it("changing it never changes an expense already recorded", async () => {
        await send("post", ex, OWNER, body());
        const before = JSON.stringify(expenses);
        await send("put", url, OWNER, { currency: "EUR" });
        expect(JSON.stringify(expenses)).toBe(before);
    });
});

describe("expenses in a currency", () => {
    it("records what was paid and the rate of that moment; the ledger amount is whole VND", async () => {
        const res = await send("post", ex, OWNER, body());

        expect(res.status).toBe(201);
        expect(res.body.expense).toMatchObject({
            currency: "JPY", originalAmount: 1000, exchangeRate: 173.3333333, amount: 173_333, rateSource: "ExchangeRate-API", name: "Ramen",
        });
        expect(new Date(res.body.expense.rateAt)).toEqual(TIME);
    });

    it("VND expenses behave as they always did: no provider call", async () => {
        const res = await send("post", ex, OWNER, body({ currency: undefined, amount: 50_000 }));
        expect(res.status).toBe(201);
        expect(res.body.expense).toMatchObject({ amount: 50_000, currency: "VND", originalAmount: 50_000, exchangeRate: 1 });
        expect(currencyProvider.fetchRates).not.toHaveBeenCalled();
    });

    it("a new day's rate does NOT change an expense recorded before: the report and the total stay the same", async () => {
        await send("post", ex, OWNER, body());
        const first = (await send("get", `${ex}/summary`, OWNER)).body;

        nextDay();
        const created = await send("post", ex, OWNER, body({ name: "Sushi" }));
        const after = (await send("get", `${ex}/summary`, OWNER)).body;
        const list = (await send("get", ex, OWNER)).body;

        expect(first.total).toBe(173_333);
        expect(created.body.expense).toMatchObject({ exchangeRate: 225, amount: 225_000 }); // 27,000 / 120: the new rate, for the new expense only
        expect(list.expenses.find((e) => e.name === "Ramen")).toMatchObject({ exchangeRate: 173.3333333, amount: 173_333, originalAmount: 1000 });
        expect(after.total).toBe(173_333 + 225_000);
        expect(after.byCategory.find((c) => c.key === "food").spent).toBe(398_333);
    });

    it("editing a name keeps the rate of the day; editing the amount takes the current rate", async () => {
        const { body: created } = await send("post", ex, OWNER, body());
        const id = created.expense._id;
        nextDay();

        const renamed = await send("put", `${ex}/${id}`, OWNER, body({ name: "Ramen & gyoza" }));
        expect(renamed.body.expense).toMatchObject({ name: "Ramen & gyoza", exchangeRate: 173.3333333, amount: 173_333, originalAmount: 1000 });

        const repriced = await send("put", `${ex}/${id}`, OWNER, body({ amount: 2000 }));
        expect(repriced.body.expense).toMatchObject({ exchangeRate: 225, amount: 450_000, originalAmount: 2000 });
    });

    it("rejects an unsupported currency, an amount that rounds to nothing, and saves nothing when no rate is available", async () => {
        expect((await send("post", ex, OWNER, body({ currency: "BTC" }))).status).toBe(400);
        expect((await send("post", ex, OWNER, body({ amount: 0.2 }))).status).toBe(400); // less than 1 yen
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "down", { code: "CURRENCY_UNAVAILABLE" }));
        const res = await send("post", ex, OWNER, body());
        expect(res.status).toBe(503);
        expect(res.body.code).toBe("CURRENCY_UNAVAILABLE");
        expect(expenses).toHaveLength(0);
    });

    it("only the owner of the trip reaches the tracker", async () => {
        expect((await send("post", ex, STRANGER, body())).status).toBe(404);
        expect((await send("post", ex, VIEWER, body())).status).toBe(404);
        expect(expenses).toHaveLength(0);
    });
});

describe("reports in another currency", () => {
    const budget = () => ({
        total: 2_600_000, source: "ai", updatedAt: TIME,
        categories: ["accommodation", "food", "transport", "activities", "other"].map((key) => ({ key, amount: key === "food" ? 1_300_000 : key === "transport" ? 1_300_000 : 0 })),
    });

    it("lists each expense in the chosen currency (what was paid when it is that currency) with the rate used", async () => {
        await send("post", ex, OWNER, body({ amount: 3000 }));                          // 520,000 VND
        await send("post", ex, OWNER, body({ currency: "VND", amount: 260_000, name: "Taxi", category: "transport" }));

        const res = await send("get", `${ex}?currency=JPY`, OWNER);

        expect(res.status).toBe(200);
        const byName = Object.fromEntries(res.body.expenses.map((e) => [e.name, e.displayAmount]));
        expect(byName).toEqual({ Ramen: 3000, Taxi: 1500 }); // 3000 yen as paid; 260,000 VND = 1,500 yen
        expect(res.body.display).toMatchObject({ currency: "JPY", decimals: 0, total: 4500, rate: { from: "VND", to: "JPY", rate: 0.005769230769 } });
        expect(res.body.total).toBe(780_000);
    });

    it("the summary converts the AI budget at the same rate and keeps the VND figures", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(budget());
        await send("post", ex, OWNER, body({ currency: "VND", amount: 260_000, name: "Taxi", category: "transport" }));

        const res = await send("get", `${ex}/summary?currency=USD`, OWNER);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ total: 260_000, remaining: 2_340_000, currency: "VND" });
        expect(res.body.display).toMatchObject({ currency: "USD", total: 10, budget: { total: 100 }, remaining: 90 });
        expect(res.body.display.comparison.find((c) => c.key === "transport")).toEqual({ key: "transport", budget: 50, spent: 10, remaining: 40, over: false });
    });

    it("the AI budget alone can be shown in a currency, and is never changed", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(budget());

        const res = await send("get", `/trip-plan/${TRIP_ID}/budget-estimate?currency=EUR`, OWNER);

        expect(res.status).toBe(200);
        expect(res.body.estimate.total).toBe(2_600_000);
        expect(res.body.estimate.display).toMatchObject({ currency: "EUR", total: 80, rate: { rate: 0.00003076923077 } });
        expect(res.body.estimate.display.categories.find((c) => c.key === "food").amount).toBe(40);
        expect(tripBudgetEstimateRepository.save).not.toHaveBeenCalled();

        expect((await send("get", `/trip-plan/${TRIP_ID}/budget-estimate?currency=BTC`, OWNER)).status).toBe(400);
        expect((await send("get", `/trip-plan/${TRIP_ID}/budget-estimate`, OWNER)).body.estimate).not.toHaveProperty("display");
    });

    it("a rate problem is a 503 with a code, a bad code a 400", async () => {
        currencyProvider.fetchRates.mockRejectedValue(new HttpError(503, "busy", { code: "CURRENCY_RATE_LIMITED", retryAfter: 60 }));
        const res = await send("get", `${ex}/summary?currency=USD`, OWNER);
        expect(res.status).toBe(503);
        expect(res.body.code).toBe("CURRENCY_RATE_LIMITED");
        expect((await send("get", `${ex}?currency=ZZZ`, OWNER)).status).toBe(400);
    });
});

describe("admin: /admin/currency/cache", () => {
    it("is for admins only and empties the cache, recording it in the log", async () => {
        currencyRateRepository.removeAll.mockResolvedValue({ deletedCount: 1 });

        expect((await send("delete", "/admin/currency/cache", OWNER)).status).toBe(403);
        expect((await send("delete", "/admin/currency/cache")).status).toBe(401);
        expect(currencyRateRepository.removeAll).not.toHaveBeenCalled();

        const res = await send("delete", "/admin/currency/cache", ADMIN);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ message: "Exchange-rate cache cleared", removed: 1 });
        expect(currencyProvider.resetProviderState).toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "clearCurrencyCache", level: "warning" }));
    });
});
