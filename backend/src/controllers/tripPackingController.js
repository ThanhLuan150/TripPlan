import tripPackingService from "../services/tripPackingService.js";
import asyncHandler from "../utils/asyncHandler.js";

// Every call is about the packing list of the CALLER (req.user) for the trip the access middleware loaded.

const get = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.get(req.trip, req.user._id));
});

const create = asyncHandler(async (req, res) => {
    const result = await tripPackingService.create(req.trip, req.user._id);
    res.status(result.created ? 201 : 200).json(result);
});

const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.remove(req.trip, req.user._id));
});

const generate = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.generate(req.trip, req.user._id, req.body));
});

const addItem = asyncHandler(async (req, res) => {
    res.status(201).json(await tripPackingService.addItem(req.trip, req.user._id, req.body));
});

const updateItem = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.updateItem(req.trip, req.user._id, req.params.itemId, req.body));
});

const setPacked = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.setPacked(req.trip, req.user._id, req.params.itemId, req.body));
});

const removeItem = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.removeItem(req.trip, req.user._id, req.params.itemId));
});

const addCategory = asyncHandler(async (req, res) => {
    res.status(201).json(await tripPackingService.addCategory(req.trip, req.user._id, req.body));
});

const renameCategory = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.renameCategory(req.trip, req.user._id, req.params.categoryId, req.body));
});

const removeCategory = asyncHandler(async (req, res) => {
    res.status(200).json(await tripPackingService.removeCategory(req.trip, req.user._id, req.params.categoryId));
});

export default { get, create, remove, generate, addItem, updateItem, setPacked, removeItem, addCategory, renameCategory, removeCategory };
