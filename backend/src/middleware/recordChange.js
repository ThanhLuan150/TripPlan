import tripChangeService from "../services/tripChangeService.js";

// Writes a line of the trip's change history once the request has been answered with a success
// (after viewTrip / editTrip / ownTrip, which set req.trip and req.tripRole).
//   router.post("/:id/places", editTrip, recordChange("addPlace", (req) => req.body?.name), ...)
const recordChange = (action, describe = () => "") => (req, res, next) => {
    res.on("finish", () => {
        if (res.statusCode >= 400 || !req.trip) {
            return;
        }
        tripChangeService.record({
            tripId: req.trip._id,
            actor: req.user,
            actorRole: req.tripRole ?? "owner",
            action,
            summary: describe(req),
        });
    });
    next();
};

export default recordChange;
