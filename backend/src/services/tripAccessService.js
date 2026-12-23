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
const resolve = async (tripId, userId) => {
    if (!mongoose.isValidObjectId(tripId)) {
        return null;
    }
    const owned = await tripPlanRepository.findOwnedById(tripId, userId);
    if (owned) {
        return { trip: owned, role: "owner" };
    }
    const member = await tripMemberRepository.findOne(tripId, userId);
    const shared = member ? await tripPlanRepository.findById(tripId) : null;
    return shared && shared.status !== "delete" ? { trip: shared, role: member.role } : null;
};

export default { resolve };
