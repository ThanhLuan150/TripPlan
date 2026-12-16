// TRIP-003: HTTP-level tests of group expense splitting: who paid, equal / custom split, balances, marking debts as
// paid, the settlement history, authorization (owner / EDIT / VIEW / stranger) and the admin dispute tools. The repositories
// are replaced by a small in-memory store, so the real routes, auth, access middleware and services run.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn() } }));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn(), findByTrip: vi.fn() } }));
vi.mock("../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findByTrip: vi.fn(), countByTrip: vi.fn(), findOwned: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), statsAll: vi.fn(), findShared: vi.fn(), countShared: vi.fn(), findSharedById: vi.fn() },
}));
vi.mock("../../src/repositories/tripSettlementRepository.js", () => ({ default: { findByTrip: vi.fn(), findOne: vi.fn(), create: vi.fn(), markVoided: vi.fn(), statsAll: vi.fn() } }));
vi.mock("../../src/repositories/tripBudgetEstimateRepository.js", () => ({ default: { findByTrip: vi.fn() } }));
vi.mock("../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripPlanRepository } = await import("../../src/repositories/tripPlanRepository.js");
const { default: tripMemberRepository } = await import("../../src/repositories/tripMemberRepository.js");
const { default: tripExpenseRepository } = await import("../../src/repositories/tripExpenseRepository.js");
const { default: tripSettlementRepository } = await import("../../src/repositories/tripSettlementRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const OWNER = "64b000000000000000000001";
const EDITOR = "64b000000000000000000002";
const VIEWER = "64b000000000000000000003";
const STRANGER = "64b000000000000000000004";
const ADMIN = "64b000000000000000000009";
const TRIP_ID = "64b0000000000000000000a1";
const roleOf = { [ADMIN]: "admin" };
const account = (id) => ({ _id: id, username: `u${id.slice(-1)}`, isActive: "active", role: roleOf[id] ?? "user", refreshToken: generateRefreshToken({ _id: id }) });
const auth = (id) => `Bearer ${generateAccessToken({ _id: id })}`;
const base = `/trip-plan/${TRIP_ID}/split`;
const trip = { _id: TRIP_ID, userId: OWNER, nameTrip: "Da Lat", status: "active" };
const memberships = { [EDITOR]: { role: "edit" }, [VIEWER]: { role: "view" } };

let expenses;
let settlements;
let seq;

const send = (method, path, who, body) => {
    const r = request(app)[method](path);
    if (who) r.set("Authorization", auth(who));
    return body ? r.send(body) : r;
};
const dinner = (extra = {}) => ({ name: "Dinner", amount: 90000, category: "food", date: "2026-03-02", splitType: "equal", ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    seq = 0;
    expenses = [];
    settlements = [];
    userRepository.findById.mockImplementation(async (id) => account(id));
    userRepository.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, username: `u${String(id).slice(-1)}`, fullname: `User ${String(id).slice(-1)}`, image: "" })));
    tripPlanRepository.findOwnedById.mockImplementation(async (id, userId) => (id === TRIP_ID && userId === OWNER ? trip : null));
    tripPlanRepository.findById.mockImplementation(async (id) => (id === TRIP_ID ? trip : null));
    tripMemberRepository.findOne.mockImplementation(async (tripId, userId) => (tripId === TRIP_ID ? memberships[userId] ?? null : null));
    tripMemberRepository.findByTrip.mockResolvedValue([{ userId: EDITOR, role: "edit" }, { userId: VIEWER, role: "view" }]);

    tripExpenseRepository.findShared.mockImplementation(async () => [...expenses].reverse());
    tripExpenseRepository.countShared.mockImplementation(async () => expenses.length);
    tripExpenseRepository.findSharedById.mockImplementation(async (id) => expenses.find((e) => String(e._id) === id) ?? null);
    tripExpenseRepository.create.mockImplementation(async (data) => {
        const expense = { _id: `64b0000000000000000001${String(++seq).padStart(2, "0")}`, ...data, createdAt: new Date(), updatedAt: new Date() };
        expenses.push(expense);
        return expense;
    });
    tripExpenseRepository.update.mockImplementation(async (id, data) => Object.assign(expenses.find((e) => String(e._id) === String(id)), data));
    tripExpenseRepository.remove.mockImplementation(async (id) => {
        expenses = expenses.filter((e) => String(e._id) !== String(id));
    });
    tripExpenseRepository.statsAll.mockResolvedValue({ count: 0, users: 0, shared: 3 });
    tripSettlementRepository.findByTrip.mockImplementation(async () => [...settlements].reverse());
    tripSettlementRepository.findOne.mockImplementation(async (id) => settlements.find((s) => String(s._id) === id) ?? null);
    tripSettlementRepository.create.mockImplementation(async (data) => {
        const settlement = { _id: `64b0000000000000000002${String(++seq).padStart(2, "0")}`, status: "paid", createdAt: new Date(), ...data };
        settlements.push(settlement);
        return settlement;
    });
    tripSettlementRepository.markVoided.mockImplementation(async (id, voidedBy) => {
        const settlement = settlements.find((s) => String(s._id) === String(id) && s.status === "paid");
        return settlement ? Object.assign(settlement, { status: "voided", voidedBy, voidedAt: new Date() }) : null;
    });
    tripSettlementRepository.statsAll.mockResolvedValue({ paid: 2, voided: 1, paidAmount: 500 });
});

