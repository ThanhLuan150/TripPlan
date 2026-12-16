import { beforeEach, describe, expect, it, vi } from "vitest";
import service, { cleanSplitExpense, MAX_SHARED_EXPENSES_PER_TRIP } from "../../../src/services/tripSplitService.js";
import tripExpenseRepository from "../../../src/repositories/tripExpenseRepository.js";
import tripSettlementRepository from "../../../src/repositories/tripSettlementRepository.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";
import userRepository from "../../../src/repositories/userRepository.js";

vi.mock("../../../src/repositories/tripExpenseRepository.js", () => ({
    default: { findShared: vi.fn(), countShared: vi.fn(), findSharedById: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), statsAll: vi.fn() },
}));
vi.mock("../../../src/repositories/tripSettlementRepository.js", () => ({
    default: { findByTrip: vi.fn(), findOne: vi.fn(), create: vi.fn(), markVoided: vi.fn(), statsAll: vi.fn() },
}));
vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({ default: { findByTrip: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));

// real object ids: the service checks their format
const A = "64b000000000000000000001"; // owner
const B = "64b000000000000000000002"; // member (edit)
const C = "64b000000000000000000003"; // member (view)
const X = "64b0000000000000000000ff"; // a stranger
const TRIP = { _id: "64b0000000000000000000a1", userId: A, nameTrip: "Da Lat" };
const MEMBERS = [A, B, C];

const body = (extra = {}) => ({ name: "Dinner", amount: 100000, category: "food", date: "2026-03-02", splitType: "equal", ...extra });
const stored = (extra = {}) => ({
    _id: "64b0000000000000000000b1", tripId: TRIP._id, userId: A, paidBy: A, name: "Dinner", amount: 90000, category: "food",
    date: new Date("2026-03-02T00:00:00Z"), location: "", note: "", splitType: "equal",
    shares: [{ userId: A, amount: 30000 }, { userId: B, amount: 30000 }, { userId: C, amount: 30000 }], createdAt: "c", updatedAt: "u", ...extra,
});
const settlement = (extra = {}) => ({
    _id: "64b0000000000000000000c1", tripId: TRIP._id, fromUserId: B, toUserId: A, amount: 30000, note: "", status: "paid", createdBy: B, createdAt: "c", ...extra,
});

beforeEach(() => {
    vi.resetAllMocks();
    tripMemberRepository.findByTrip.mockResolvedValue([{ userId: B }, { userId: C }]);
    userRepository.findCardsByIds.mockImplementation(async (ids) => ids.map((id) => ({ _id: id, fullname: `Name ${id.slice(-2)}`, username: `u${id.slice(-2)}`, image: "" })));
    tripExpenseRepository.countShared.mockResolvedValue(0);
    tripExpenseRepository.findShared.mockResolvedValue([]);
    tripSettlementRepository.findByTrip.mockResolvedValue([]);
});

describe("cleanSplitExpense", () => {
    it("equal split: everybody on the trip when no participants are given, payer defaults to the actor", () => {
        const result = cleanSplitExpense(body({ amount: 100000 }), MEMBERS, B);
        expect(result.paidBy).toBe(B);
        expect(result.splitType).toBe("equal");
        expect(result.shares).toEqual([{ userId: A, amount: 33334 }, { userId: B, amount: 33333 }, { userId: C, amount: 33333 }]);
    });

    it("equal split among the chosen participants only", () => {
        const result = cleanSplitExpense(body({ amount: 50000, participants: [A, C], paidBy: C }), MEMBERS, B);
        expect(result.paidBy).toBe(C);
        expect(result.shares).toEqual([{ userId: A, amount: 25000 }, { userId: C, amount: 25000 }]);
    });

    it("custom split keeps the amounts when they add up", () => {
        const result = cleanSplitExpense(body({ splitType: "custom", amount: 100000, participants: [{ userId: A, amount: 70000 }, { userId: B, amount: 30000 }] }), MEMBERS, A);
        expect(result.shares).toEqual([{ userId: A, amount: 70000 }, { userId: B, amount: 30000 }]);
    });

    it.each([
        ["an unknown split type", { splitType: "percent" }, "INVALID_SPLIT"],
        ["no split type", { splitType: undefined }, "INVALID_SPLIT"],
        ["a payer outside the trip", { paidBy: X }, "NOT_A_MEMBER"],
        ["a payer that is not an id", { paidBy: "nope" }, "NOT_A_MEMBER"],
        ["a payer that is an operator object", { paidBy: { $ne: A } }, "NOT_A_MEMBER"],
        ["a participant outside the trip", { participants: [A, X] }, "NOT_A_MEMBER"],
        ["an empty participant list", { participants: [] }, "INVALID_PARTICIPANTS"],
        ["a participant twice", { participants: [A, A] }, "INVALID_PARTICIPANTS"],
        ["participants that are not ids", { participants: [1, 2] }, "INVALID_PARTICIPANTS"],
        ["custom shares that do not add up", { splitType: "custom", participants: [{ userId: A, amount: 1 }, { userId: B, amount: 2 }] }, "INVALID_SHARES"],
        ["custom shares with a zero share", { splitType: "custom", participants: [{ userId: A, amount: 100000 }, { userId: B, amount: 0 }] }, "INVALID_SHARES"],
        ["custom shares of a stranger", { splitType: "custom", participants: [{ userId: X, amount: 100000 }] }, "NOT_A_MEMBER"],
        ["custom without participants", { splitType: "custom" }, "INVALID_PARTICIPANTS"],
    ])("rejects %s", (_name, extra, code) => {
        expect(() => cleanSplitExpense(body(extra), MEMBERS, A)).toThrow(expect.objectContaining({ status: 400, body: { code } }));
    });

    it("still validates the expense itself", () => {
        expect(() => cleanSplitExpense(body({ amount: 0 }), MEMBERS, A)).toThrow(expect.objectContaining({ status: 400 }));
        expect(() => cleanSplitExpense(body({ name: " " }), MEMBERS, A)).toThrow(expect.objectContaining({ status: 400 }));
    });
});

describe("expenses", () => {
    it("creates a group expense recorded by the actor", async () => {
        tripExpenseRepository.create.mockImplementation(async (data) => ({ _id: "e", ...data, createdAt: "c", updatedAt: "u" }));

        const result = await service.createExpense(TRIP, { _id: B }, body({ amount: 90000, paidBy: A }));

        const saved = tripExpenseRepository.create.mock.calls[0][0];
        expect(saved).toMatchObject({ tripId: TRIP._id, userId: B, paidBy: A, splitType: "equal" });
        expect(saved.shares.reduce((sum, s) => sum + s.amount, 0)).toBe(90000);
        expect(result.expense.paidBy).toMatchObject({ id: A });
        expect(result.expense.createdBy).toMatchObject({ id: B });
        expect(result.expense.shares).toHaveLength(3);
    });

    it("refuses an expense beyond the limit and one with an invalid split (nothing is saved)", async () => {
        tripExpenseRepository.countShared.mockResolvedValue(MAX_SHARED_EXPENSES_PER_TRIP);
        await expect(service.createExpense(TRIP, { _id: A }, body())).rejects.toMatchObject({ status: 400, body: { code: "LIMIT" } });
        tripExpenseRepository.countShared.mockResolvedValue(0);
        await expect(service.createExpense(TRIP, { _id: A }, body({ paidBy: X }))).rejects.toMatchObject({ status: 400 });
        expect(tripExpenseRepository.create).not.toHaveBeenCalled();
    });

    it("lists the group expenses with a total, and shows one with its shares", async () => {
        tripExpenseRepository.findShared.mockResolvedValue([stored(), stored({ _id: "64b0000000000000000000b2", amount: 10 })]);
        const list = await service.listExpenses(TRIP);
        expect(list.total).toBe(90010);
        expect(list.expenses[0]).toMatchObject({ date: "2026-03-02", splitType: "equal", paidBy: { id: A, fullname: "Name 01" } });

        tripExpenseRepository.findSharedById.mockResolvedValue(stored());
        const one = await service.getExpense(TRIP, "64b0000000000000000000b1");
        expect(one.expense.shares.map((s) => s.user.id)).toEqual([A, B, C]);
        expect(tripExpenseRepository.findSharedById).toHaveBeenCalledWith("64b0000000000000000000b1", TRIP._id);
    });

    it("404 for an expense that is not in this trip's group expenses (or a bad id)", async () => {
        tripExpenseRepository.findSharedById.mockResolvedValue(null);
        await expect(service.getExpense(TRIP, "64b0000000000000000000b1")).rejects.toMatchObject({ status: 404 });
        await expect(service.getExpense(TRIP, "nope")).rejects.toMatchObject({ status: 404 });
        await expect(service.updateExpense(TRIP, { _id: A }, "nope", body())).rejects.toMatchObject({ status: 404 });
        await expect(service.deleteExpense(TRIP, { _id: A }, "nope")).rejects.toMatchObject({ status: 404 });
    });

    it("the author and the owner can change an expense, another member cannot", async () => {
        tripExpenseRepository.findSharedById.mockResolvedValue(stored({ userId: B }));
        tripExpenseRepository.update.mockImplementation(async (id, data) => ({ ...stored({ userId: B }), ...data }));

        await expect(service.updateExpense(TRIP, { _id: B }, "64b0000000000000000000b1", body({ amount: 60000 }))).resolves.toMatchObject({ message: "Group expense updated" });
        await expect(service.updateExpense(TRIP, { _id: A }, "64b0000000000000000000b1", body({ amount: 60000 }))).resolves.toBeTruthy();
        await expect(service.updateExpense(TRIP, { _id: C }, "64b0000000000000000000b1", body())).rejects.toMatchObject({ status: 403, body: { code: "EXPENSE_FORBIDDEN" } });
        await expect(service.deleteExpense(TRIP, { _id: C }, "64b0000000000000000000b1")).rejects.toMatchObject({ status: 403 });
        expect(tripExpenseRepository.remove).not.toHaveBeenCalled();

        await service.deleteExpense(TRIP, { _id: B }, "64b0000000000000000000b1");
        expect(tripExpenseRepository.remove).toHaveBeenCalledWith("64b0000000000000000000b1");
    });

    it("an update keeps the payer when none is sent", async () => {
        tripExpenseRepository.findSharedById.mockResolvedValue(stored({ userId: B, paidBy: C }));
        tripExpenseRepository.update.mockImplementation(async (id, data) => ({ ...stored(), ...data }));
        await service.updateExpense(TRIP, { _id: B }, "64b0000000000000000000b1", body());
        expect(tripExpenseRepository.update.mock.calls[0][1].paidBy).toBe(C);
    });
});

describe("overview (who paid, who owes, who owes whom)", () => {
    it("computes paid, owed and the debts; the viewer sees their own", async () => {
        tripExpenseRepository.findShared.mockResolvedValue([stored()]); // A paid 90000 for A, B, C (30000 each)

        const result = await service.overview(TRIP, B);

        const row = (id) => result.members.find((m) => m.user.id === id);
        expect(row(A)).toMatchObject({ paid: 90000, owed: 30000, net: 60000, status: "owed" });
        expect(row(B)).toMatchObject({ paid: 0, owed: 30000, net: -30000, status: "owes" });
        expect(result.total).toBe(90000);
        expect(result.count).toBe(1);
        expect(result.allSettled).toBe(false);
        expect(result.debts.map((d) => [d.from.id, d.to.id, d.amount])).toEqual([[B, A, 30000], [C, A, 30000]]);
        expect(result.mine.map((d) => d.from.id)).toEqual([B]);
    });

    it("a paid settlement lowers the debt, a voided one is ignored, a full payment marks the person settled", async () => {
        tripExpenseRepository.findShared.mockResolvedValue([stored()]);
        tripSettlementRepository.findByTrip.mockResolvedValue([settlement({ amount: 30000 }), settlement({ _id: "s2", fromUserId: C, status: "voided", amount: 30000 })]);

        const result = await service.overview(TRIP, A);

        expect(result.members.find((m) => m.user.id === B)).toMatchObject({ net: 0, status: "settled" });
        expect(result.members.find((m) => m.user.id === C)).toMatchObject({ net: -30000, status: "owes" });
        expect(result.debts.map((d) => [d.from.id, d.amount])).toEqual([[C, 30000]]);
        expect(result.settledAmount).toBe(30000);
    });

    it("nothing to settle when there are no expenses; lists every member", async () => {
        const result = await service.overview(TRIP);
        expect(result.allSettled).toBe(true);
        expect(result.debts).toEqual([]);
        expect(result.members).toHaveLength(3);
        expect(result.members.every((m) => m.status === "settled" && m.isMember)).toBe(true);
        expect(result.mine).toEqual([]);
    });

    it("keeps somebody who left the trip but still has a balance", async () => {
        tripExpenseRepository.findShared.mockResolvedValue([stored({ shares: [{ userId: X, amount: 90000 }] })]);
        const result = await service.overview(TRIP, A);
        expect(result.members.find((m) => m.user.id === X)).toMatchObject({ net: -90000, isMember: false });
    });
});

describe("settlements (marking a debt as paid)", () => {
    beforeEach(() => {
        tripExpenseRepository.findShared.mockResolvedValue([stored()]); // B owes A 30000, C owes A 30000
        tripSettlementRepository.create.mockImplementation(async (data) => ({ _id: "s", ...data, status: "paid", createdAt: "c" }));
    });

    it("the debtor records a payment of the whole debt by default", async () => {
        const result = await service.createSettlement(TRIP, { _id: B }, { from: B, to: A });
        expect(tripSettlementRepository.create).toHaveBeenCalledWith({ tripId: TRIP._id, fromUserId: B, toUserId: A, amount: 30000, note: "", createdBy: B });
        expect(result.settlement).toMatchObject({ status: "paid", amount: 30000, from: { id: B }, to: { id: A } });
    });

    it("accepts a partial payment and a note; the creditor and the owner can record it too", async () => {
        await service.createSettlement(TRIP, { _id: A }, { from: B, to: A, amount: 10000, note: "  cash  " });
        expect(tripSettlementRepository.create.mock.calls[0][0]).toMatchObject({ amount: 10000, note: "cash", createdBy: A });
        await expect(service.createSettlement(TRIP, { _id: A }, { from: C, to: A })).resolves.toBeTruthy();
    });

    it.each([
        ["more than the debt", { from: B, to: A, amount: 30001 }, "AMOUNT_TOO_HIGH"],
        ["a fraction", { from: B, to: A, amount: 10.5 }, "INVALID_AMOUNT"],
        ["zero", { from: B, to: A, amount: 0 }, "INVALID_AMOUNT"],
        ["a text amount", { from: B, to: A, amount: "100" }, "INVALID_AMOUNT"],
        ["yourself", { from: B, to: B }, "SAME_PERSON"],
        ["a debt that does not exist (the other direction)", { from: A, to: B }, "NO_DEBT"],
        ["a stranger as the payer", { from: X, to: A }, "NOT_A_MEMBER"],
        ["a note that is too long", { from: B, to: A, note: "x".repeat(201) }, "INVALID_NOTE"],
        ["a note that is not text", { from: B, to: A, note: { a: 1 } }, "INVALID_NOTE"],
    ])("rejects %s", async (_name, input, code) => {
        await expect(service.createSettlement(TRIP, { _id: B }, input)).rejects.toMatchObject({ status: 400, body: { code } });
        expect(tripSettlementRepository.create).not.toHaveBeenCalled();
    });

    it("a third member cannot record a payment between two other people", async () => {
        await expect(service.createSettlement(TRIP, { _id: C }, { from: B, to: A })).rejects.toMatchObject({ status: 403, body: { code: "SETTLEMENT_FORBIDDEN" } });
        expect(tripSettlementRepository.create).not.toHaveBeenCalled();
    });

    it("a payment that was already recorded cannot be recorded twice beyond the debt", async () => {
        tripSettlementRepository.findByTrip.mockResolvedValue([settlement({ amount: 30000 })]);
        await expect(service.createSettlement(TRIP, { _id: B }, { from: B, to: A })).rejects.toMatchObject({ body: { code: "NO_DEBT" } });
    });

    it("lists the history newest first, voided payments included", async () => {
        tripSettlementRepository.findByTrip.mockResolvedValue([settlement({ status: "voided", voidedBy: A, voidedAt: "v" }), settlement({ _id: "s0" })]);
        const result = await service.listSettlements(TRIP);
        expect(result.items.map((i) => i.status)).toEqual(["voided", "paid"]);
        expect(result.items[0]).toMatchObject({ voidedBy: { id: A }, from: { id: B }, to: { id: A } });
        expect(result.items[1].voidedBy).toBeNull();
    });

    it("undoing: the two people or the owner can, anybody else gets 403; undoing twice is 409", async () => {
        tripSettlementRepository.findOne.mockResolvedValue(settlement({ toUserId: C, fromUserId: B }));
        tripSettlementRepository.markVoided.mockResolvedValue(settlement({ status: "voided", voidedBy: C }));

        await expect(service.voidSettlement(TRIP, { _id: C }, "64b0000000000000000000c1")).resolves.toMatchObject({ settlement: { status: "voided" } });
        expect(tripSettlementRepository.markVoided).toHaveBeenCalledWith("64b0000000000000000000c1", C);
        await expect(service.voidSettlement(TRIP, { _id: A }, "64b0000000000000000000c1")).resolves.toBeTruthy(); // the owner

        tripSettlementRepository.findOne.mockResolvedValue(settlement({ toUserId: B, fromUserId: B }));
        await expect(service.voidSettlement(TRIP, { _id: C }, "64b0000000000000000000c1")).rejects.toMatchObject({ status: 403 });

        tripSettlementRepository.findOne.mockResolvedValue(settlement());
        tripSettlementRepository.markVoided.mockResolvedValue(null);
        await expect(service.voidSettlement(TRIP, { _id: B }, "64b0000000000000000000c1")).rejects.toMatchObject({ status: 409, body: { code: "ALREADY_VOIDED" } });

        tripSettlementRepository.findOne.mockResolvedValue(null);
        await expect(service.voidSettlement(TRIP, { _id: B }, "64b0000000000000000000c1")).rejects.toMatchObject({ status: 404 });
        await expect(service.voidSettlement(TRIP, { _id: B }, "nope")).rejects.toMatchObject({ status: 404 });
    });
});

describe("admin", () => {
    it("sees balances, expenses and history of a trip without being a member", async () => {
        tripExpenseRepository.findShared.mockResolvedValue([stored()]);
        tripSettlementRepository.findByTrip.mockResolvedValue([settlement()]);
        const result = await service.adminOverview(TRIP);
        expect(result.expenses).toHaveLength(1);
        expect(result.settlements).toHaveLength(1);
        expect(result.members).toHaveLength(3);
    });

    it("removes any expense and undoes any payment", async () => {
        tripExpenseRepository.findSharedById.mockResolvedValue(stored({ userId: B }));
        await expect(service.adminDeleteExpense(TRIP, "64b0000000000000000000b1")).resolves.toMatchObject({ name: "Dinner" });
        expect(tripExpenseRepository.remove).toHaveBeenCalled();

        tripSettlementRepository.findOne.mockResolvedValue(settlement({ fromUserId: B, toUserId: C }));
        tripSettlementRepository.markVoided.mockResolvedValue(settlement({ status: "voided" }));
        await expect(service.adminVoidSettlement(TRIP, { _id: X }, "64b0000000000000000000c1")).resolves.toBeTruthy();
    });

    it("counts only", async () => {
        tripExpenseRepository.statsAll.mockResolvedValue({ count: 5, users: 2, shared: 7 });
        tripSettlementRepository.statsAll.mockResolvedValue({ paid: 4, voided: 1, paidAmount: 1000 });
        await expect(service.stats()).resolves.toEqual({ groupExpenses: 7, settlements: 4, voidedSettlements: 1, settledAmount: 1000 });
    });
});
