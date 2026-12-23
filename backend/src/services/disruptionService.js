import mongoose from "mongoose";
import disruptionRepository from "../repositories/travelDisruptionRepository.js";
import suggestionRepository from "../repositories/recoverySuggestionRepository.js";
import historyRepository from "../repositories/recoveryHistoryRepository.js";
import imageRepository from "../repositories/imageRepository.js";
import userRepository from "../repositories/userRepository.js";
import tripChangeService from "./tripChangeService.js";
import assistantService from "./disruptionAssistantService.js";
import aiService from "./disruptionAiService.js";
import planService, { PlanError } from "./disruptionPlanService.js";
import { loadItinerary, isCalendarDate } from "./travelContextService.js";
import {
    DISRUPTION_CATEGORIES,
    MAX_ATTACHMENTS,
    MAX_CUSTOM_CATEGORY,
    MAX_DELAY_MINUTES,
    MAX_DESCRIPTION,
} from "../models/TravelDisruption.js";
import HttpError from "../utils/HttpError.js";

// AI-009 AI Travel Disruption Recovery Assistant: report an unexpected event, see what it affects, compare recovery
// scenarios, apply ONE after an explicit confirmation, undo it. Separate from the itinerary AI (generate / edit /
// regenerate a day): it never writes to a trip except through apply() and undo().
// Callers have already checked access to the trip (viewTrip / editTrip / disruptionAccess).

export const MAX_DISRUPTIONS_PER_TRIP = 50;
const MAX_AFFECTED = 20;
const FILE_URL = /\/files\/([a-f0-9]{24})$/i;

const bad = (message, code) => new HttpError(400, message, { code });
const conflict = (message, code) => new HttpError(409, message, { code });

// ---- report -----------------------------------------------------------------------------------

// Only images this person uploaded to this app: never a link to another site or somebody else's file.
const cleanAttachments = async (user, value, baseUrl) => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || value.length > MAX_ATTACHMENTS || value.some((url) => typeof url !== "string")) {
        throw bad(`attachments must be a list of at most ${MAX_ATTACHMENTS} image urls`, "INVALID_ATTACHMENT");
    }
    const ids = [...new Set(value.map((url) => FILE_URL.exec(url.trim())?.[1]))];
    for (const id of ids) {
        const file = id && (await imageRepository.findById(id));
        if (!file || String(file.metadata?.userId) !== String(user._id)) {
            throw bad("attachments must be images you uploaded", "INVALID_ATTACHMENT");
        }
    }
    return ids.map((id) => `${baseUrl}/files/${id.toLowerCase()}`);
};

const readReport = (body, plan) => {
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    if (!DISRUPTION_CATEGORIES.includes(input.category)) {
        throw bad(`category must be one of ${DISRUPTION_CATEGORIES.join(", ")}`, "INVALID_CATEGORY");
    }
    const description = typeof input.description === "string" ? input.description.trim() : "";
    if (!description || description.length > MAX_DESCRIPTION) {
        throw bad(`description must be text of 1 to ${MAX_DESCRIPTION} characters`, "INVALID_DESCRIPTION");
    }
    const customCategory = input.category === "other" && typeof input.customCategory === "string" ? input.customCategory.trim() : "";
    if (customCategory.length > MAX_CUSTOM_CATEGORY) {
        throw bad(`customCategory has at most ${MAX_CUSTOM_CATEGORY} characters`, "INVALID_CATEGORY");
    }

    const ids = input.affectedActivityIds ?? [];
    if (!Array.isArray(ids) || ids.length > MAX_AFFECTED || ids.some((id) => typeof id !== "string")) {
        throw bad(`affectedActivityIds must be a list of at most ${MAX_AFFECTED} ids`, "INVALID_ACTIVITY");
    }
    const dayOf = new Map(plan.days.flatMap((day) => day.activities.map((a) => [String(a._id), day])));
    const affectedActivityIds = [...new Set(ids)];
    if (!affectedActivityIds.every((id) => dayOf.has(id))) {
        throw bad("An affected activity is not part of this trip", "INVALID_ACTIVITY");
    }

    let date = input.date ?? null;
    if (date !== null) {
        if (!isCalendarDate(date) || !plan.days.some((day) => day.date === date)) {
            throw bad("date must be a day of this trip", "DATE_NOT_IN_TRIP");
        }
    } else {
        date = affectedActivityIds.map((id) => dayOf.get(id).date).filter(Boolean).sort()[0] ?? null;
    }

    const delay = input.expectedDelayMinutes ?? null;
    if (delay !== null && (!Number.isInteger(delay) || delay < 0 || delay > MAX_DELAY_MINUTES)) {
        throw bad(`expectedDelayMinutes must be a whole number from 0 to ${MAX_DELAY_MINUTES}`, "INVALID_DELAY");
    }
    return { category: input.category, description, ...(customCategory && { customCategory }), affectedActivityIds, date, expectedDelayMinutes: delay };
};

