import mongoose from "mongoose";
import tripExpenseRepository from "../repositories/tripExpenseRepository.js";
import tripSettlementRepository from "../repositories/tripSettlementRepository.js";
import tripMemberRepository from "../repositories/tripMemberRepository.js";
import userRepository from "../repositories/userRepository.js";
import HttpError from "../utils/HttpError.js";
import { cleanExpense } from "./tripExpenseService.js";
import { checkCustom, computeBalances, simplifyDebts, splitEqual } from "./expenseSplit.js";
import { SHARED_SPLIT_TYPES } from "../models/TripExpense.js";

// Group expense splitting (TRIP-003). Who paid, who took part, who owes whom, and the payments that
// settle the debts. Every member of the trip (owner, "edit", "view") can read and take part; a person
// outside the trip never reaches this code (the route answers 404). No payment gateway: a settlement only
// RECORDS that the money changed hands. `trip` and `actorRole` come from the access middleware.

export const MAX_SHARED_EXPENSES_PER_TRIP = 1000;
export const MAX_SETTLEMENT_NOTE = 200;

const sameId = (a, b) => String(a) === String(b);
const bad = (message, code) => new HttpError(400, message, { code });
const ids = (list) => [...new Set(list.filter(Boolean).map(String))];

const cardOf = (user) => ({ id: String(user._id), fullname: user.fullname || user.username || "", username: user.username ?? "", image: user.image ?? "" });
const cardsById = async (list) => {
    const unique = ids(list);
    const users = unique.length ? await userRepository.findCardsByIds(unique) : [];
    const map = new Map(users.map((user) => [String(user._id), cardOf(user)]));
    return (id) => map.get(String(id)) ?? { id: String(id), fullname: "", username: "", image: "" };
};

// the owner and every member of the trip
const memberIdsOf = async (trip) => ids([trip.userId, ...(await tripMemberRepository.findByTrip(trip._id)).map((member) => member.userId)]);

const checkMember = (members, userId, field) => {
    if (typeof userId !== "string" || !mongoose.isValidObjectId(userId) || !members.includes(userId)) {
        throw bad(`${field} must be a member of this trip`, "NOT_A_MEMBER");
    }
    return userId;
};

// ---- expenses ---------------------------------------------------------------

// Checks the body of a create / update and returns what is stored: the expense, who paid and the shares.
//   equal:  { splitType: "equal", participants?: [userId] }   (no participants = everybody on the trip)
//   custom: { splitType: "custom", participants: [{ userId, amount }] }  (the amounts add up to `amount`)
export const cleanSplitExpense = (body, members, actorId) => {
    const base = cleanExpense(body);
    const { splitType, participants, paidBy } = body ?? {};
    if (!SHARED_SPLIT_TYPES.includes(splitType)) {
        throw bad(`splitType must be one of: ${SHARED_SPLIT_TYPES.join(", ")}`, "INVALID_SPLIT");
    }
    const payer = checkMember(members, paidBy === undefined || paidBy === null ? String(actorId) : paidBy, "paidBy");
    let shares;
    if (splitType === "equal") {
        const chosen = participants === undefined || participants === null ? members : participants;
        if (!Array.isArray(chosen) || chosen.length === 0 || chosen.some((id) => typeof id !== "string")) {
            throw bad("participants must be a list of member ids", "INVALID_PARTICIPANTS");
        }
        if (new Set(chosen).size !== chosen.length) {
            throw bad("a participant can only appear once", "INVALID_PARTICIPANTS");
        }
        chosen.forEach((id) => checkMember(members, id, "participants"));
        shares = splitEqual(base.amount, chosen);
    } else {
        if (!Array.isArray(participants) || participants.some((p) => typeof p?.userId !== "string")) {
            throw bad("participants must be a list of { userId, amount }", "INVALID_PARTICIPANTS");
        }
        participants.forEach((p) => checkMember(members, p.userId, "participants"));
        try {
            shares = checkCustom(base.amount, participants);
        } catch (err) {
            throw bad(err.message, "INVALID_SHARES");
        }
    }
    return { ...base, paidBy: payer, splitType, shares };
};

const expenseView = (expense, person) => ({
    _id: expense._id,
    tripId: expense.tripId,
    name: expense.name,
    amount: expense.amount,
    category: expense.category,
    date: new Date(expense.date).toISOString().slice(0, 10),
    location: expense.location ?? "",
    note: expense.note ?? "",
    splitType: expense.splitType,
    paidBy: person(expense.paidBy),
    createdBy: person(expense.userId),
    shares: (expense.shares ?? []).map((share) => ({ user: person(share.userId), amount: share.amount })),
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
});

const peopleOf = (expenses, settlements = []) =>
    cardsById([
        ...expenses.flatMap((e) => [e.paidBy, e.userId, ...(e.shares ?? []).map((s) => s.userId)]),
        ...settlements.flatMap((s) => [s.fromUserId, s.toUserId, s.createdBy, s.voidedBy]),
    ]);

