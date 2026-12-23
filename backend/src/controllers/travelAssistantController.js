import travelAssistantService from "../services/travelAssistantService.js";
import asyncHandler from "../utils/asyncHandler.js";

// Every call is about the conversations of the CALLER (req.user): the route loads a single conversation through
// ownConversation, scoped to the caller, so the service never receives somebody else's.

const createConversation = asyncHandler(async (req, res) => {
    res.status(201).json(await travelAssistantService.create(req.user, req.body));
});

const listConversations = asyncHandler(async (req, res) => {
    res.status(200).json(await travelAssistantService.list(req.user, req.query));
});

const getConversation = asyncHandler(async (req, res) => {
    res.status(200).json(await travelAssistantService.get(req.conversation, req.user));
});

const renameConversation = asyncHandler(async (req, res) => {
    res.status(200).json(await travelAssistantService.rename(req.conversation, req.user, req.body));
});

const deleteConversation = asyncHandler(async (req, res) => {
    res.status(200).json(await travelAssistantService.remove(req.conversation));
});

const getTripContext = asyncHandler(async (req, res) => {
    res.status(200).json(await travelAssistantService.tripContext(req.user, req.params.tripPlanId));
});

const sendMessage = asyncHandler(async (req, res) => {
    res.status(201).json(await travelAssistantService.sendMessage(req.conversation, req.user, req.body));
});

export default { createConversation, listConversations, getConversation, renameConversation, deleteConversation, getTripContext, sendMessage };
