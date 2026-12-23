import mongoose from "mongoose";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import tripMemberRepository from "../repositories/tripMemberRepository.js";

// Who may open a trip (TRIP-001): its owner, or a member the owner invited. ONE place decides it, for the
// access middleware of the trip routes and for everything that must re-check a trip later (the Travel Copilot
// checks it every time a conversation is opened or continued).
//
// Returns { trip, role } with role "owner" | "edit" | "view", or null when the person has no access (a bad id,
// no such trip, a deleted trip, a stranger): callers answer 404 so a trip is never revealed to a stranger.
// An admin has no special access here: the admin panel reads trips through its own routes.
//
// The id may come straight from a request body (the Travel Copilot takes it from JSON), where it can be an object
// such as { "$ne": null }. It is only ever used as TEXT of 24 hexadecimal digits: anything else (an object, an
// array, a number, a 12-character string that merely casts to an id) is "no trip", never a query.
const OBJECT_ID = /^[0-9a-f]{24}$/i;

const idText = (value) => {
    if (typeof value === "string") {
        return OBJECT_ID.test(value) ? value : null;
    }
    return value instanceof mongoose.Types.ObjectId ? value.toHexString() : null;
};

const resolve = async (tripId, userId) => {
    const id = idText(tripId);
    if (id === null) {
        return null;
    }
    const owned = await tripPlanRepository.findOwnedById(id, userId);
    if (owned) {
        return { trip: owned, role: "owner" };
    }
    const member = await tripMemberRepository.findOne(id, userId);
    const shared = member ? await tripPlanRepository.findById(id) : null;
    return shared && shared.status !== "delete" ? { trip: shared, role: member.role } : null;
};

export default { resolve };
