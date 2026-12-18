import tripExpenseRepository from "../repositories/tripExpenseRepository.js";
import tripBudgetEstimateRepository from "../repositories/tripBudgetEstimateRepository.js";
import HttpError from "../utils/HttpError.js";
import { EXPENSE_CATEGORIES } from "../models/TripExpense.js";
import { pdfFileName } from "./tripPdfService.js";
import { buildExpensePdf } from "./tripExpensePdfService.js";
import currencyService from "./currencyService.js";
import { currencyOf } from "./tripCurrencyService.js";
import { BASE_CURRENCY, decimalsOf, normalizeCurrency, roundMoney } from "../utils/currencies.js";

// Expense tracker: what the user ACTUALLY spent on a trip. It is compared with the AI budget estimate
// (TripBudgetEstimate) but never written into it: adding, editing or deleting an expense leaves the
// estimate untouched.
//
// Multi-currency (TRIP-006): an expense can be recorded in any supported currency. It keeps the amount the user paid
// (`originalAmount` + `currency`) AND the rate of that moment (`exchangeRate`, VND per 1 unit), and its `amount`
// is the whole-VND ledger value = originalAmount x exchangeRate. Totals, the budget comparison and the group balances
// use `amount`; a later rate never changes it. Reports can also be shown in another currency (?currency=): then
// every expense is converted on its own (an expense already in that currency shows exactly what was paid) and the
// totals are the sum of those rounded lines, so a column always adds up.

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
// `currency` is the one the amount is written in: VND = whole VND (as before), another currency = decimals of that currency.
export const cleanExpense = (body, { currency = BASE_CURRENCY } = {}) => {
    const { name, amount, category, date, location, note } = body ?? {};
    const foreign = currency !== BASE_CURRENCY;
    const smallest = foreign ? 1 / 10 ** decimalsOf(currency) : 1;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT || (foreign && roundMoney(amount, currency) < smallest)) {
        throw new HttpError(400, foreign ? `amount must be a number between ${smallest} and ${MAX_AMOUNT}` : `amount must be a number between 1 and ${MAX_AMOUNT}`);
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
        amount: foreign ? roundMoney(amount, currency) : Math.round(amount) || 1,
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

// The currency of a request (missing: `fallback`); anything not supported is a 400
const cleanCurrency = (value, fallback = BASE_CURRENCY) => {
    if (value === undefined || value === null || value === "") {
        return fallback;
    }
    const code = normalizeCurrency(value);
    if (!code) {
        throw new HttpError(400, "currency must be a supported currency code", { code: "CURRENCY_NOT_SUPPORTED" });
    }
    return code;
};

// What an expense stores for the money: the ledger amount (VND) and the snapshot it came from
const ledgerMoney = async (currency, original) => {
    if (currency === BASE_CURRENCY) {
        return { amount: original, currency, originalAmount: original, exchangeRate: 1, rateAt: null, rateSource: "" };
    }
    const { rate, rateAt, rateSource } = await currencyService.snapshot(currency);
    const amount = currencyService.toLedger(original, rate);
    if (amount > MAX_AMOUNT) {
        throw new HttpError(400, `The amount is more than ${MAX_AMOUNT} ${BASE_CURRENCY}`);
    }
    return { amount, currency, originalAmount: original, exchangeRate: rate, rateAt, rateSource };
};

// Old expenses have no snapshot: they are VND, paid exactly their amount
const snapshotOf = (expense) => ({
    currency: expense.currency ?? BASE_CURRENCY,
    originalAmount: expense.originalAmount ?? expense.amount,
    exchangeRate: expense.exchangeRate ?? 1,
    rateAt: expense.rateAt ?? null,
    rateSource: expense.rateSource ?? "",
});

// The amount of an expense in the currency a report is shown in. An expense paid in that currency shows what was paid;
// any other is its ledger VND value at today's rate (display.rate), rounded to that currency.
const shownAmount = (expense, display) => {
    if (!display) {
        return expense.amount;
    }
    const { currency, originalAmount } = snapshotOf(expense);
    return currency === display.currency ? roundMoney(originalAmount, currency) : roundMoney(expense.amount * display.rate.rate, display.currency);
};
const shownSum = (expenses, display) => roundMoney(expenses.reduce((total, e) => total + shownAmount(e, display), 0), display.currency);

// The display currency of a request: null when none was asked for (or it is the ledger currency), else its
// current rate from the provider ({ currency, rate: { rate, inverseRate, updatedAt, fetchedAt, stale, provider } })
const loadDisplay = async (value) => {
    const currency = cleanCurrency(value, null);
    if (!currency || currency === BASE_CURRENCY) {
        return null;
    }
    return { currency, rate: await currencyService.getRate(BASE_CURRENCY, currency) };
};
const displayHeader = (display) => ({ currency: display.currency, decimals: decimalsOf(display.currency), rate: display.rate });

const view = (expense, display = null) => ({
    _id: expense._id,
    tripId: expense.tripId,
    name: expense.name,
    amount: expense.amount,
    ...snapshotOf(expense),
    ...(display && { displayAmount: shownAmount(expense, display) }),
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
    const filter = cleanFilter(query);
    const display = await loadDisplay(query?.currency);
    const expenses = await tripExpenseRepository.findByTrip(trip._id, userId, filter);
    return {
        message: "Get trip expenses successfully",
        tripId: trip._id,
        currency: BASE_CURRENCY,
        // the default currency of the trip: new expenses start with it
        tripCurrency: currencyOf(trip),
        total: sum(expenses),
        ...(display && { display: { ...displayHeader(display), total: shownSum(expenses, display) } }),
        expenses: expenses.map((e) => view(e, display)),
    };
};

// Spending against the AI budget. Read only: the estimate is never changed here.
const buildReport = async (trip, userId, displayCurrency) => {
    const display = await loadDisplay(displayCurrency);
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

    // the same report in the currency the user chose (budget converted at the rate shown, spending line by line)
    let shown;
    if (display) {
        const budgetShown = (amount) => roundMoney(amount * display.rate.rate, display.currency);
        const spentShown = shownSum(expenses, display);
        shown = {
            ...displayHeader(display),
            total: spentShown,
            budget: estimate ? { total: budgetShown(estimate.total) } : null,
            remaining: estimate ? roundMoney(budgetShown(estimate.total) - spentShown, display.currency) : null,
            byCategory: EXPENSE_CATEGORIES.map((key) => ({ key, spent: shownSum(expenses.filter((e) => e.category === key), display) })),
            byDay: byDay.map(({ date }) => ({ date, total: shownSum(expenses.filter((e) => dayOf(e.date) === date), display) })),
            comparison: BUDGET_KEYS.map((key) => {
                const spent = shownSum(expenses.filter((e) => budgetKeyOf(e.category) === key), display);
                return estimate
                    ? { key, budget: budgetShown(budgetOf(key)), spent, remaining: roundMoney(budgetShown(budgetOf(key)) - spent, display.currency), over: spent > budgetShown(budgetOf(key)) }
                    : { key, budget: null, spent, remaining: null, over: false };
            }),
        };
    }

    return {
        currency: BASE_CURRENCY,
        count: expenses.length,
        total,
        ...(shown && { display: shown }),
        budget: estimate ? { isEstimate: true, total: estimate.total, source: estimate.source, updatedAt: estimate.updatedAt } : null,
        remaining,
        percentUsed,
        // "none" (no AI budget to compare with), "ok", "near" (80% or more used) or "over" (budget exceeded)
        status,
        comparison,
        byCategory,
        byDay,
        expenses: expenses.map((e) => view(e, display)),
    };
};

const summary = async (trip, userId, query) => {
    const { expenses, ...report } = await buildReport(trip, userId, query?.currency);
    return { message: "Get trip expense summary successfully", tripId: trip._id, ...report };
};

const createExpense = async (trip, userId, body) => {
    const currency = cleanCurrency(body?.currency);
    const data = cleanExpense(body, { currency });
    if ((await tripExpenseRepository.countByTrip(trip._id, userId)) >= MAX_EXPENSES_PER_TRIP) {
        throw new HttpError(400, `A trip can have at most ${MAX_EXPENSES_PER_TRIP} expenses`);
    }
    // `data.amount` is what the user paid in `currency`; the ledger amount and the rate snapshot are made here
    const expense = await tripExpenseRepository.create({ ...data, ...(await ledgerMoney(currency, data.amount)), tripId: trip._id, userId });
    return { message: "Expense created", expense: view(expense) };
};

// expense: loaded by ownExpense (belongs to this trip and this user)
// A body without `currency` keeps the currency of the expense. The recorded rate is kept as long as the currency and the
// amount paid are the same (fixing a name or a date never re-prices an expense); a new amount or currency is a new snapshot.
const updateExpense = async (expense, body) => {
    const current = snapshotOf(expense);
    const currency = cleanCurrency(body?.currency, current.currency);
    const data = cleanExpense(body, { currency });
    const unchanged = currency === current.currency && data.amount === current.originalAmount;
    const money = unchanged
        ? { amount: expense.amount, ...current }
        : await ledgerMoney(currency, data.amount);
    const updated = await tripExpenseRepository.update(expense._id, { ...data, ...money });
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
