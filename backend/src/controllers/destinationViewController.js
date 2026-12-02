import destinationViewService from "../services/destinationViewService.js";
import asyncHandler from "../utils/asyncHandler.js";

const record = asyncHandler(async (req, res) => {
    res.status(200).json(await destinationViewService.record(req.user, req.body));
});

// Always the caller's own history: no user id is read from the request.
const list = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store"); // private to the user and must show a new visit at once
    res.status(200).json(await destinationViewService.list(req.user));
});

const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await destinationViewService.remove(req.user, req.params.id));
});

const clear = asyncHandler(async (req, res) => {
    res.status(200).json(await destinationViewService.clear(req.user));
});

export default { record, list, remove, clear };