const ENDPOINTS = [
    ["get", `${base}/expenses`],
    ["post", `${base}/expenses`, dinner()],
    ["get", `${base}/expenses/64b0000000000000000001aa`],
    ["put", `${base}/expenses/64b0000000000000000001aa`, dinner()],
    ["delete", `${base}/expenses/64b0000000000000000001aa`],
    ["get", `${base}/balances`],
    ["get", `${base}/settlements`],
    ["post", `${base}/settlements`, { from: EDITOR, to: OWNER }],
    ["post", `${base}/settlements/64b0000000000000000002aa/void`],
];

describe("access: only the people of the trip", () => {
    it.each(ENDPOINTS)("%s %s needs sign-in", async (method, path, body) => {
        expect((await send(method, path, null, body)).status).toBe(401);
    });

    it.each(ENDPOINTS)("%s %s: a stranger gets 404 and nothing is written", async (method, path, body) => {
        expect((await send(method, path, STRANGER, body)).status).toBe(404);
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
        expect(tripExpenseRepository.update).not.toHaveBeenCalled();
        expect(tripExpenseRepository.remove).not.toHaveBeenCalled();
        expect(tripSettlementRepository.create).not.toHaveBeenCalled();
        expect(tripSettlementRepository.markVoided).not.toHaveBeenCalled();
    });

    it("a trip that does not exist is a 404, a bad id too", async () => {
        expect((await send("get", "/trip-plan/64b0000000000000000000ff/split/balances", OWNER)).status).toBe(404);
        expect((await send("get", "/trip-plan/nope/split/balances", OWNER)).status).toBe(404);
    });

    it.each([[OWNER], [EDITOR], [VIEWER]])("member %s can read the balances", async (who) => {
        expect((await send("get", `${base}/balances`, who)).status).toBe(200);
        expect((await send("get", `${base}/expenses`, who)).status).toBe(200);
        expect((await send("get", `${base}/settlements`, who)).status).toBe(200);
    });
});

describe("equal split", () => {
    it("splits among every member by default, the remainder going to the first people", async () => {
        const res = await send("post", `${base}/expenses`, OWNER, dinner({ amount: 100000 }));

        expect(res.status).toBe(201);
        expect(res.body.expense.splitType).toBe("equal");
        expect(res.body.expense.paidBy.id).toBe(OWNER);
        expect(res.body.expense.shares.map((s) => s.amount)).toEqual([33334, 33333, 33333]);
        expect(res.body.expense.shares.reduce((sum, s) => sum + s.amount, 0)).toBe(100000);
    });

    it("splits among the chosen participants and records who really paid", async () => {
        const res = await send("post", `${base}/expenses`, EDITOR, dinner({ amount: 50000, paidBy: VIEWER, participants: [OWNER, VIEWER] }));

        expect(res.status).toBe(201);
        expect(res.body.expense.paidBy.id).toBe(VIEWER);
        expect(res.body.expense.createdBy.id).toBe(EDITOR);
        expect(res.body.expense.shares.map((s) => [s.user.id, s.amount])).toEqual([[OWNER, 25000], [VIEWER, 25000]]);
    });

    it("a VIEW member can record an expense too (they take part in the money)", async () => {
        expect((await send("post", `${base}/expenses`, VIEWER, dinner())).status).toBe(201);
    });
});

describe("custom split", () => {
    it("keeps the amounts of each person", async () => {
        const res = await send("post", `${base}/expenses`, OWNER, dinner({ splitType: "custom", amount: 100000, participants: [{ userId: OWNER, amount: 20000 }, { userId: EDITOR, amount: 80000 }] }));

        expect(res.status).toBe(201);
        expect(res.body.expense.shares.map((s) => [s.user.id, s.amount])).toEqual([[OWNER, 20000], [EDITOR, 80000]]);
    });

    it.each([
        ["shares that do not add up", { splitType: "custom", participants: [{ userId: OWNER, amount: 1 }, { userId: EDITOR, amount: 1 }] }, "INVALID_SHARES"],
        ["a person outside the trip", { splitType: "custom", participants: [{ userId: STRANGER, amount: 90000 }] }, "NOT_A_MEMBER"],
        ["a payer outside the trip", { paidBy: STRANGER }, "NOT_A_MEMBER"],
        ["an unknown split type", { splitType: "percent" }, "INVALID_SPLIT"],
        ["a participant listed twice", { participants: [OWNER, OWNER] }, "INVALID_PARTICIPANTS"],
        ["an amount of 0", { amount: 0 }, undefined],
    ])("rejects %s with 400 and saves nothing", async (_name, extra, code) => {
        const res = await send("post", `${base}/expenses`, OWNER, dinner(extra));
        expect(res.status).toBe(400);
        if (code) expect(res.body.code).toBe(code);
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });
});

