import mongoose from "mongoose";
import destinationViewRepository from "../repositories/destinationViewRepository.js";
import { MAX_RECENT_DESTINATIONS } from "../models/DestinationView.js";
import { findProvince } from "../utils/provinces.js";
import HttpError from "../utils/HttpError.js";

// Recent destinations: the places the signed-in user opened lately. The user always comes from the
// token (never from the client). One row per place (a repeat visit moves it to the top) and only
// the newest MAX_RECENT_DESTINATIONS are kept.

// Records a visit. Only an existing destination (exact province name) is stored, else 404.
const record = async (actor, body = {}) => {
    const destination = findProvince(body.destination);
    if (!destination) {
        throw new HttpError(404, "Destination not found");
    }
    await destinationViewRepository.touch(actor._id, destination);
    await destinationViewRepository.trim(actor._id, MAX_RECENT_DESTINATIONS);
    return { message: "Destination view recorded" };
};

// The caller's own list, newest visit first.
const list = async (actor) => {
    const rows = await destinationViewRepository.listByUser(actor._id, MAX_RECENT_DESTINATIONS);
    return {
        message: "Get recent destinations successfully",
        limit: MAX_RECENT_DESTINATIONS,
        items: rows.map((row) => ({ id: String(row._id), destination: row.destination, viewedAt: row.viewedAt })),
    };
};

// Deletes one entry of the caller's own history (someone else's id looks like a missing one).
const remove = async (actor, id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(404, "Recent destination not found");
    }
    const { deletedCount } = await destinationViewRepository.removeOwned(id, actor._id);
    if (!deletedCount) {
        throw new HttpError(404, "Recent destination not found");
    }
    return { message: "Recent destination removed" };
};

// Clears the whole history of the caller (idempotent).
const clear = async (actor) => {
    await destinationViewRepository.clearByUser(actor._id);
    return { message: "Recent destinations cleared" };
};

export default { record, list, remove, clear };
