import PDFDocument from "pdfkit";
import { COLOR, FONT_BOLD, FONT_REGULAR, formatDate, formatMoney, PDF_LANGUAGES } from "./tripPdfService.js";

// PDF of the expense report of a trip: totals, the AI budget compared with what was spent, the
// spending by category and the list of expenses by day. Only reads the report it is given.
const LABELS = {
    vi: {
        title: "Báo cáo chi tiêu", location: "Địa điểm", dates: "Thời gian", spent: "Đã chi", budget: "Ngân sách AI (ước tính)",
        remaining: "Còn lại", over: "Vượt ngân sách", noBudget: "Chưa có ngân sách AI để so sánh.", byCategory: "Theo danh mục",
        comparison: "So sánh với ngân sách AI", expenses: "Danh sách chi tiêu", none: "Chưa có khoản chi nào.", page: "Trang",
        category: "Danh mục", unnamed: "Chuyến đi", total: "Tổng", used: "đã dùng", near: "Sắp hết ngân sách",
        cats: { transport: "Di chuyển", accommodation: "Lưu trú", food: "Ăn uống", activities: "Hoạt động", shopping: "Mua sắm", other: "Khác" },
    },
    en: {
        title: "Expense report", location: "Destination", dates: "Dates", spent: "Spent", budget: "AI budget (estimate)",
        remaining: "Remaining", over: "Over budget", noBudget: "There is no AI budget to compare with.", byCategory: "By category",
        comparison: "Compared with the AI budget", expenses: "Expenses", none: "No expenses yet.", page: "Page",
        category: "Category", unnamed: "Trip", total: "Total", used: "used", near: "Close to the budget",
        cats: { transport: "Transportation", accommodation: "Accommodation", food: "Food", activities: "Activities", shopping: "Shopping", other: "Other" },
    },
    fr: {
        title: "Rapport de dépenses", location: "Destination", dates: "Dates", spent: "Dépensé", budget: "Budget IA (estimation)",
        remaining: "Restant", over: "Budget dépassé", noBudget: "Aucun budget IA à comparer.", byCategory: "Par catégorie",
        comparison: "Comparé au budget IA", expenses: "Dépenses", none: "Aucune dépense.", page: "Page",
        category: "Catégorie", unnamed: "Voyage", total: "Total", used: "utilisé", near: "Proche du budget",
        cats: { transport: "Transport", accommodation: "Hébergement", food: "Repas", activities: "Activités", shopping: "Achats", other: "Autre" },
    },
};

// CJK languages have no glyph in the PDF fonts: they get the English labels (like the trip PDF)
export const expenseLabels = (lang) => LABELS[lang] ?? (PDF_LANGUAGES.includes(lang) ? LABELS.en : LABELS.vi);

export const buildExpensePdf = (trip, report, lang = "vi") =>
    new Promise((resolve, reject) => {
        const t = expenseLabels(lang);
        const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true, info: { Title: `${t.title} - ${trip.nameTrip || t.unnamed}` } });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const bottom = () => doc.page.height - doc.page.margins.bottom;
        const ensureSpace = (needed) => {
            if (doc.y + needed > bottom()) {
                doc.addPage();
            }
        };
        const left = doc.page.margins.left;
        const width = doc.page.width - left - doc.page.margins.right;
        const heading = (text) => {
            ensureSpace(60);
            doc.moveDown(0.8);
            doc.font(FONT_BOLD).fontSize(13).fillColor(COLOR.accent).text(text);
            doc.moveDown(0.3);
        };
        // a row of cells; `cols` are the widths, the last cell is right aligned
        const row = (cells, cols, { bold = false, color = COLOR.text } = {}) => {
            ensureSpace(20);
            const y = doc.y;
            let x = left;
            let tallest = 0;
            doc.font(bold ? FONT_BOLD : FONT_REGULAR).fontSize(10).fillColor(color);
            cells.forEach((cell, i) => {
                const last = i > 0 && i === cells.length - 1;
                doc.text(String(cell), x, y, { width: cols[i] - 6, align: last ? "right" : "left" });
                tallest = Math.max(tallest, doc.y - y);
                x += cols[i];
            });
            doc.x = left;
            doc.y = y + tallest + 3;
        };

        try {
            doc.font(FONT_BOLD).fontSize(20).fillColor(COLOR.text).text(`${t.title}: ${trip.nameTrip || trip.location || t.unnamed}`);
            doc.moveDown(0.3);
            doc.font(FONT_REGULAR).fontSize(11).fillColor(COLOR.muted);
            if (trip.location) {
                doc.text(`${t.location}: ${trip.location}`);
            }
            const range = [formatDate(trip.startDate), formatDate(trip.endDate)].filter(Boolean).join(" - ");
            if (range) {
                doc.text(`${t.dates}: ${range}`);
            }

            heading(t.total);
            doc.font(FONT_BOLD).fontSize(12).fillColor(COLOR.text).text(`${t.spent}: ${formatMoney(report.total)}`);
            doc.font(FONT_REGULAR).fontSize(11);
            if (report.budget) {
                doc.text(`${t.budget}: ${formatMoney(report.budget.total)}`);
                doc.fillColor(report.status === "over" ? "#be123c" : COLOR.text)
                    .text(report.remaining < 0
                        ? `${t.over}: ${formatMoney(-report.remaining)}`
                        : `${t.remaining}: ${formatMoney(report.remaining)} (${report.percentUsed}% ${t.used})`);
                if (report.status === "near") {
                    doc.fillColor("#b45309").text(t.near);
                }
            } else {
                doc.fillColor(COLOR.muted).text(t.noBudget);
            }

            heading(t.byCategory);
            const catCols = [width * 0.6, width * 0.4];
            row([t.category, t.spent], catCols, { bold: true, color: COLOR.muted });
            report.byCategory.filter((c) => c.spent > 0).forEach((c) => row([t.cats[c.key], formatMoney(c.spent)], catCols));
            if (report.total === 0) {
                row([t.none, ""], catCols, { color: COLOR.muted });
            }

            if (report.budget) {
                heading(t.comparison);
                const cols = [width * 0.28, width * 0.24, width * 0.24, width * 0.24];
                row([t.category, t.budget.split(" (")[0], t.spent, t.remaining], cols, { bold: true, color: COLOR.muted });
                report.comparison.forEach((c) =>
                    row([t.cats[c.key], formatMoney(c.budget), formatMoney(c.spent), formatMoney(c.remaining)], cols, { color: c.over ? "#be123c" : COLOR.text }));
            }

            heading(t.expenses);
            if (report.expenses.length === 0) {
                doc.font(FONT_REGULAR).fontSize(11).fillColor(COLOR.muted).text(t.none);
            }
            const cols = [width * 0.16, width * 0.36, width * 0.26, width * 0.22];
            [...report.expenses].sort((a, b) => a.date.localeCompare(b.date)).forEach((e) =>
                row([formatDate(e.date), `${e.name}${e.location ? ` (${e.location})` : ""}`, t.cats[e.category], formatMoney(e.amount)], cols));

            const { count } = doc.bufferedPageRange();
            for (let i = 0; i < count; i++) {
                doc.switchToPage(i);
                const margin = doc.page.margins.bottom;
                doc.page.margins.bottom = 0;
                doc.font(FONT_REGULAR).fontSize(9).fillColor(COLOR.muted).text(`${t.page} ${i + 1}/${count}`, left, doc.page.height - margin + 18, { width, align: "center" });
                doc.page.margins.bottom = margin;
            }
            doc.end();
        } catch (error) {
            reject(error);
        }
    });
