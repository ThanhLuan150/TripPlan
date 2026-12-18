import currencyService from "../services/currencyService.js";
import asyncHandler from "../utils/asyncHandler.js";

// TRIP-006. Any signed-in user may read rates: they are public data of the provider, cached by the service.

const list = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Get currencies successfully", base: currencyService.BASE_CURRENCY, currencies: currencyService.listCurrencies() });
});

const rate = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Get exchange rate successfully", rate: await currencyService.getRate(req.query.from, req.query.to) });
});

const convert = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Convert successfully", conversion: await currencyService.convert(req.query) });
});

export default { list, rate, convert };