describe("balances: who paid, who owes, who owes whom", () => {
    it("shows what each person paid and owes and the debts", async () => {
        await send("post", `${base}/expenses`, OWNER, dinner({ amount: 90000 })); // owner paid, 30000 each
        await send("post", `${base}/expenses`, EDITOR, dinner({ name: "Taxi", amount: 30000, participants: [EDITOR, VIEWER] })); // editor paid, 15000 each

        const res = await send("get", `${base}/balances`, VIEWER);

        expect(res.status).toBe(200);
        const row = (id) => res.body.members.find((m) => m.user.id === id);
        expect(row(OWNER)).toMatchObject({ paid: 90000, owed: 30000, net: 60000, status: "owed" });
        expect(row(EDITOR)).toMatchObject({ paid: 30000, owed: 45000, net: -15000, status: "owes" });
        expect(row(VIEWER)).toMatchObject({ paid: 0, owed: 45000, net: -45000, status: "owes" });
        expect(res.body.total).toBe(120000);
        expect(res.body.debts.map((d) => [d.from.id, d.to.id, d.amount])).toEqual([[VIEWER, OWNER, 45000], [EDITOR, OWNER, 15000]]);
        expect(res.body.mine.map((d) => d.from.id)).toEqual([VIEWER]);
        expect(res.body.allSettled).toBe(false);
    });

    it("lists the group expenses and one with its shares", async () => {
        const created = await send("post", `${base}/expenses`, OWNER, dinner());
        const list = await send("get", `${base}/expenses`, EDITOR);
        expect(list.body.total).toBe(90000);
        expect(list.body.expenses).toHaveLength(1);

        const one = await send("get", `${base}/expenses/${created.body.expense._id}`, VIEWER);
        expect(one.status).toBe(200);
        expect(one.body.expense.shares).toHaveLength(3);
        expect((await send("get", `${base}/expenses/64b0000000000000000001aa`, VIEWER)).status).toBe(404);
    });

    it("a group expense never shows in the personal tracker of the owner (the personal repository is not touched)", async () => {
        await send("post", `${base}/expenses`, OWNER, dinner());
        expect(tripExpenseRepository.findByTrip).not.toHaveBeenCalled();
        expect(tripExpenseRepository.create.mock.calls[0][0]).toMatchObject({ splitType: "equal", userId: OWNER, tripId: TRIP_ID });
    });
});

describe("editing and deleting an expense", () => {
    it("the author and the owner can, another member gets 403", async () => {
        const created = await send("post", `${base}/expenses`, EDITOR, dinner());
        const id = created.body.expense._id;

        expect((await send("put", `${base}/expenses/${id}`, VIEWER, dinner())).status).toBe(403);
        expect((await send("delete", `${base}/expenses/${id}`, VIEWER)).status).toBe(403);
        expect(tripExpenseRepository.remove).not.toHaveBeenCalled();

        const updated = await send("put", `${base}/expenses/${id}`, EDITOR, dinner({ amount: 60000, participants: [OWNER, EDITOR] }));
        expect(updated.status).toBe(200);
        expect(updated.body.expense.shares.map((s) => s.amount)).toEqual([30000, 30000]);

        expect((await send("delete", `${base}/expenses/${id}`, OWNER)).status).toBe(200);
        expect(expenses).toHaveLength(0);
    });
});

