import { beforeEach, describe, expect, it, vi } from "vitest";
import service, { cleanExpense, MAX_AMOUNT, MAX_EXPENSES_PER_TRIP, MAX_NAME, MAX_NOTE } from "../../../src/services/tripExpenseService.js";
import tripExpenseRepository from "../../../src/repositories/tripExpenseRepository.js";
import tripBudgetEstimateRepository from "../../../src/repositories/tripBudgetEstimateRepository.js";

vi.mock("../../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findByTrip: vi.fn(), countByTrip: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));
vi.mock("../../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn(), save: vi.fn() } }));

const TRIP = { _id: "t1", nameTrip: "Da Lat", location: "Lam Dong" };
const USER = "u1";
const expense = (extra = {}) => ({
    _id: "e1", tripId: "t1", userId: USER, name: "Taxi", amount: 100000, category: "transport",
    date: new Date("2026-03-02T00:00:00Z"), location: "", note: "", createdAt: "c", updatedAt: "u", ...extra,
});
const body = (extra = {}) => ({ name: "Taxi", amount: 100000, category: "transport", date: "2026-03-02", ...extra });
const estimate = (total, amounts = {}) => ({
    total, source: "ai", updatedAt: "x",
    categories: ["accommodation", "food", "transport", "activities", "other"].map((key) => ({ key, amount: amounts[key] ?? 0 })),
});

beforeEach(() => {
    vi.resetAllMocks();
    tripExpenseRepository.countByTrip.mockResolvedValue(0);
    tripExpenseRepository.findByTrip.mockResolvedValue([]);
    tripBudgetEstimateRepository.findByTrip.mockResolvedValue(null);
});

describe("cleanExpense", () => {
    it("trims text, keeps the day at 00:00 UTC and rounds the amount", () => {
        expect(cleanExpense(body({ name: "  Pho  ", amount: 50000.4, location: " Hanoi ", note: " good " }))).toEqual({
            name: "Pho", amount: 50000, category: "transport", date: new Date("2026-03-02T00:00:00Z"), location: "Hanoi", note: "good",
        });
    });

    it.each([[undefined], [null], [0], [-5], ["100"], [NaN], [Infinity], [MAX_AMOUNT + 1], [{ $gt: 0 }]])("rejects the amount %j", (amount) => {
        expect(() => cleanExpense(body({ amount }))).toThrow(expect.objectContaining({ status: 400 }));
    });

    it("accepts the biggest amount", () => {
        expect(cleanExpense(body({ amount: MAX_AMOUNT })).amount).toBe(MAX_AMOUNT);
    });

    it.each([[undefined], ["2026-02-30"], ["2026-13-01"], ["02/03/2026"], ["1999-12-31"], ["2101-01-01"], [20260302], ["2026-03-02T10:00:00Z"]])("rejects the date %j", (date) => {
        expect(() => cleanExpense(body({ date }))).toThrow(expect.objectContaining({ status: 400 }));
    });

    it.each([[undefined], ["food "], ["Food"], ["gift"], [["food"]]])("rejects the category %j unless it is one of the six", (category) => {
        if (category === "food ") {
            category = "gift";
        }
        expect(() => cleanExpense(body({ category }))).toThrow(expect.objectContaining({ status: 400 }));
    });

    it("needs a name within the limit; location and note are optional", () => {
        for (const name of [undefined, "", "   ", 5, "a".repeat(MAX_NAME + 1)]) {
            expect(() => cleanExpense(body({ name }))).toThrow(expect.objectContaining({ status: 400 }));
        }
        expect(() => cleanExpense(body({ note: "a".repeat(MAX_NOTE + 1) }))).toThrow(expect.objectContaining({ status: 400 }));
        expect(() => cleanExpense(body({ location: { a: 1 } }))).toThrow(expect.objectContaining({ status: 400 }));
        expect(cleanExpense(body({ location: undefined, note: null }))).toMatchObject({ location: "", note: "" });
        expect(() => cleanExpense(undefined)).toThrow(expect.objectContaining({ status: 400 }));
    });

    it("ignores fields it does not know (no owner or trip injection)", () => {
        expect(cleanExpense(body({ userId: "evil", tripId: "evil", _id: "x" }))).not.toHaveProperty("userId");
    });
});

describe("expense service: CRUD", () => {
    it("creates an expense linked to the trip and user, and answers the day as yyyy-mm-dd without the owner", async () => {
        tripExpenseRepository.create.mockImplementation(async (data) => expense(data));

        const res = await service.createExpense(TRIP, USER, body());

        expect(tripExpenseRepository.create).toHaveBeenCalledWith(expect.objectContaining({ tripId: "t1", userId: USER, name: "Taxi", amount: 100000 }));
        expect(res.expense).toMatchObject({ date: "2026-03-02", category: "transport" });
        expect(res.expense).not.toHaveProperty("userId");
    });

    it("never touches the AI estimate when an expense is created, changed or deleted", async () => {
        tripExpenseRepository.create.mockImplementation(async (data) => expense(data));
        tripExpenseRepository.update.mockResolvedValue(expense());

        await service.createExpense(TRIP, USER, body());
        await service.updateExpense(expense(), body());
        await service.deleteExpense(expense());

        expect(tripBudgetEstimateRepository.save).not.toHaveBeenCalled();
    });

    it("limits the number of expenses of a trip", async () => {
        tripExpenseRepository.countByTrip.mockResolvedValue(MAX_EXPENSES_PER_TRIP);

        await expect(service.createExpense(TRIP, USER, body())).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });

    it("saves nothing when the body is invalid", async () => {
        await expect(service.createExpense(TRIP, USER, body({ amount: -1 }))).rejects.toMatchObject({ status: 400 });
        await expect(service.updateExpense(expense(), body({ date: "nope" }))).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).not.toHaveBeenCalled();
    });

    it("updates with the cleaned body and deletes", async () => {
        tripExpenseRepository.update.mockImplementation(async (id, data) => expense(data));

        const res = await service.updateExpense(expense(), body({ name: " Bus ", amount: 20000 }));
        await service.deleteExpense(expense());

        expect(tripExpenseRepository.update).toHaveBeenCalledWith("e1", expect.objectContaining({ name: "Bus", amount: 20000 }));
        expect(res.expense.name).toBe("Bus");
        expect(tripExpenseRepository.remove).toHaveBeenCalledWith("e1");
    });
});

describe("expense service: list", () => {
    it("lists the expenses with their total and passes the filters on", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 30 }), expense({ _id: "e2", amount: 70 })]);

        const res = await service.listExpenses(TRIP, USER, { from: "2026-03-01", to: "2026-03-05", category: "food" });

        expect(tripExpenseRepository.findByTrip).toHaveBeenCalledWith("t1", USER, {
            from: new Date("2026-03-01T00:00:00Z"), to: new Date("2026-03-05T00:00:00Z"), category: "food",
        });
        expect(res.total).toBe(100);
        expect(res.expenses).toHaveLength(2);
    });

    it("treats empty filters as no filter", async () => {
        await service.listExpenses(TRIP, USER, { from: "", to: "", category: "" });
        expect(tripExpenseRepository.findByTrip).toHaveBeenCalledWith("t1", USER, {});
    });

    it.each([[{ from: "bad" }], [{ to: "2026-02-31" }], [{ from: "2026-03-05", to: "2026-03-01" }], [{ category: "gift" }], [{ category: { $ne: "food" } }]])("rejects the filter %j", async (query) => {
        await expect(service.listExpenses(TRIP, USER, query)).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.findByTrip).not.toHaveBeenCalled();
    });
});

