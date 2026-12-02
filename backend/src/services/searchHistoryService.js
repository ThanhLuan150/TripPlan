import mongoose from "mongoose";
import searchHistoryRepository from "../repositories/searchHistoryRepository.js";
import { MAX_SEARCH_HISTORY } from "../models/SearchHistory.js";
import { cleanKeyword, stripAccents } from "../utils/searchPattern.js";
import HttpError from "../utils/HttpError.js";

// Search history: the keywords the signed-in user searched lately. The user always comes from the
// token (never from the client). One row per keyword (a repeat search moves it to the top) and only
// the newest MAX_SEARCH_HISTORY are kept. Visitors without an account have no history (the routes
// require sign-in), so nothing is stored for them.

// Records a search. An empty keyword, one without any letter or digit ("!!!"), a non-text value or
// one over the search limit is refused (400) and nothing is stored.
const record = async (actor, body = {}) => {
    const { keyword, error } = cleanKeyword(body?.keyword);
    if (error) {
        throw new HttpError(400, error.replace("q ", "keyword "));
    }
    if (!/[\p{L}\p{N}]/u.test(keyword)) {
        throw new HttpError(400, "keyword must contain a letter or a digit");
    }
    const key = stripAccents(keyword).toLowerCase();
    await searchHistoryRepository.touch(actor._id, key, keyword);
    await searchHistoryRepository.trim(actor._id, MAX_SEARCH_HISTORY);
    return { message: "Search recorded" };
};

// The caller's own list, newest search first.
const list = async (actor) => {
    const rows = await searchHistoryRepository.listByUser(actor._id, MAX_SEARCH_HISTORY);
    return {
        message: "Get search history successfully",
        limit: MAX_SEARCH_HISTORY,
        items: rows.map((row) => ({ id: String(row._id), keyword: row.keyword, searchedAt: row.searchedAt })),
    };
};

// Deletes one keyword of the caller's own history (someone else's id looks like a missing one).
const remove = async (actor, id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(404, "Search history entry not found");
    }
    const { deletedCount } = await searchHistoryRepository.removeOwned(id, actor._id);
    if (!deletedCount) {
        throw new HttpError(404, "Search history entry not found");
    }
    return { message: "Search history entry removed" };
};

// Clears the whole history of the caller (idempotent).
const clear = async (actor) => {
    await searchHistoryRepository.clearByUser(actor._id);
    return { message: "Search history cleared" };
};

export default { record, list, remove, clear };
