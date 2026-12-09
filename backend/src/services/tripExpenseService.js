import tripExpenseRepository from "../repositories/tripExpenseRepository.js";
import tripBudgetEstimateRepository from "../repositories/tripBudgetEstimateRepository.js";
import HttpError from "../utils/HttpError.js";
import { EXPENSE_CATEGORIES } from "../models/TripExpense.js";
import { pdfFileName } from "./tripPdfService.js";
import { buildExpensePdf } from "./tripExpensePdfService.js";

// Expense tracker: what the user ACTUALLY spent on a trip. It is compared with the AI budget estimate
// (TripBudgetEstimate) but never written into it: adding, editing or deleting an expense leaves the
// estimate untouched.

export { EXPENSE_CATEGORIES };
export const MAX_EXPENSES_PER_TRIP = 1000;
export const MAX_AMOUNT = 100_000_000_000;
export const MAX_NAME = 120;
export const MAX_LOCATION = 200;
export const MAX_NOTE = 500;
// at this share of the budget (or more) the user is warned before the budget is exceeded
export const NEAR_RATIO = 0.8;

// The AI budget has no "shopping" category: shopping is compared with the budget's "other"
const BUDGET_KEYS = ["accommodation", "food", "transport", "activities", "other"];
const budgetKeyOf = (category) => (category === "shopping" ? "other" : category);

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// "yyyy-mm-dd" (a real calendar day, year 2000-2100) -> Date at 00:00 UTC, or null
const parseDay = (value) => {
    const match = typeof value === "string" ? DATE.exec(value) : null;
    if (!match) {
        return null;
    }
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return real && year >= 2000 && year <= 2100 ? date : null;
};
const dayOf = (date) => new Date(date).toISOString().slice(0, 10);

const cleanText = (value, max, field, { required = false } = {}) => {
    if (value === undefined || value === null) {
        value = "";
    }
    if (typeof value !== "string") {
        throw new HttpError(400, `${field} must be text`);
    }
    const text = value.trim();
    if (required && !text) {
        throw new HttpError(400, `${field} is required`);
    }
    if (text.length > max) {
        throw new HttpError(400, `${field} must be at most ${max} characters`);
    }
    return text;
};

// Checks the body of a create / update. Only known fields are read.
export const cleanExpense = (body) => {
    const { name, amount, category, date, location, note } = body ?? {};
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
        throw new HttpError(400, `amount must be a number between 1 and ${MAX_AMOUNT}`);
    }
    if (!EXPENSE_CATEGORIES.includes(category)) {
        throw new HttpError(400, `category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`);
    }
    const day = parseDay(date);
    if (!day) {
        throw new HttpError(400, "date must be a valid day (yyyy-mm-dd)");
    }
    return {
        name: cleanText(name, MAX_NAME, "name", { required: true }),
        amount: Math.round(amount) || 1,
        category,
        date: day,
        location: cleanText(location, MAX_LOCATION, "location"),
        note: cleanText(note, MAX_NOTE, "note"),
    };
};

// Optional filters of the list: from / to (yyyy-mm-dd, both included) and category
const cleanFilter = (query = {}) => {
    const filter = {};
    for (const key of ["from", "to"]) {
        if (query[key] !== undefined && query[key] !== "") {
            const day = parseDay(query[key]);
            if (!day) {
                throw new HttpError(400, `${key} must be a valid day (yyyy-mm-dd)`);
            }
            filter[key] = day;
        }
    }
    if (filter.from && filter.to && filter.from > filter.to) {
        throw new HttpError(400, "from must not be after to");
    }
    if (query.category !== undefined && query.category !== "") {
        if (!EXPENSE_CATEGORIES.includes(query.category)) {
            throw new HttpError(400, `category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`);
        }
        filter.category = query.category;
    }
    return filter;
};

const view = (expense) => ({
    _id: expense._id,
    tripId: expense.tripId,
    name: expense.name,
    amount: expense.amount,
    category: expense.category,
    date: dayOf(expense.date),
    location: expense.location ?? "",
    note: expense.note ?? "",
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
});