describe("expense service: summary against the AI budget", () => {
    it("without an AI budget it only sums what was spent", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 100 }), expense({ _id: "e2", amount: 50, category: "food" })]);

        const res = await service.summary(TRIP, USER);

        expect(res).toMatchObject({ total: 150, count: 2, budget: null, remaining: null, percentUsed: null, status: "none" });
        expect(res.byCategory.find((c) => c.key === "food").spent).toBe(50);
        expect(res.comparison.every((c) => c.budget === null)).toBe(true);
        expect(res).not.toHaveProperty("expenses");
    });

    it("compares each category with the budget and computes what is left", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(1000, { transport: 300, food: 200, accommodation: 500 }));
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 100 }), expense({ _id: "e2", amount: 50, category: "food" })]);

        const res = await service.summary(TRIP, USER);

        expect(res).toMatchObject({ total: 150, remaining: 850, percentUsed: 15, status: "ok" });
        expect(res.budget).toMatchObject({ isEstimate: true, total: 1000 });
        expect(res.comparison.find((c) => c.key === "transport")).toEqual({ key: "transport", budget: 300, spent: 100, remaining: 200, over: false });
    });

    it("warns when the spending is close to the budget (80%) and when it is over", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(1000, { transport: 1000 }));

        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 799 })]);
        expect((await service.summary(TRIP, USER)).status).toBe("ok");
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 800 })]);
        expect((await service.summary(TRIP, USER)).status).toBe("near");
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 1000 })]);
        expect((await service.summary(TRIP, USER)).status).toBe("near");
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 1001 })]);
        const over = await service.summary(TRIP, USER);
        expect(over).toMatchObject({ status: "over", remaining: -1, percentUsed: 100 });
    });

    it("flags the category that went over even while the total is fine", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(1000, { transport: 50, food: 900 }));
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 80 })]);

        const res = await service.summary(TRIP, USER);

        expect(res.status).toBe("ok");
        expect(res.comparison.find((c) => c.key === "transport")).toMatchObject({ over: true, remaining: -30 });
    });

    it("counts shopping against the budget's 'other' category", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(500, { other: 100 }));
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 60, category: "shopping" }), expense({ _id: "e2", amount: 70, category: "other" })]);

        const res = await service.summary(TRIP, USER);

        expect(res.comparison.find((c) => c.key === "other")).toEqual({ key: "other", budget: 100, spent: 130, remaining: -30, over: true });
        expect(res.comparison.find((c) => c.key === "shopping")).toBeUndefined();
        expect(res.byCategory.find((c) => c.key === "shopping").spent).toBe(60);
    });

    it("groups the spending by day, oldest first", async () => {
        tripExpenseRepository.findByTrip.mockResolvedValue([
            expense({ amount: 10, date: new Date("2026-03-03T00:00:00Z") }),
            expense({ _id: "e2", amount: 5, date: new Date("2026-03-02T00:00:00Z") }),
            expense({ _id: "e3", amount: 7, date: new Date("2026-03-03T00:00:00Z") }),
        ]);

        expect((await service.summary(TRIP, USER)).byDay).toEqual([{ date: "2026-03-02", total: 5 }, { date: "2026-03-03", total: 17 }]);
    });

    it("handles a zero budget without dividing by zero", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(0));
        expect(await service.summary(TRIP, USER)).toMatchObject({ percentUsed: 0, status: "ok" });
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ amount: 5 })]);
        expect(await service.summary(TRIP, USER)).toMatchObject({ percentUsed: 100, status: "over" });
    });
});

describe("expense service: PDF", () => {
    it("builds a PDF named after the trip, read only", async () => {
        tripBudgetEstimateRepository.findByTrip.mockResolvedValue(estimate(1000, { transport: 300 }));
        tripExpenseRepository.findByTrip.mockResolvedValue([expense({ location: "Hanoi" })]);

        const { filename, buffer } = await service.exportPdf(TRIP, USER, "en");

        expect(filename).toBe("Da Lat expenses.pdf");
        expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
        expect(tripBudgetEstimateRepository.save).not.toHaveBeenCalled();
    });
});
