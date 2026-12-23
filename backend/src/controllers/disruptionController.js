import disruptionService from "../services/disruptionService.js";
import asyncHandler from "../utils/asyncHandler.js";
import env from "../config/env.js";

// The route middleware has already checked the caller may open the trip: req.trip, req.tripRole (and req.disruption).
const baseUrl = (req) => env.publicUrl || `${req.protocol}://${req.get("host")}`;

const report = asyncHandler(async (req, res) => {
    res.status(201).json(await disruptionService.report(req.trip, req.user, req.body, baseUrl(req)));
});

const list = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.list(req.trip, req.tripRole));
});

const get = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.get(req.disruption, req.trip, req.tripRole));
});

const analyze = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.analyze(req.disruption, req.trip, req.tripRole, req.user));
});

const recoveryOptions = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.recoveryOptions(req.disruption, req.trip, req.tripRole, req.user));
});

const apply = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.apply(req.disruption, req.trip, req.tripRole, req.user, req.body));
});

const undo = asyncHandler(async (req, res) => {
    res.status(200).json(await disruptionService.undo(req.disruption, req.trip, req.tripRole, req.user, req.body));
});

export default { report, list, get, analyze, recoveryOptions, apply, undo };
