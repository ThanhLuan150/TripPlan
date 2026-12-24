import HttpError from "../utils/HttpError.js";
import { findProvince } from "../utils/provinces.js";
import { stripAccents } from "../utils/searchPattern.js";

// AI-011: how a place is named: the same name in the same province is the same place.
export const MAX_PLACE_NAME = 200;

export const readName = (value) => {
    const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    if (!name || name.length > MAX_PLACE_NAME) throw new HttpError(400, `The place name is 1 to ${MAX_PLACE_NAME} characters`, { code: "INVALID_PLACE" });
    return name;
};

// a province of the app when it is one, else the city or country as typed
export const readProvince = (value) => {
    const province = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 100) : "";
    return findProvince(province) ?? province;
};

const plain = (value) => stripAccents(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const destinationKey = (name, province) => `${plain(name)}|${plain(province)}`;