const listExpenses = async (trip) => {
    const expenses = await tripExpenseRepository.findShared(trip._id);
    const person = await peopleOf(expenses);
    return {
        message: "Get group expenses successfully",
        tripId: trip._id,
        currency: "VND",
        total: expenses.reduce((sum, e) => sum + e.amount, 0),
        expenses: expenses.map((e) => expenseView(e, person)),
    };
};

const loadExpense = async (trip, expenseId) => {
    const expense = mongoose.isValidObjectId(expenseId) ? await tripExpenseRepository.findSharedById(expenseId, trip._id) : null;
    if (!expense) {
        throw new HttpError(404, "Expense not found!", { code: "EXPENSE_NOT_FOUND" });
    }
    return expense;
};

// One group expense with who paid and what each participant owes.
const getExpense = async (trip, expenseId) => {
    const expense = await loadExpense(trip, expenseId);
    return { message: "Get group expense successfully", expense: expenseView(expense, await peopleOf([expense])) };
};

const createExpense = async (trip, actor, body) => {
    const data = cleanSplitExpense(body, await memberIdsOf(trip), actor._id);
    if ((await tripExpenseRepository.countShared(trip._id)) >= MAX_SHARED_EXPENSES_PER_TRIP) {
        throw bad(`A trip can have at most ${MAX_SHARED_EXPENSES_PER_TRIP} group expenses`, "LIMIT");
    }
    const expense = await tripExpenseRepository.create({ ...data, tripId: trip._id, userId: actor._id });
    return { message: "Group expense created", expense: expenseView(expense, await peopleOf([expense])) };
};

// Only the person who recorded an expense, or the owner of the trip, can change or delete it.
const checkCanEdit = (trip, actor, expense) => {
    if (!sameId(expense.userId, actor._id) && !sameId(trip.userId, actor._id)) {
        throw new HttpError(403, "Only the person who added this expense or the trip owner can change it", { code: "EXPENSE_FORBIDDEN" });
    }
};

const updateExpense = async (trip, actor, expenseId, body) => {
    const expense = await loadExpense(trip, expenseId);
    checkCanEdit(trip, actor, expense);
    const data = cleanSplitExpense(body, await memberIdsOf(trip), expense.paidBy ?? expense.userId);
    const updated = await tripExpenseRepository.update(expense._id, data);
    return { message: "Group expense updated", expense: expenseView(updated, await peopleOf([updated])) };
};

const deleteExpense = async (trip, actor, expenseId) => {
    const expense = await loadExpense(trip, expenseId);
    checkCanEdit(trip, actor, expense);
    await tripExpenseRepository.remove(expense._id);
    return { message: "Group expense deleted" };
};

// ---- balances ---------------------------------------------------------------

// Everything the balances need, read once.
const load = async (trip) => {
    const [expenses, settlements, members] = await Promise.all([tripExpenseRepository.findShared(trip._id), tripSettlementRepository.findByTrip(trip._id), memberIdsOf(trip)]);
    const counted = settlements.filter((s) => s.status === "paid");
    const balances = computeBalances(expenses, counted);
    return { expenses, settlements, members, balances, debts: simplifyDebts(balances) };
};

const statusOf = (net) => (net > 0 ? "owed" : net < 0 ? "owes" : "settled");

// Who paid how much, who owes how much, and who must pay whom (the fewest payments). A person with a
// balance of 0 is "settled".
const overview = async (trip, viewerId = null) => {
    const { expenses, settlements, members, balances, debts } = await load(trip);
    const byId = new Map(balances.map((b) => [b.userId, b]));
    // every current member, plus anybody who left but still has a balance
    const everybody = ids([...members, ...balances.map((b) => b.userId)]);
    const named = await cardsById(everybody);
    const rows = everybody.map((id) => {
        const b = byId.get(id) ?? { paid: 0, owed: 0, sent: 0, received: 0, net: 0 };
        return { user: named(id), paid: b.paid, owed: b.owed, sent: b.sent, received: b.received, net: b.net, status: statusOf(b.net), isMember: members.includes(id) };
    });
    const debtRows = debts.map((d) => ({ from: named(d.from), to: named(d.to), amount: d.amount }));
    const mine = viewerId ? debtRows.filter((d) => sameId(d.from.id, viewerId) || sameId(d.to.id, viewerId)) : [];
    return {
        message: "Get group balances successfully",
        tripId: trip._id,
        currency: "VND",
        count: expenses.length,
        total: expenses.reduce((sum, e) => sum + e.amount, 0),
        settledAmount: settlements.filter((s) => s.status === "paid").reduce((sum, s) => sum + s.amount, 0),
        members: rows,
        debts: debtRows,
        mine,
        // true when nobody owes anybody
        allSettled: debts.length === 0,
    };
};

// ---- settlements --------------------------------------------------------------

