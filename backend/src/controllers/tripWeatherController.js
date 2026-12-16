import weatherService from "../services/weatherService.js";
import tripDayRegenerateService from "../services/tripDayRegenerateService.js";
import asyncHandler from "../utils/asyncHandler.js";

// TRIP-005. Reading the weather is open to everybody who can open the trip (the trip is req.trip, loaded by the
// access middleware); the AI suggestion needs edit rights because it prepares a change of the itinerary.

const getTrip = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Get weather successfully", weather: await weatherService.getTripWeather(req.trip) });
});

const getDay = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Get weather successfully", weather: await weatherService.getDayWeather(req.trip, req.params.dayId) });
});

// The AI proposes a change of ONE day because of its weather. NOTHING is saved: the user accepts through
// POST /day-regeneration/apply (or rejects through DELETE /day-regeneration/:proposalId).
const suggest = asyncHandler(async (req, res) => {
    const adjustment = await weatherService.adjustmentFor(req.trip, req.body?.dayId);
    const result = await tripDayRegenerateService.proposeDay(req.trip, req.user._id, req.body?.dayId, "", { mode: adjustment.mode === "balanced" ? null : adjustment.mode });
    res.status(200).json({
        ...result,
        weather: { mode: adjustment.mode, day: adjustment.day, provider: adjustment.provider },
    });
});

export default { getTrip, getDay, suggest };
