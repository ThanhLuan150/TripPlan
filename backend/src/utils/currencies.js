// TRIP-006: the currencies the app lets people choose, with the number of decimals of their smallest unit
// (ISO 4217 minor units). This is NOT exchange-rate data: rates only ever come from the rate provider.
// VND is the LEDGER currency: every expense keeps its amount in whole VND next to the original amount.

export const BASE_CURRENCY = "VND";

// code -> decimals of the smallest unit
const DECIMALS = {
    VND: 0, USD: 2, EUR: 2, JPY: 0, KRW: 0, CNY: 2, GBP: 2, AUD: 2, CAD: 2, CHF: 2, SGD: 2, THB: 2, HKD: 2, TWD: 2,
    MYR: 2, IDR: 2, PHP: 2, INR: 2, LAK: 2, KHR: 2, MMK: 2, BND: 2, NZD: 2, SEK: 2, NOK: 2, DKK: 2, CZK: 2, PLN: 2,
    HUF: 2, TRY: 2, AED: 2, SAR: 2, QAR: 2, KWD: 3, BHD: 3, ILS: 2, EGP: 2, ZAR: 2, MXN: 2, BRL: 2, ARS: 2, CLP: 0,
    COP: 2, PEN: 2, RUB: 2, UAH: 2, MAD: 2, KZT: 2, LKR: 2, NPR: 2, PKR: 2, BDT: 2, MVR: 2, MOP: 2, ISK: 0,
};

export const CURRENCY_CODES = Object.keys(DECIMALS);
export const isSupportedCurrency = (code) => typeof code === "string" && Object.prototype.hasOwnProperty.call(DECIMALS, code);
export const decimalsOf = (code) => (isSupportedCurrency(code) ? DECIMALS[code] : 2);

// "usd", " USD " -> "USD"; anything that is not a supported code -> null
export const normalizeCurrency = (value) => {
    if (typeof value !== "string") {
        return null;
    }
    const code = value.trim().toUpperCase();
    return isSupportedCurrency(code) ? code : null;
};

// Rounds a money value to the smallest unit of the currency, half away from zero. `toPrecision(15)` first removes
// binary noise (1.005 * 100 = 100.49999999999999) so a value that is a half in decimal rounds like a human expects.
export const roundMoney = (value, code) => {
    const factor = 10 ** decimalsOf(code);
    const scaled = Number((value * factor).toPrecision(15));
    return (Math.sign(scaled) * Math.round(Math.abs(scaled))) / factor;
};

// rate -> a stable number (10 significant digits) so the rate stored with an expense is exactly the one shown
export const roundRate = (rate) => Number(Number(rate).toPrecision(10));

export const listCurrencies = () => CURRENCY_CODES.map((code) => ({ code, decimals: DECIMALS[code] }));