// ---- views ------------------------------------------------------------------------------------

const disruptionView = (disruption, names = new Map()) => ({
    id: String(disruption._id),
    tripPlanId: String(disruption.tripPlanId),
    reportedBy: names.get(String(disruption.reportedBy)) ?? "",
    category: disruption.category,
    customCategory: disruption.customCategory ?? "",
    description: disruption.description,
    affectedActivityIds: (disruption.affectedActivityIds ?? []).map(String),
    date: disruption.date ?? null,
    expectedDelayMinutes: disruption.expectedDelayMinutes ?? null,
    attachments: disruption.attachments ?? [],
    source: disruption.source ?? "user_reported",
    status: disruption.status,
    analysis: disruption.analysis ?? null,
    createdAt: disruption.createdAt,
});

const namesOf = async (ids) => {
    const unique = [...new Set(ids.filter(Boolean).map(String))];
    const users = unique.length > 0 ? await userRepository.findCardsByIds(unique) : [];
    return new Map(users.map((user) => [String(user._id), user.fullname || user.username]));
};

const numberOf = (plan, dayId) => plan.days.find((day) => day.id === String(dayId))?.number ?? null;

// A scenario with its preview against the itinerary as it is NOW. `stale` = the itinerary changed since: the
// scenario can no longer be applied.
const suggestionView = (suggestion, disruption, plan, currentFingerprint) => {
    const stale = suggestion.status !== "applied" && suggestion.baseFingerprint !== currentFingerprint;
    let preview = null;
    if (suggestion.status !== "applied" && !stale) {
        try {
            const result = planService.simulate(plan, suggestion.proposedChanges, { from: disruption.date });
            preview = planService.describeDays(plan.days, result.days.filter((d) => result.changedDayIds.includes(d.id)), result.changes);
        } catch (err) {
            if (!(err instanceof PlanError)) throw err;
        }
    }
    return {
        id: String(suggestion._id),
        scenario: suggestion.scenario,
        title: suggestion.title,
        impactSummary: suggestion.impactSummary,
        // with the day numbers, so a screen can say each change in words
        proposedChanges: suggestion.proposedChanges.map((operation) => ({
            ...operation,
            day: numberOf(plan, operation.dayId ?? operation.fromDayId),
            ...(operation.toDayId && { toDay: numberOf(plan, operation.toDayId) }),
        })),
        timeImpactMinutes: suggestion.timeImpactMinutes ?? null,
        // the app has no reliable price source for the places it suggests, so no figure is made up
        additionalCost: null,
        pros: suggestion.pros,
        cons: suggestion.cons,
        verify: suggestion.verify,
        status: suggestion.status,
        stale,
        applicable: preview !== null,
        preview,
        createdAt: suggestion.createdAt,
    };
};

const historyView = (entry, names) => ({
    id: String(entry._id),
    suggestionId: entry.suggestionId ? String(entry.suggestionId) : null,
    appliedBy: names.get(String(entry.appliedBy)) ?? "",
    appliedAt: entry.createdAt,
    undoneAt: entry.undoneAt ?? null,
    undoneBy: entry.undoneBy ? (names.get(String(entry.undoneBy)) ?? "") : null,
    days: planService.describeDays(
        entry.previousSnapshot.days.map((day) => ({ ...day, id: day.dayId })),
        (entry.appliedSnapshot?.days ?? []).map((day) => ({ ...day, id: day.dayId })),
    ),
});

