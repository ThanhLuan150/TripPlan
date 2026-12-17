import tripPlanRepository from "../repositories/tripPlanRepository.js";
import HttpError from "../utils/HttpError.js";
import { BASE_CURRENCY, decimalsOf, normalizeCurrency } from "../utils/currencies.js";

// The DEFAULT currency of a trip (TRIP-006): the currency new expenses start with and the converter opens on
// (a trip to Japan: JPY). Choosing it never changes an expense already recorded. Old trips have none and use VND.

export const currencyOf = (trip) => normalizeCurrency(trip?.currency) ?? BASE_CURRENCY;

const view = (trip) => {
    const currency = currencyOf(trip);
    return { tripId: trip._id, currency, decimals: decimalsOf(currency), ledgerCurrency: BASE_CURRENCY };
};

const getCurrency = async (trip) => ({ message: "Get trip currency successfully", ...view(trip) });

const setCurrency = async (trip, body) => {
    const currency = normalizeCurrency(body?.currency);
    if (!currency) {
        throw new HttpError(400, "currency must be a supported currency code", { code: "CURRENCY_NOT_SUPPORTED" });
    }
    const updated = await tripPlanRepository.updateById(trip._id, { $set: { currency } });
    return { message: "Trip currency updated", ...view(updated ?? { ...trip, currency }) };
};

export default { getCurrency, setCurrency, currencyOf };