describe("settling debts", () => {
    beforeEach(async () => {
        await send("post", `${base}/expenses`, OWNER, dinner({ amount: 90000 })); // editor and viewer each owe the owner 30000
    });

    it("the debtor marks the whole debt as paid; the balance clears and it shows in the history", async () => {
        const res = await send("post", `${base}/settlements`, EDITOR, { from: EDITOR, to: OWNER });

        expect(res.status).toBe(201);
        expect(res.body.settlement).toMatchObject({ status: "paid", amount: 30000, from: { id: EDITOR }, to: { id: OWNER } });

        const balances = await send("get", `${base}/balances`, OWNER);
        expect(balances.body.members.find((m) => m.user.id === EDITOR)).toMatchObject({ net: 0, status: "settled" });
        expect(balances.body.debts.map((d) => d.from.id)).toEqual([VIEWER]);
        expect(balances.body.settledAmount).toBe(30000);

        const history = await send("get", `${base}/settlements`, VIEWER);
        expect(history.body.items).toHaveLength(1);
        expect(history.body.items[0].status).toBe("paid");
    });

    it("the creditor can confirm a part of the debt, and the rest stays owed", async () => {
        const res = await send("post", `${base}/settlements`, OWNER, { from: VIEWER, to: OWNER, amount: 10000, note: "cash" });
        expect(res.status).toBe(201);
        const balances = await send("get", `${base}/balances`, EDITOR);
        expect(balances.body.debts.find((d) => d.from.id === VIEWER).amount).toBe(20000);
    });

    it("refuses too much, no debt, a stranger as payer, and a member who is not involved (403)", async () => {
        expect((await send("post", `${base}/settlements`, EDITOR, { from: EDITOR, to: OWNER, amount: 30001 })).status).toBe(400);
        expect((await send("post", `${base}/settlements`, OWNER, { from: OWNER, to: EDITOR })).body.code).toBe("NO_DEBT");
        expect((await send("post", `${base}/settlements`, OWNER, { from: STRANGER, to: OWNER })).body.code).toBe("NOT_A_MEMBER");
        expect((await send("post", `${base}/settlements`, VIEWER, { from: EDITOR, to: OWNER })).status).toBe(403);
        expect(settlements).toHaveLength(0);
    });

    it("a dispute: the payment is undone, stays in the history as voided and the debt comes back", async () => {
        const paid = await send("post", `${base}/settlements`, EDITOR, { from: EDITOR, to: OWNER });
        const id = paid.body.settlement.id;

        expect((await send("post", `${base}/settlements/${id}/void`, VIEWER)).status).toBe(403);
        const voided = await send("post", `${base}/settlements/${id}/void`, OWNER);
        expect(voided.status).toBe(200);
        expect(voided.body.settlement).toMatchObject({ status: "voided", voidedBy: { id: OWNER } });
        expect((await send("post", `${base}/settlements/${id}/void`, OWNER)).status).toBe(409);

        const balances = await send("get", `${base}/balances`, OWNER);
        expect(balances.body.debts).toHaveLength(2);
        const history = await send("get", `${base}/settlements`, OWNER);
        expect(history.body.items.map((i) => i.status)).toEqual(["voided"]);
        expect((await send("post", `${base}/settlements/64b0000000000000000002aa/void`, OWNER)).status).toBe(404);
    });
});

describe("admin: dispute tools", () => {
    const admin = `/admin/trips/${TRIP_ID}/split`;

    it("an admin sees balances, expenses and history; users and anonymous callers cannot", async () => {
        await send("post", `${base}/expenses`, OWNER, dinner());
        const res = await send("get", admin, ADMIN);
        expect(res.status).toBe(200);
        expect(res.body.expenses).toHaveLength(1);
        expect(res.body.members).toHaveLength(3);
        expect(res.body.settlements).toEqual([]);
        expect((await send("get", admin, OWNER)).status).toBe(403);
        expect((await send("get", admin, null)).status).toBe(401);
    });

    it("an admin removes a wrong expense (logged) and the balances follow", async () => {
        const created = await send("post", `${base}/expenses`, EDITOR, dinner());
        const url = `${admin}/expenses/${created.body.expense._id}`;

        expect((await send("delete", url, OWNER)).status).toBe(403);
        const res = await send("delete", url, ADMIN);
        expect(res.status).toBe(200);
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "removeGroupExpense", level: "warning" }));
        expect(expenses).toHaveLength(0);
        expect((await send("delete", url, ADMIN)).status).toBe(404);
    });

    it("an admin undoes a disputed payment (logged)", async () => {
        await send("post", `${base}/expenses`, OWNER, dinner());
        const paid = await send("post", `${base}/settlements`, EDITOR, { from: EDITOR, to: OWNER });
        const url = `${admin}/settlements/${paid.body.settlement.id}/void`;

        expect((await send("post", url, EDITOR)).status).toBe(403);
        const res = await send("post", url, ADMIN);
        expect(res.status).toBe(200);
        expect(res.body.settlement.status).toBe("voided");
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "voidSettlement" }));
    });

    it("gives counts only to an admin; an unknown trip is a 404", async () => {
        const res = await send("get", "/admin/split/stats", ADMIN);
        expect(res.body).toEqual({ groupExpenses: 3, settlements: 2, voidedSettlements: 1, settledAmount: 500 });
        expect((await send("get", "/admin/split/stats", OWNER)).status).toBe(403);
        expect((await send("get", "/admin/trips/64b0000000000000000000ff/split", ADMIN)).status).toBe(404);
    });
});