const sum = (expenses) => expenses.reduce((total, e) => total + e.amount, 0);

// The expenses of the trip (newest day first), the optional filters applied, and their total.
const listExpenses = async (trip, userId, query) => {
    const expenses = await tripExpenseRepository.findByTrip(trip._id, userId, cleanFilter(query));
    return { message: "Get trip expenses successfully", tripId: trip._id, currency: "VND", total: sum(expenses), expenses: expenses.map(view) };
};

// Spending against the AI budget. Read only: the estimate is never changed here.
const buildReport = async (trip, userId) => {
    const [expenses, estimate] = await Promise.all([
        tripExpenseRepository.findByTrip(trip._id, userId),
        tripBudgetEstimateRepository.findByTrip(trip._id, userId),
    ]);
    const total = sum(expenses);

    const byCategory = EXPENSE_CATEGORIES.map((key) => ({ key, spent: sum(expenses.filter((e) => e.category === key)) }));

    const days = new Map();
    for (const e of expenses) {
        days.set(dayOf(e.date), (days.get(dayOf(e.date)) ?? 0) + e.amount);
    }
    const byDay = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, total: amount }));

    const budgetOf = (key) => estimate?.categories.find((c) => c.key === key)?.amount ?? 0;
    const comparison = BUDGET_KEYS.map((key) => {
        const spent = sum(expenses.filter((e) => budgetKeyOf(e.category) === key));
        return estimate
            ? { key, budget: budgetOf(key), spent, remaining: budgetOf(key) - spent, over: spent > budgetOf(key) }
            : { key, budget: null, spent, remaining: null, over: false };
    });

    let status = "none";
    let remaining = null;
    let percentUsed = null;
    if (estimate) {
        remaining = estimate.total - total;
        percentUsed = estimate.total > 0 ? Math.round((total / estimate.total) * 100) : total > 0 ? 100 : 0;
        status = total > estimate.total ? "over" : estimate.total > 0 && total >= estimate.total * NEAR_RATIO ? "near" : "ok";
    }

    return {
        currency: "VND",
        count: expenses.length,
        total,
        budget: estimate ? { isEstimate: true, total: estimate.total, source: estimate.source, updatedAt: estimate.updatedAt } : null,
        remaining,
        percentUsed,
        // "none" (no AI budget to compare with), "ok", "near" (80% or more used) or "over" (budget exceeded)
        status,
        comparison,
        byCategory,
        byDay,
        expenses: expenses.map(view),
    };
};

const summary = async (trip, userId) => {
    const { expenses, ...report } = await buildReport(trip, userId);
    return { message: "Get trip expense summary successfully", tripId: trip._id, ...report };
};

const createExpense = async (trip, userId, body) => {
    const data = cleanExpense(body);
    if ((await tripExpenseRepository.countByTrip(trip._id, userId)) >= MAX_EXPENSES_PER_TRIP) {
        throw new HttpError(400, `A trip can have at most ${MAX_EXPENSES_PER_TRIP} expenses`);
    }
    const expense = await tripExpenseRepository.create({ ...data, tripId: trip._id, userId });
    return { message: "Expense created", expense: view(expense) };
};

// expense: loaded by ownExpense (belongs to this trip and this user)
const updateExpense = async (expense, body) => {
    const updated = await tripExpenseRepository.update(expense._id, cleanExpense(body));
    return { message: "Expense updated", expense: view(updated) };
};

const deleteExpense = async (expense) => {
    await tripExpenseRepository.remove(expense._id);
    return { message: "Expense deleted" };
};

// PDF report of the trip's spending against the AI budget. Read only.
const exportPdf = async (trip, userId, lang) => {
    const report = await buildReport(trip, userId);
    return { filename: pdfFileName(`${trip.nameTrip ?? trip.location ?? ""} expenses`, lang), buffer: await buildExpensePdf(trip, report, lang) };
};

export default { listExpenses, summary, createExpense, updateExpense, deleteExpense, exportPdf };
