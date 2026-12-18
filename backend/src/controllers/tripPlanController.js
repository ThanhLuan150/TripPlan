import tripService from "../services/tripService.js";
import tripAiEditService from "../services/tripAiEditService.js";
import tripShareService from "../services/tripShareService.js";
import tripVisibilityService from "../services/tripVisibilityService.js";
import tripPlaceService from "../services/tripPlaceService.js";
import asyncHandler from "../utils/asyncHandler.js";
import { normalizePdfLang } from "../services/tripPdfService.js";

const addPlace = asyncHandler(async (req, res) => {
    res.status(201).json(await tripPlaceService.addPlace(req.trip, req.user._id, req.body));
});

const proposeAiEdit = asyncHandler(async (req, res) => {
    res.status(200).json(await tripAiEditService.proposeEdit(req.trip, req.user._id, req.body?.instruction));
});

const applyAiEdit = asyncHandler(async (req, res) => {
    res.status(200).json(await tripAiEditService.applyEdit(req.trip, req.user._id, req.body?.proposalId));
});

const discardAiEdit = asyncHandler(async (req, res) => {
    res.status(200).json(await tripAiEditService.discardProposal(req.trip, req.user._id, req.params.proposalId));
});

const generatePlans = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.generatePlans(req.user._id, req.body));
});

const saveTrip = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.saveTrip(req.user._id, req.body));
});

const listTrips = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.listTrips(req.user._id));
});

const getTripDetail = asyncHandler(async (req, res) => {
    // role: "owner" | "edit" | "view" (set by the access middleware) so the clients show or hide editing
    res.status(200).json({ ...(await tripService.getTripDetail(req.trip, req.user._id)), role: req.tripRole ?? "owner" });
});

const deleteTrip = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.deleteTrip(req.trip));
});

const getTripLocations = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.getTripLocations(req.trip));
});

const duplicateTrip = asyncHandler(async (req, res) => {
    res.status(201).json(await tripService.duplicateTrip(req.trip, req.user._id));
});

const exportTripPdf = asyncHandler(async (req, res) => {
    const lang = normalizePdfLang(req.query?.lang);
    const { filename, buffer } = await tripService.exportTripPdf(req.trip, req.user._id, lang);
    res.attachment(filename); // also sets Content-Type: application/pdf from the extension
    res.send(buffer);
});

const listFavoriteTrips =asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.listFavoriteTrips(req.user._id));
});

const addFavoriteTrip = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.addFavoriteTrip(req.trip, req.user._id));
});

const removeFavoriteTrip = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.removeFavoriteTrip(req.params.id, req.user._id));
});

const getShareStatus = asyncHandler(async (req, res) => {
    res.status(200).json(await tripShareService.getShareStatus(req.trip));
});

const enableShare = asyncHandler(async (req, res) => {
    res.status(200).json(await tripShareService.enableShare(req.trip));
});

const disableShare = asyncHandler(async (req, res) => {
    res.status(200).json(await tripShareService.disableShare(req.trip));
});

const getVisibility = asyncHandler(async (req, res) => {
    res.status(200).json(await tripVisibilityService.getVisibility(req.trip));
});

const setDescription = asyncHandler(async (req, res) => {
    res.status(200).json(await tripService.setDescription(req.trip, req.body?.description));
});

const setVisibility = asyncHandler(async (req, res) => {
    res.status(200).json(await tripVisibilityService.setVisibility(req.trip, req.body?.visibility));
});

export default { setDescription, addPlace, discardAiEdit, proposeAiEdit, applyAiEdit, getVisibility, setVisibility, getShareStatus, enableShare, disableShare, exportTripPdf, listFavoriteTrips, addFavoriteTrip, removeFavoriteTrip, duplicateTrip, generatePlans, saveTrip, listTrips, getTripDetail, deleteTrip, getTripLocations };