const settlementView = (settlement, person) => ({
    id: String(settlement._id),
    tripId: String(settlement.tripId),
    from: person(settlement.fromUserId),
    to: person(settlement.toUserId),
    amount: settlement.amount,
    note: settlement.note ?? "",
    status: settlement.status,
    createdBy: person(settlement.createdBy),
    voidedBy: settlement.voidedBy ? person(settlement.voidedBy) : null,
    voidedAt: settlement.voidedAt ?? null,
    createdAt: settlement.createdAt,
});

// Settlement history, newest first (voided ones are kept and marked).
const listSettlements = async (trip) => {
    const settlements = await tripSettlementRepository.findByTrip(trip._id);
    const person = await peopleOf([], settlements);
    return { message: "Get settlement history successfully", tripId: trip._id, currency: "VND", items: settlements.map((s) => settlementView(s, person)) };
};

// The debtor or the creditor (or the trip owner) marks money as paid. `amount` defaults to the whole
// debt and can never be more than what `from` still owes `to`.
const createSettlement = async (trip, actor, body) => {
    const { from, to, amount, note } = body ?? {};
    const { members, debts } = await load(trip);
    checkMember(members, from, "from");
    checkMember(members, to, "to");
    if (sameId(from, to)) {
        throw bad("A person cannot pay themselves", "SAME_PERSON");
    }
    if (![from, to].some((id) => sameId(id, actor._id)) && !sameId(trip.userId, actor._id)) {
        throw new HttpError(403, "Only the two people involved or the trip owner can record this payment", { code: "SETTLEMENT_FORBIDDEN" });
    }
    const owed = debts.find((d) => d.from === from && d.to === to)?.amount ?? 0;
    if (owed === 0) {
        throw bad("There is no debt between these two people", "NO_DEBT");
    }
    const value = amount === undefined || amount === null ? owed : amount;
    if (!Number.isInteger(value) || value < 1) {
        throw bad("amount must be a whole number of at least 1", "INVALID_AMOUNT");
    }
    if (value > owed) {
        throw bad(`amount cannot be more than the debt (${owed})`, "AMOUNT_TOO_HIGH");
    }
    const text = note === undefined || note === null ? "" : note;
    if (typeof text !== "string" || text.trim().length > MAX_SETTLEMENT_NOTE) {
        throw bad(`note must be text of at most ${MAX_SETTLEMENT_NOTE} characters`, "INVALID_NOTE");
    }
    const settlement = await tripSettlementRepository.create({ tripId: trip._id, fromUserId: from, toUserId: to, amount: value, note: text.trim(), createdBy: actor._id });
    return { message: "Payment recorded", settlement: settlementView(settlement, await peopleOf([], [settlement])) };
};

const voidSettlementBy = async (trip, settlementId, actor, allowed) => {
    const found = mongoose.isValidObjectId(settlementId) ? await tripSettlementRepository.findOne(settlementId, trip._id) : null;
    if (!found) {
        throw new HttpError(404, "Payment not found", { code: "SETTLEMENT_NOT_FOUND" });
    }
    if (!allowed(found)) {
        throw new HttpError(403, "Only the two people involved or the trip owner can undo this payment", { code: "SETTLEMENT_FORBIDDEN" });
    }
    const voided = await tripSettlementRepository.markVoided(found._id, actor._id);
    if (!voided) {
        throw new HttpError(409, "This payment was already undone", { code: "ALREADY_VOIDED" });
    }
    return { message: "Payment undone", settlement: settlementView(voided, await peopleOf([], [voided])) };
};

// Undoes a payment recorded by mistake (or disputed): it stays in the history, marked "voided".
const voidSettlement = (trip, actor, settlementId) =>
    voidSettlementBy(trip, settlementId, actor, (s) => [s.fromUserId, s.toUserId, trip.userId].some((id) => sameId(id, actor._id)));

// ---- admin (no membership needed) ------------------------------------------------

const adminOverview = async (trip) => ({ ...(await overview(trip)), expenses: (await listExpenses(trip)).expenses, settlements: (await listSettlements(trip)).items });

// an admin settles a dispute by removing a wrong expense or undoing a wrong payment
const adminDeleteExpense = async (trip, expenseId) => {
    const expense = await loadExpense(trip, expenseId);
    await tripExpenseRepository.remove(expense._id);
    return { message: "Group expense deleted", id: String(expense._id), name: expense.name };
};
const adminVoidSettlement = (trip, actor, settlementId) => voidSettlementBy(trip, settlementId, actor, () => true);

const stats = async () => {
    const [expenses, settlements] = await Promise.all([tripExpenseRepository.statsAll(), tripSettlementRepository.statsAll()]);
    return { groupExpenses: expenses.shared ?? 0, settlements: settlements.paid, voidedSettlements: settlements.voided, settledAmount: settlements.paidAmount };
};

export default {
    listExpenses, getExpense, createExpense, updateExpense, deleteExpense,
    overview, listSettlements, createSettlement, voidSettlement,
    adminOverview, adminDeleteExpense, adminVoidSettlement, stats,
};
