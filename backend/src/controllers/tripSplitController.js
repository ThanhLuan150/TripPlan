import tripSplitService from "../services/tripSplitService.js";
import asyncHandler from "../utils/asyncHandler.js";

const listExpenses = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.listExpenses(req.trip));
});

const getExpense = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.getExpense(req.trip, req.params.expenseId));
});

const createExpense = asyncHandler(async (req, res) => {
    res.status(201).json(await tripSplitService.createExpense(req.trip, req.user, req.body));
});

const updateExpense = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.updateExpense(req.trip, req.user, req.params.expenseId, req.body));
});

const deleteExpense = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.deleteExpense(req.trip, req.user, req.params.expenseId));
});

const overview = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.overview(req.trip, req.user._id));
});

const listSettlements = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.listSettlements(req.trip));
});

const createSettlement = asyncHandler(async (req, res) => {
    res.status(201).json(await tripSplitService.createSettlement(req.trip, req.user, req.body));
});

const voidSettlement = asyncHandler(async (req, res) => {
    res.status(200).json(await tripSplitService.voidSettlement(req.trip, req.user, req.params.settlementId));
});

export default { listExpenses, getExpense, createExpense, updateExpense, deleteExpense, overview, listSettlements, createSettlement, voidSettlement };
