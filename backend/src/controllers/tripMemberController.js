import tripInvitationService from "../services/tripInvitationService.js";
import tripMemberService from "../services/tripMemberService.js";
import tripChangeService from "../services/tripChangeService.js";
import asyncHandler from "../utils/asyncHandler.js";

const list = asyncHandler(async (req, res) => {
    res.status(200).json(await tripMemberService.list(req.trip, req.tripRole, req.user._id));
});

const invite = asyncHandler(async (req, res) => {
    res.status(201).json(await tripInvitationService.invite(req.trip, req.user, req.body));
});

const changeRole = asyncHandler(async (req, res) => {
    res.status(200).json(await tripMemberService.changeRole(req.trip, req.user, req.params.userId, req.body?.role));
});

const remove = asyncHandler(async (req, res) => {
    res.status(200).json(await tripMemberService.remove(req.trip, req.user, req.tripRole, req.params.userId));
});

const history = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await tripChangeService.list(req.trip, req.query));
});

const listSharedWithMe = asyncHandler(async (req, res) => {
    res.status(200).json(await tripMemberService.listSharedWithMe(req.user._id));
});

export default { list, invite, changeRole, remove, history, listSharedWithMe };