// The whole disruption: what was reported, the analysis, the scenarios and what was applied.
const detail = async (disruption, trip, role, message = "Get disruption successfully") => {
    const [suggestions, history, plan] = await Promise.all([
        suggestionRepository.listByDisruption(disruption._id),
        historyRepository.listByDisruption(disruption._id),
        planService.loadPlan(trip),
    ]);
    const names = await namesOf([disruption.reportedBy, ...history.flatMap((h) => [h.appliedBy, h.undoneBy])]);
    const current = planService.fingerprint(plan.days);
    return {
        message,
        disruption: disruptionView(disruption, names),
        suggestions: suggestions.map((s) => suggestionView(s, disruption, plan, current)),
        history: history.map((entry) => historyView(entry, names)),
        canEdit: role !== "view",
    };
};

const get = (disruption, trip, role) => detail(disruption, trip, role);

const list = async (trip, role) => {
    const disruptions = await disruptionRepository.listByTrip(trip._id, MAX_DISRUPTIONS_PER_TRIP);
    const names = await namesOf(disruptions.map((d) => d.reportedBy));
    return {
        message: "Get disruptions successfully",
        disruptions: disruptions.map((d) => {
            const { analysis, ...view } = disruptionView(d, names);
            return view;
        }),
        canEdit: role !== "view",
    };
};

const report = async (trip, user, body, baseUrl = "") => {
    const input = readReport(body, await planService.loadPlan(trip));
    const attachments = await cleanAttachments(user, body?.attachments, baseUrl);
    if ((await disruptionRepository.countByTrip(trip._id)) >= MAX_DISRUPTIONS_PER_TRIP) {
        throw conflict(`A trip keeps up to ${MAX_DISRUPTIONS_PER_TRIP} disruption reports`, "DISRUPTION_LIMIT");
    }
    const created = await disruptionRepository.create({ ...input, attachments, tripPlanId: trip._id, reportedBy: user._id });
    return { message: "Disruption reported", disruption: disruptionView(created, await namesOf([user._id])) };
};

// ---- AI ---------------------------------------------------------------------------------------

// an applied plan has to be undone before the event is analysed again
const ensureOpen = (disruption) => {
    if (disruption.status === "applied" || disruption.status === "applying") {
        throw conflict("A recovery plan is applied: undo it first", "ALREADY_APPLIED");
    }
};

const analyze = async (disruption, trip, role, user) => {
    ensureOpen(disruption);
    const analysis = await assistantService.runAi(user._id, "analysis", async (options) => {
        const [itinerary, plan] = await Promise.all([loadItinerary(trip), planService.loadPlan(trip)]);
        return aiService.analyze(itinerary, disruption, plan.completed, options);
    });
    await suggestionRepository.removeProposed(disruption._id);
    const updated = await disruptionRepository.update(disruption._id, { analysis, status: "analyzed" });
    return detail(updated, trip, role, "Impact analysed");
};

const recoveryOptions = async (disruption, trip, role, user) => {
    ensureOpen(disruption);
    if (!disruption.analysis) {
        throw conflict("Analyse the disruption first", "NOT_ANALYZED");
    }
    const { scenarios, base } = await assistantService.runAi(user._id, "options", async (options) => {
        const [itinerary, plan] = await Promise.all([loadItinerary(trip), planService.loadPlan(trip)]);
        return { scenarios: await aiService.recoveryOptions(itinerary, plan, disruption, options), base: planService.fingerprint(plan.days) };
    });
    await suggestionRepository.removeProposed(disruption._id);
    await suggestionRepository.createMany(scenarios.map((s) => ({ ...s, disruptionId: disruption._id, tripPlanId: trip._id, baseFingerprint: base })));
    const updated = await disruptionRepository.update(disruption._id, { status: "options_ready" });
    return detail(updated, trip, role, "Recovery options created, nothing is changed yet");
};

// ---- apply / undo -----------------------------------------------------------------------------

const requireConfirmation = (body) => {
    if (body?.confirm !== true) {
        throw bad("Confirm the change: send confirm: true", "CONFIRMATION_REQUIRED");
    }
};

