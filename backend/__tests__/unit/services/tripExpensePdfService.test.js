import { afterEach, describe, expect, it, vi } from "vitest";
import PDFDocument from "pdfkit";
import { buildExpensePdf, expenseLabels } from "../../../src/services/tripExpensePdfService.js";

const captureText = () => {
    const lines = [];
    const original = PDFDocument.prototype.text;
    vi.spyOn(PDFDocument.prototype, "text").mockImplementation(function (value, ...args) {
        if (typeof value === "string") {
            lines.push(value);
        }
        return original.call(this, value, ...args);
    });
    return lines;
};
afterEach(() => vi.restoreAllMocks());

const trip = { nameTrip: "Đà Lạt", location: "Lâm Đồng", startDate: "2026-03-02T00:00:00Z", endDate: "2026-03-04T00:00:00Z" };
const category = (key, spent = 0) => ({ key, spent });
const base = {
    total: 150000, count: 2, status: "ok", remaining: 850000, percentUsed: 15,
    budget: { isEstimate: true, total: 1000000 },
    byCategory: ["transport", "accommodation", "food", "activities", "shopping", "other"].map((k) => category(k, k === "food" ? 150000 : 0)),
    comparison: ["accommodation", "food", "transport", "activities", "other"].map((key) => ({ key, budget: 200000, spent: key === "food" ? 150000 : 0, remaining: key === "food" ? 50000 : 200000, over: false })),
    expenses: [
        { _id: "1", name: "Bún chả", amount: 150000, category: "food", date: "2026-03-03", location: "Hà Nội", note: "" },
    ],
};

describe("buildExpensePdf", () => {
    it("builds a PDF with the totals, the comparison and the expenses (Vietnamese)", async () => {
        const lines = captureText();
        const buffer = await buildExpensePdf(trip, base, "vi");

        expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
        const text = lines.join("\n");
        expect(text).toContain("Báo cáo chi tiêu: Đà Lạt");
        expect(text).toContain("Đã chi: 150,000 VND");
        expect(text).toContain("Còn lại: 850,000 VND (15% đã dùng)");
        expect(text).toContain("Bún chả (Hà Nội)");
        expect(text).toContain("03/03/2026");
    });

    it("says how much the budget is exceeded", async () => {
        const lines = captureText();
        await buildExpensePdf(trip, { ...base, status: "over", remaining: -5000 }, "en");
        expect(lines.join("\n")).toContain("Over budget: 5,000 VND");
    });

    it("says there is no AI budget and no expenses when so", async () => {
        const lines = captureText();
        await buildExpensePdf(trip, { ...base, total: 0, budget: null, remaining: null, status: "none", byCategory: base.byCategory.map((c) => ({ ...c, spent: 0 })), comparison: [], expenses: [] }, "en");
        const text = lines.join("\n");
        expect(text).toContain("There is no AI budget to compare with.");
        expect(text).toContain("No expenses yet.");
    });

    it("spreads many expenses over several pages without failing", async () => {
        const expenses = Array.from({ length: 120 }, (_, i) => ({ _id: String(i), name: `Item ${i}`, amount: 1000, category: "other", date: "2026-03-02", location: "", note: "" }));
        const buffer = await buildExpensePdf(trip, { ...base, expenses }, "fr");
        expect(buffer.length).toBeGreaterThan(2000);
    });

    it("uses English labels for languages the PDF font cannot draw", () => {
        expect(expenseLabels("ja")).toBe(expenseLabels("en"));
        expect(expenseLabels("xx")).toBe(expenseLabels("vi"));
    });
});
