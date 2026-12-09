// HTTP-level tests of the trip expense tracker (CRUD, filters, budget comparison, PDF, authorization). The repositories are replaced by a
// small in-memory store, so the real routes, auth, ownership middleware and services run.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({
    default: { findOwnedById: vi.fn(), findPublicById: vi.fn(), findSharedByToken: vi.fn() },
}));
vi.mock("../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findByTrip: vi.fn(), countByTrip: vi.fn(), findOwned: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), statsAll: vi.fn() },
}));
vi.mock("../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn(), save: vi.fn(), countAll: vi.fn() } }));
vi.mock("../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../src/repositories/challengeRepository.js", () => ({ default: { findByTripDayId: vi.fn() } }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/postCommentRepository.js", () => ({ default: { countByTrips: async () => ({}), countByTrip: async () => 0 } }));
vi.mock("../../src/repositories/postReactionRepository.js", () => ({ default: { statsByTrips: async () => ({}), typesByUser: async () => ({}) } }));
vi.mock("../../src/repositories/postLikeRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(), likedTripIds: vi.fn() },
}));
vi.mock("../../src/repositories/savedPostRepository.js", () => ({
    default: { add: vi.fn(), remove: vi.fn(), exists: vi.fn(), tripIdsByUser: vi.fn(), savedTripIds: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: postLikeRepository } = await import("../../src/repositories/postLikeRepository.js");
const { default: savedPostRepository } = await import("../../src/repositories/savedPostRepository.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripExpenseRepository } = await import("../../src/repositories/tripExpenseRepository.js");
const { default: tripBudgetEstimateRepository } = await import("../../src/repositories/tripBudgetEstimateRepository.js");
const { default: tripDayRepository } = await import("../../src/repositories/tripDayRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const STRANGER = "64b000000000000000000002";
const TRIP_ID = "64b0000000000000000000a1";
const OTHER_TRIP = "64b0000000000000000000a2"; // a second trip of the owner
const EXP_ID = "64b0000000000000000000b1";

const user = (id) => ({ _id: id, username: "u", isActive: "active", role: "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = (tripId = TRIP_ID) => `/trip-plan/${tripId}/expenses`;

let trips;
let expenses;
let seq;

beforeEach(() => {
    vi.resetAllMocks();
    userRepository.findCardsByIds.mockResolvedValue([]);
    postLikeRepository.exists.mockResolvedValue(false);
    postLikeRepository.countByTrip.mockResolvedValue(0);
    postLikeRepository.countByTrips.mockResolvedValue({});
    postLikeRepository.likedTripIds.mockResolvedValue([]);
    savedPostRepository.exists.mockResolvedValue(false);
    savedPostRepository.savedTripIds.mockResolvedValue([]);
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    userRepository.findById.mockImplementation(async (id) => user(id));

    seq = 0;
    trips = {
        [TRIP_ID]: { _id: TRIP_ID, userId: OWNER, status: "active", visibility: "public", nameTrip: "Da Lat" },
        [OTHER_TRIP]: { _id: OTHER_TRIP, userId: OWNER, status: "active", nameTrip: "Hue" },
    };
    expenses = [{
        _id: EXP_ID, tripId: TRIP_ID, userId: OWNER, name: "Taxi", amount: 100000, category: "transport",
        date: new Date("2026-03-02T00:00:00Z"), location: "", note: "", createdAt: new Date(1), updatedAt: new Date(1),
    }];
    const mine = (tripId, userId) => expenses.filter((e) => e.tripId === String(tripId) && e.userId === String(userId));

    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => {
        const t = trips[id];
        return t && String(t.userId) === String(userId) && t.status !== "delete" ? { ...t } : null;
    });
    tripBudgetEstimateRepository.findByTrip.mockResolvedValue(null);
    tripExpenseRepository.findByTrip.mockImplementation(async (tripId, userId, filter = {}) =>
        mine(tripId, userId)
            .filter((e) => (!filter.from || e.date >= filter.from) && (!filter.to || e.date <= filter.to) && (!filter.category || e.category === filter.category))
            .sort((a, b) => b.date - a.date));
    tripExpenseRepository.countByTrip.mockImplementation(async (tripId, userId) => mine(tripId, userId).length);
    tripExpenseRepository.findOwned.mockImplementation(async (id, tripId, userId) => mine(tripId, userId).find((e) => e._id === id) ?? null);
    tripExpenseRepository.create.mockImplementation(async (data) => {
        const expense = { _id: `64b0000000000000000001${String(++seq).padStart(2, "0")}`, ...data, createdAt: new Date(), updatedAt: new Date() };
        expenses.push(expense);
        return expense;
    });
    tripExpenseRepository.update.mockImplementation(async (id, data) => Object.assign(expenses.find((e) => e._id === id), data));
    tripExpenseRepository.remove.mockImplementation(async (id) => {
        expenses = expenses.filter((e) => e._id !== id);
    });
});

const payload = (extra = {}) => ({ name: "Pho", amount: 45000, category: "food", date: "2026-03-03", location: "Hanoi", note: "good", ...extra });
const as = (id) => ({ Authorization: auth(id) });

describe("trip expenses: CRUD by the owner", () => {
    it("lists the expenses with their total, without the owner id", async () => {
        const res = await request(app).get(base()).set(as(OWNER)).expect(200);
        expect(res.body).toMatchObject({ total: 100000, currency: "VND" });
        expect(res.body.expenses[0]).toMatchObject({ _id: EXP_ID, tripId: TRIP_ID, name: "Taxi", category: "transport", date: "2026-03-02" });
        expect(JSON.stringify(res.body)).not.toContain(OWNER);
    });

    it("creates an expense (trimmed), then it is listed and counted", async () => {
        const created = await request(app).post(base()).set(as(OWNER)).send(payload({ name: "  Pho  " })).expect(201);
        expect(created.body.expense).toMatchObject({ tripId: TRIP_ID, name: "Pho", amount: 45000, date: "2026-03-03", location: "Hanoi" });
        expect(tripExpenseRepository.create).toHaveBeenCalledWith(expect.objectContaining({ tripId: TRIP_ID, userId: OWNER }));

        const list = await request(app).get(base()).set(as(OWNER)).expect(200);
        expect(list.body.expenses.map((e) => e.name)).toEqual(["Pho", "Taxi"]);
        expect(list.body.total).toBe(145000);
    });

    it("edits an expense and the new values are read back", async () => {
        const res = await request(app).put(`${base()}/${EXP_ID}`).set(as(OWNER)).send(payload({ name: "Grab", amount: 120000, category: "transport" })).expect(200);
        expect(res.body.expense).toMatchObject({ _id: EXP_ID, name: "Grab", amount: 120000 });

        const list = await request(app).get(base()).set(as(OWNER)).expect(200);
        expect(list.body.total).toBe(120000);
    });

    it("deletes an expense", async () => {
        await request(app).delete(`${base()}/${EXP_ID}`).set(as(OWNER)).expect(200);
        const list = await request(app).get(base()).set(as(OWNER)).expect(200);
        expect(list.body).toMatchObject({ expenses: [], total: 0 });
    });

    it("an expense belongs to its own trip only", async () => {
        const other = await request(app).get(base(OTHER_TRIP)).set(as(OWNER)).expect(200);
        expect(other.body.expenses).toEqual([]);
        await request(app).put(`${base(OTHER_TRIP)}/${EXP_ID}`).set(as(OWNER)).send(payload()).expect(404);
        await request(app).delete(`${base(OTHER_TRIP)}/${EXP_ID}`).set(as(OWNER)).expect(404);
        expect(expenses).toHaveLength(1);
    });
});

describe("trip expenses: filters", () => {
    beforeEach(async () => {
        await request(app).post(base()).set(as(OWNER)).send(payload()).expect(201); // food, 03-03
        await request(app).post(base()).set(as(OWNER)).send(payload({ name: "Hotel", amount: 500000, category: "accommodation", date: "2026-03-05" })).expect(201);
    });

    it("filters by category", async () => {
        const res = await request(app).get(base()).query({ category: "food" }).set(as(OWNER)).expect(200);
        expect(res.body.expenses.map((e) => e.name)).toEqual(["Pho"]);
        expect(res.body.total).toBe(45000);
    });

    it("filters by a day range, both days included", async () => {
        const res = await request(app).get(base()).query({ from: "2026-03-03", to: "2026-03-05" }).set(as(OWNER)).expect(200);
        expect(res.body.expenses.map((e) => e.name)).toEqual(["Hotel", "Pho"]);
        const one = await request(app).get(base()).query({ from: "2026-03-05" }).set(as(OWNER)).expect(200);
        expect(one.body.expenses.map((e) => e.name)).toEqual(["Hotel"]);
    });

    it("combines the filters", async () => {
        const res = await request(app).get(base()).query({ from: "2026-03-03", category: "accommodation" }).set(as(OWNER)).expect(200);
        expect(res.body.expenses.map((e) => e.name)).toEqual(["Hotel"]);
    });

    it.each([["from=yesterday"], ["to=2026-02-30"], ["from=2026-03-05&to=2026-03-01"], ["category=gift"], ["category[$ne]=food"]])("rejects the filter %s", async (query) => {
        await request(app).get(`${base()}?${query}`).set(as(OWNER)).expect(400);
    });
});

describe("trip expenses: validation", () => {
    it.each([
        ["no amount", { amount: undefined }],
        ["zero", { amount: 0 }],
        ["negative", { amount: -10 }],
        ["text amount", { amount: "100" }],
        ["huge amount", { amount: 1e12 }],
        ["no name", { name: "   " }],
        ["bad category", { category: "gift" }],
        ["no date", { date: undefined }],
        ["impossible date", { date: "2026-02-30" }],
        ["date with time", { date: "2026-03-03T10:00:00Z" }],
        ["too long note", { note: "a".repeat(501) }],
        ["object as name", { name: { $ne: "x" } }],
    ])("rejects %s and writes nothing", async (_label, extra) => {
        await request(app).post(base()).set(as(OWNER)).send(payload(extra)).expect(400);
        await request(app).put(`${base()}/${EXP_ID}`).set(as(OWNER)).send(payload(extra)).expect(400);
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).not.toHaveBeenCalled();
        expect(expenses[0].name).toBe("Taxi");
    });

    it("ignores an owner or trip id sent in the body", async () => {
        await request(app).post(base()).set(as(OWNER)).send(payload({ userId: STRANGER, tripId: OTHER_TRIP })).expect(201);
        expect(tripExpenseRepository.create).toHaveBeenCalledWith(expect.objectContaining({ tripId: TRIP_ID, userId: OWNER }));
    });

    it("stops at the maximum number of expenses per trip", async () => {
        tripExpenseRepository.countByTrip.mockResolvedValue(1000);
        await request(app).post(base()).set(as(OWNER)).send(payload()).expect(400);
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });
});

describe("trip expenses: AI budget comparison", () => {
    const estimate = { total: 150000, source: "ai", updatedAt: new Date(), categories: [
        { key: "accommodation", amount: 0 }, { key: "food", amount: 50000 }, { key: "transport", amount: 100000 }, { key: "activities", amount: 0 }, { key: "other", amount: 0 },
    ] };

    it("without an estimate the summary only has the spending", async () => {
        const res = await request(app).get(`${base()}/summary`).set(as(OWNER)).expect(200);
        expect(res.body).toMatchObject({ total: 100000, budget: null, remaining: null, status: "none" });
    });

    it("compares with the estimate and shows what is left", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate);
        const res = await request(app).get(`${base()}/summary`).set(as(OWNER)).expect(200);
        expect(res.body).toMatchObject({ total: 100000, remaining: 50000, percentUsed: 67, status: "ok" });
        expect(res.body.budget).toMatchObject({ isEstimate: true, total: 150000 });
        expect(res.body.byDay).toEqual([{ date: "2026-03-02", total: 100000 }]);
    });

    it("warns once the spending goes over the budget, and the estimate is never written", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate);
        await request(app).post(base()).set(as(OWNER)).send(payload({ amount: 80000 })).expect(201);

        const res = await request(app).get(`${base()}/summary`).set(as(OWNER)).expect(200);

        expect(res.body).toMatchObject({ total: 180000, remaining: -30000, status: "over" });
        expect(res.body.comparison.find((c) => c.key === "food")).toMatchObject({ budget: 50000, spent: 80000, over: true });
        expect(tripBudgetEstimateRepository.save).not.toHaveBeenCalled();
    });
});

describe("trip expenses: PDF report", () => {
    it("downloads a PDF named after the trip", async () => {
        const res = await request(app).get(`${base()}/export-pdf`).query({ lang: "en" }).set(as(OWNER)).buffer(true)
            .parse((r, cb) => { const chunks = []; r.on("data", (c) => chunks.push(c)); r.on("end", () => cb(null, Buffer.concat(chunks))); })
            .expect(200);
        expect(res.headers["content-type"]).toContain("application/pdf");
        expect(res.headers["content-disposition"]).toContain("Da Lat expenses.pdf");
        expect(res.body.subarray(0, 5).toString()).toBe("%PDF-");
    });

    it("is not available to another user", async () => {
        await request(app).get(`${base()}/export-pdf`).set(as(STRANGER)).expect(404);
    });
});

describe("trip expenses: authorization", () => {
    it("without signing in every endpoint answers 401", async () => {
        await request(app).get(base()).expect(401);
        await request(app).get(`${base()}/summary`).expect(401);
        await request(app).get(`${base()}/export-pdf`).expect(401);
        await request(app).post(base()).send(payload()).expect(401);
        await request(app).put(`${base()}/${EXP_ID}`).send(payload()).expect(401);
        await request(app).delete(`${base()}/${EXP_ID}`).expect(401);
    });

    it("another user cannot read, add, edit or delete the expenses of the trip (404, nothing written)", async () => {
        await request(app).get(base()).set(as(STRANGER)).expect(404);
        await request(app).get(`${base()}/summary`).set(as(STRANGER)).expect(404);
        await request(app).post(base()).set(as(STRANGER)).send(payload()).expect(404);
        await request(app).put(`${base()}/${EXP_ID}`).set(as(STRANGER)).send(payload({ name: "hacked" })).expect(404);
        await request(app).delete(`${base()}/${EXP_ID}`).set(as(STRANGER)).expect(404);

        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).not.toHaveBeenCalled();
        expect(tripExpenseRepository.remove).not.toHaveBeenCalled();
        expect(expenses).toHaveLength(1);
        expect(expenses[0].name).toBe("Taxi");
    });

    it("a public trip does not open its expenses to others", async () => {
        expect(trips[TRIP_ID].visibility).toBe("public");
        await request(app).get(base()).set(as(STRANGER)).expect(404);
    });

    it("a user cannot touch an expense through a trip of their own", async () => {
        trips[OTHER_TRIP].userId = STRANGER;
        await request(app).put(`${base(OTHER_TRIP)}/${EXP_ID}`).set(as(STRANGER)).send(payload()).expect(404);
        await request(app).delete(`${base(OTHER_TRIP)}/${EXP_ID}`).set(as(STRANGER)).expect(404);
        expect(expenses).toHaveLength(1);
    });

    it("malformed ids never reach the database", async () => {
        await request(app).get(base("not-an-id")).set(as(OWNER)).expect(404);
        await request(app).put(`${base()}/not-an-id`).set(as(OWNER)).send(payload()).expect(404);
        await request(app).delete(`${base()}/%7B%22%24ne%22%3A1%7D`).set(as(OWNER)).expect(404);
        expect(tripExpenseRepository.findOwned).not.toHaveBeenCalled();
    });

    it("a deleted trip no longer gives access to its expenses", async () => {
        trips[TRIP_ID].status = "delete";
        await request(app).get(base()).set(as(OWNER)).expect(404);
    });

    it("expenses never leak into the public view of a public trip", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue({ ...trips[TRIP_ID], toObject: () => ({ ...trips[TRIP_ID] }) });
        tripDayRepository.findByTripId.mockResolvedValue([]);
        const res = await request(app).get(`/public-trip/${TRIP_ID}`).expect(200);
        expect(JSON.stringify(res.body)).not.toContain("Taxi");
        expect(tripExpenseRepository.findByTrip).not.toHaveBeenCalled();
    });
});
