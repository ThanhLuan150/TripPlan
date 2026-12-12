import tripInvitationService from "../services/tripInvitationService.js";
import asyncHandler from "../utils/asyncHandler.js";

const invite = asyncHandler(async (req, res) => {
    res.status(201).json(await tripInvitationService.invite(req.trip, req.user, req.body));
});

const listForTrip = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await tripInvitationService.listForTrip(req.trip));
});

const revoke = asyncHandler(async (req, res) => {
    res.status(200).json(await tripInvitationService.revoke(req.trip, req.user, req.params.invitationId));
});

const listMine = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await tripInvitationService.listMine(req.user._id));
});

const countMine = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await tripInvitationService.countMine(req.user._id));
});

const accept = asyncHandler(async (req, res) => {
    res.status(200).json(await tripInvitationService.accept(req.user, req.params.invitationId));
});

const decline = asyncHandler(async (req, res) => {
    res.status(200).json(await tripInvitationService.decline(req.user, req.params.invitationId));
});

export default { invite, listForTrip, revoke, listMine, countMine, accept, decline };
