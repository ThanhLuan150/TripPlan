import mongoose from "mongoose";
import conversationRepository from "../repositories/travelConversationRepository.js";
import asyncHandler from "../utils/asyncHandler.js";
import HttpError from "../utils/HttpError.js";

// req.params.id is a Travel Copilot conversation of the signed-in user -> req.conversation.
// The query is scoped to the caller: somebody else's conversation, a deleted one and a made-up id all answer the
// same 404, so a conversation is never revealed to anybody but the person who started it (an admin included).
export const ownConversation = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const conversation = mongoose.isValidObjectId(id) ? await conversationRepository.findOwned(id, req.user._id) : null;
    if (!conversation) {
        throw new HttpError(404, "This conversation does not exist");
    }
    req.conversation = conversation;
    next();
});

export default ownConversation;
