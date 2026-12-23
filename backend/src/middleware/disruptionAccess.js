import mongoose from "mongoose";
import disruptionRepository from "../repositories/travelDisruptionRepository.js";
import tripAccessService from "../services/tripAccessService.js";
import asyncHandler from "../utils/asyncHandler.js";
import HttpError from "../utils/HttpError.js";

// req.params.id is a disruption of a trip the caller may open -> req.disruption, req.trip, req.tripRole.
// Someone without access to the trip gets the same 404 as for an id that does not exist.
const disruptionAccess = (needed) =>
    asyncHandler(async (req, res, next) => {
        const { id } = req.params;
        const disruption = mongoose.isValidObjectId(id) ? await disruptionRepository.findById(id) : null;
        const access = disruption ? await tripAccessService.resolve(disruption.tripPlanId, req.user._id) : null;
        if (!access) {
            throw new HttpError(404, "This disruption does not exist");
        }
        if (needed === "edit" && access.role === "view") {
            throw new HttpError(403, "You only have view access to this trip", { code: "VIEW_ONLY" });
        }
        req.disruption = disruption;
        req.trip = access.trip;
        req.tripRole = access.role;
        next();
    });

export const viewDisruption = disruptionAccess("view");
export const editDisruption = disruptionAccess("edit");
