import tripExpenseService from "../services/tripExpenseService.js";
import { normalizePdfLang } from "../services/tripPdfService.js";
import asyncHandler from "../utils/asyncHandler.js";

const listExpenses = asyncHandler(async (req, res) => {
    res.status(200).json(await tripExpenseService.listExpenses(req.trip, req.user._id, req.query));
});

const summary = asyncHandler(async (req, res) => {
    res.status(200).json(await tripExpenseService.summary(req.trip, req.user._id, req.query));
});

const createExpense = asyncHandler(async (req, res) => {
    res.status(201).json(await tripExpenseService.createExpense(req.trip, req.user._id, req.body));
});

const updateExpense = asyncHandler(async (req, res) => {
    res.status(200).json(await tripExpenseService.updateExpense(req.expense, req.body));
});

const deleteExpense = asyncHandler(async (req, res) => {
    res.status(200).json(await tripExpenseService.deleteExpense(req.expense));
});

const exportPdf = asyncHandler(async (req, res) => {
    const { filename, buffer } = await tripExpenseService.exportPdf(req.trip, req.user._id, normalizePdfLang(req.query?.lang));
    res.attachment(filename);
    res.send(buffer);
});

export default { listExpenses, summary, createExpense, updateExpense, deleteExpense, exportPdf };
