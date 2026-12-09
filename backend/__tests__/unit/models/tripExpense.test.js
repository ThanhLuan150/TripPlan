import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import TripExpense, { EXPENSE_CATEGORIES } from "../../../src/models/TripExpense.js";

const id = () => new mongoose.Types.ObjectId();
const valid = (extra = {}) => ({ tripId: id(), userId: id(), name: "Taxi", amount: 150000, category: "transport", date: new Date("2026-03-02"), ...extra });

describe("TripExpense", () => {
    it("requires trip, user, name, amount, category and date", () => {
        const { errors } = new TripExpense({}).validateSync();
        for (const field of ["tripId", "userId", "name", "amount", "category", "date"]) {
            expect(errors[field]).toBeDefined();
        }
    });

    it("is valid with the required fields; location and note default to empty", () => {
        const expense = new TripExpense(valid({ name: "  Taxi  " }));
        expect(expense.validateSync()).toBeUndefined();
        expect(expense.name).toBe("Taxi");
        expect(expense.location).toBe("");
        expect(expense.note).toBe("");
    });

    it("accepts the six categories only", () => {
        expect(EXPENSE_CATEGORIES).toEqual(["transport", "accommodation", "food", "activities", "shopping", "other"]);
        for (const category of EXPENSE_CATEGORIES) {
            expect(new TripExpense(valid({ category })).validateSync()).toBeUndefined();
        }
        expect(new TripExpense(valid({ category: "gambling" })).validateSync().errors.category).toBeDefined();
    });

    it("rejects an amount below 1 and limits the text fields", () => {
        expect(new TripExpense(valid({ amount: 0 })).validateSync().errors.amount).toBeDefined();
        expect(new TripExpense(valid({ name: "a".repeat(121) })).validateSync().errors.name).toBeDefined();
        expect(new TripExpense(valid({ location: "a".repeat(201) })).validateSync().errors.location).toBeDefined();
        expect(new TripExpense(valid({ note: "a".repeat(501) })).validateSync().errors.note).toBeDefined();
    });
});
