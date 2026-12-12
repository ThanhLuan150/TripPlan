import mongoose from "mongoose";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import tripMemberRepository from "../repositories/tripMemberRepository.js";
import tripNoteRepository from "../repositories/tripNoteRepository.js";
import tripExpenseRepository from "../repositories/tripExpenseRepository.js";
import chatRepository from "../repositories/chatRepository.js";
import challengeProgressRepository from "../repositories/challengeProgressRepository.js";
import asyncHandler from "../utils/asyncHandler.js";
import HttpError from "../utils/HttpError.js";

// Ownership checks, after `authenticate`: the resource must belong to req.user.
// Each one loads the resource onto req so the controller does not query it again.

// Access to a trip for its owner OR a member (TRIP-001). Loads the trip onto req.trip and the caller's
// role onto req.tripRole: "owner", "edit" or "view".
//   needed "view": the owner and every member; needed "edit": the owner and "edit" members.
// A person with no access gets 404 (the trip is not revealed); a "view" member who tries to change
// something gets 403, so a read only share can never edit through the API.
const tripAccess = (needed) =>
    asyncHandler(async (req, res, next) => {
        const { id } = req.params;
        let trip = null;
        let role = null;
        if (mongoose.isValidObjectId(id)) {
            trip = await tripPlanRepository.findOwnedById(id, req.user._id);
            role = trip ? "owner" : null;
            if (!trip) {
                const member = await tripMemberRepository.findOne(id, req.user._id);
                const shared = member ? await tripPlanRepository.findById(id) : null;
                if (shared && shared.status !== "delete") {
                    trip = shared;
                    role = member.role;
                }
            }
        }
        if (!trip) {
            throw new HttpError(404, "Data Trip not found!");
        }
        if (needed === "edit" && role === "view") {
            throw new HttpError(403, "You only have view access to this trip", { code: "VIEW_ONLY" });
        }
        req.trip = trip;
        req.tripRole = role;
        next();
    });

export const viewTrip = tripAccess("view");
export const editTrip = tripAccess("edit");

// req.params.id is a (not deleted) trip of the user -> req.trip
export const ownTrip = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const trip = mongoose.isValidObjectId(id) ? await tripPlanRepository.findOwnedById(id, req.user._id) : null;
    if (!trip) {
        throw new HttpError(404, "Data Trip not found!");
    }
    req.trip = trip;
    next();
});

// req.params.id must be a valid id (used where the trip may already be deleted, e.g. unfavorite)
export const validTripId = (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        throw new HttpError(404, "Data Trip not found!");
    }
    next();
};

// req.params.noteId is a note of req.trip written by the user -> req.note (run after ownTrip)
export const ownNote = asyncHandler(async (req, res, next) => {
    const { noteId } = req.params;
    const note = mongoose.isValidObjectId(noteId)
        ? await tripNoteRepository.findOwned(noteId, req.trip._id, req.user._id)
        : null;
    if (!note) {
        throw new HttpError(404, "Note not found!");
    }
    req.note = note;
    next();
});

// req.params.expenseId is an expense of req.trip recorded by the user -> req.expense (run after ownTrip)
export const ownExpense = asyncHandler(async (req, res, next) => {
    const { expenseId } = req.params;
    const expense = mongoose.isValidObjectId(expenseId)
        ? await tripExpenseRepository.findOwned(expenseId, req.trip._id, req.user._id)
        : null;
    if (!expense) {
        throw new HttpError(404, "Expense not found!");
    }
    req.expense = expense;
    next();
});

// req.params.id is a conversation of the user -> req.chat
export const ownChat = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const chat = mongoose.isValidObjectId(id) ? await chatRepository.findOwned(id, req.user._id) : null;
    if (!chat) {
        throw new HttpError(404, "This conversation does not exist");
    }
    req.chat = chat;
    next();
});

// req.body.chaId is a challenge of one of the user's trips -> req.challengeProgress
export const ownChallenge = asyncHandler(async (req, res, next) => {
    const { chaId } = req.body;
    const progress = mongoose.isValidObjectId(chaId)
        ? await challengeProgressRepository.findOne(req.user._id, chaId)
        : null;
    if (!progress) {
        throw new HttpError(404, "Challenge not found");
    }
    req.challengeProgress = progress;
    next();
});