const apply = async (disruption, trip, role, user, body) => {
    requireConfirmation(body);
    const suggestions = await suggestionRepository.listByDisruption(disruption._id);
    const suggestion = suggestions.find((s) => String(s._id) === String(body.suggestionId ?? ""));
    if (!suggestion) {
        throw new HttpError(404, "This recovery option does not exist", { code: "SUGGESTION_NOT_FOUND" });
    }
    const claimed = await disruptionRepository.claim(disruption._id, ["options_ready", "undone"], "applying");
    if (!claimed) {
        throw conflict("A recovery plan is already applied or being applied", "ALREADY_APPLIED");
    }
    let history = null;
    try {
        const plan = await planService.loadPlan(trip);
        if (planService.fingerprint(plan.days) !== suggestion.baseFingerprint) {
            throw conflict("The itinerary changed since these options were made: create them again", "ITINERARY_CHANGED");
        }
        const operations = suggestion.proposedChanges;
        let result;
        try {
            result = planService.simulate(plan, operations, { from: disruption.date });
        } catch (err) {
            if (!(err instanceof PlanError)) throw err;
            throw conflict("This option can no longer be applied: create the options again", "ITINERARY_CHANGED");
        }
        const places = await planService.locateReplacements(trip, operations);
        // the original is stored BEFORE the first write, so it is never lost
        const previous = planService.previousSnapshot(plan, operations, result.changedDayIds);
        history = await historyRepository.create({
            tripPlanId: trip._id,
            disruptionId: disruption._id,
            suggestionId: suggestion._id,
            previousSnapshot: previous,
            appliedBy: user._id,
        });
        try {
            const applied = await planService.save(result, operations, places);
            await historyRepository.update(history._id, { appliedSnapshot: applied });
        } catch (err) {
            await planService.restore(previous);
            throw err;
        }
    } catch (err) {
        if (history) await historyRepository.remove(history._id);
        await disruptionRepository.update(disruption._id, { status: claimed.status });
        throw err;
    }
    await suggestionRepository.setStatus(suggestion._id, "applied");
    const updated = await disruptionRepository.update(disruption._id, { status: "applied" });
    await tripChangeService.record({ tripId: trip._id, actor: user, actorRole: role, action: "applyRecovery", summary: suggestion.title });
    return detail(updated, trip, role, "Recovery plan applied");
};

const undo = async (disruption, trip, role, user, body) => {
    requireConfirmation(body);
    const claimed = await disruptionRepository.claim(disruption._id, ["applied"], "applying");
    if (!claimed) {
        throw conflict("There is nothing to undo", "NOTHING_TO_UNDO");
    }
    let entry;
    try {
        entry = (await historyRepository.listByDisruption(disruption._id)).find((h) => !h.undoneAt);
        if (!entry?.appliedSnapshot) {
            throw conflict("There is nothing to undo", "NOTHING_TO_UNDO");
        }
        const plan = await planService.loadPlan(trip);
        const ids = entry.appliedSnapshot.days.map((day) => String(day.dayId));
        const currentDays = plan.days.filter((day) => ids.includes(day.id));
        const appliedDays = entry.appliedSnapshot.days.map((day) => ({ ...day, id: String(day.dayId) }));
        if (planService.fingerprint(currentDays) !== planService.fingerprint(appliedDays)) {
            throw conflict("The itinerary was edited after the plan was applied, so it cannot be undone automatically", "UNDO_CONFLICT");
        }
        // a place completed after it was replaced keeps the photo and points that were earned
        const before = new Map(entry.previousSnapshot.days.flatMap((d) => d.activities.map((a) => [String(a._id), a.nameLocation])));
        const earned = appliedDays.flatMap((d) => d.activities).some((a) => plan.completed.has(String(a._id)) && before.get(String(a._id)) !== a.nameLocation);
        if (earned) {
            throw conflict("A new place of this plan was already completed, so it cannot be undone", "UNDO_CONFLICT");
        }
        await planService.restore(entry.previousSnapshot);
    } catch (err) {
        await disruptionRepository.update(disruption._id, { status: "applied" });
        throw err;
    }
    await historyRepository.update(entry._id, { undoneAt: new Date(), undoneBy: user._id });
    if (entry.suggestionId && mongoose.isValidObjectId(entry.suggestionId)) {
        await suggestionRepository.setStatus(entry.suggestionId, "undone");
    }
    const updated = await disruptionRepository.update(disruption._id, { status: "undone" });
    await tripChangeService.record({ tripId: trip._id, actor: user, actorRole: role, action: "undoRecovery", summary: "" });
    return detail(updated, trip, role, "Recovery plan undone");
};

export default { report, list, get, analyze, recoveryOptions, apply, undo };
