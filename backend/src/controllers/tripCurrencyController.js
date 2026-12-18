import tripCurrencyService from "../services/tripCurrencyService.js";
import asyncHandler from "../utils/asyncHandler.js";

// TRIP-006: the default currency of a trip. Reading is open to everybody who can open the trip; only the owner changes it.

const get = asyncHandler(async (req, res) => {
    res.status(200).json(await tripCurrencyService.getCurrency(req.trip));
});

const set = asyncHandler(async (req, res) => {
    res.status(200).json(await tripCurrencyService.setCurrency(req.trip, req.body));
});

export default { get, set };
