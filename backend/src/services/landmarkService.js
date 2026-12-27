import mongoose from "mongoose";
import repository from "../repositories/landmarkRepository.js";
import adminRepository from "../repositories/landmarkAdminRepository.js";
import imageRepository from "../repositories/landmarkImageRepository.js";
import tripAccessService from "./tripAccessService.js";
import admin from "./landmarkAdminService.js";
import aiService from "./landmarkAiService.js";
import references from "./landmarkReferenceService.js";
import { isCertain, presentKnowledge } from "./landmarkRules.js";
import { LANDMARK_IMAGE_TYPES } from "./landmarkConstants.js";
import { MAX_LANDMARK_QUESTION } from "../models/LandmarkConversation.js";
import { MAX_SAVED_LANDMARKS } from "../models/SavedLandmark.js";
import HttpError from "../utils/HttpError.js";
import { detectImageType } from "../utils/imageType.js";
import { currentLanguage } from "../utils/requestLanguage.js";

// AI-014 AI Landmark Recognition & Discovery. Everything belongs to ONE person: someone else's id answers 404.

export const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_BATCH = 100;
const EARLIER_TURNS = 4;

const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const bad = (message, code) => new HttpError(400, message, { code });

const activeSourceIds = async () => new Set((await adminRepository.findActiveSources()).map((source) => String(source._id)));

// ---- views ---------------------------------------------------------------------------------------

const imageExpiry = (row, settings) => new Date(new Date(row.createdAt).getTime() + settings.retentionDays * DAY_MS);

const head = (row, settings, now = new Date()) => {
    const hasImage = Boolean(row.imageReference) && imageExpiry(row, settings) > now;
    return {
        id: String(row._id),
        tripPlanId: row.tripPlanId ? String(row.tripPlanId) : null,
        status: row.status,
        errorCode: row.errorCode ?? null,
        language: row.language,
        createdAt: row.createdAt,
        hasImage,
        imageExpiresAt: hasImage ? imageExpiry(row, settings) : null,
    };
};

const presentTurn = (turn) => ({
    id: String(turn._id),
    candidateId: String(turn.candidateId),
    question: turn.question,
    answer: turn.answer,
    grounded: turn.grounded,
    sourceIds: turn.sourceIds,
    createdAt: turn.createdAt,
});

const detail = async (user, row, settings) => {
    const [candidates, turns, active] = await Promise.all([
        repository.listCandidates(row._id),
        repository.listConversations(row._id, user._id),
        activeSourceIds(),
    ]);
    const saved = new Map(
        (await repository.findSavedByCandidates(user._id, candidates.map((c) => c._id))).map((s) => [String(s.candidateId), String(s._id)]),
    );
    return {
        recognition: head(row, settings),
        certain: isCertain(candidates),
        candidates: candidates.map((c) => ({ id: String(c._id), savedId: saved.get(String(c._id)) ?? null, ...presentKnowledge(c, active) })),
        conversation: turns.map(presentTurn),
    };
};

// ---- analyze -------------------------------------------------------------------------------------

const checkImage = (file, settings) => {
    if (!file?.buffer?.length) throw bad("No image in the \"image\" field", "IMAGE_MISSING");
    const detected = detectImageType(file.buffer);
    if (!detected || !LANDMARK_IMAGE_TYPES.includes(detected.type)) throw bad("Only JPEG, PNG or WEBP images", "IMAGE_TYPE");
    if (file.buffer.length > settings.maxImageMb * 1024 * 1024) {
        throw new HttpError(413, `Image is larger than ${settings.maxImageMb} MB`, { code: "IMAGE_TOO_LARGE", maxImageMb: settings.maxImageMb });
    }
    return detected;
};

const readTripId = async (user, value) => {
    if (value === undefined || value === null || value === "") return null;
    const access = typeof value === "string" && mongoose.isValidObjectId(value) ? await tripAccessService.resolve(value, user._id) : null;
    if (!access) throw notFound("trip");
    return access.trip._id;
};

const removeImage = async (id) => {
    try {
        await imageRepository.remove(id);
        return true;
    } catch (err) {
        // a photo that is already gone is not a failure
        if (/FileNotFound|File not found/i.test(err.message)) return true;
        console.error(`[landmark] photo ${id} not deleted: ${err.message}`);
        return false;
    }
};

// identify -> look up trusted sources -> explain from those sources only
const recognise = async (image, language, settings, options) => {
    const found = await aiService.identify(image, language, { ...options, maxCandidates: settings.maxCandidates });
    const candidates = await Promise.all(found.map(async (candidate) => ({ ...candidate, ...(await references.retrieve(candidate, language, settings)) })));
    const sourced = candidates.filter((c) => c.sources.length);
    let details = [];
    if (sourced.length) {
        try {
            details = await aiService.explain(sourced, language, options);
        } catch (err) {
            // the identification stands on its own; the page then says no details are available
            console.error(`[landmark] details not written: ${err.message}`);
        }
    }
    return candidates.map(({ englishName, sources, nearby, ...candidate }, position) => ({
        ...candidate,
        position,
        sourceReferences: sources,
        metadata: { englishName, nearby, details: details[sourced.findIndex((c) => c.landmarkName === candidate.landmarkName)] ?? {} },
    }));
};

const analyze = async (user, file, body = {}) => {
    const settings = await admin.admit(user._id, "analyze");
    const image = checkImage(file, settings);
    const tripPlanId = await readTripId(user, body.tripPlanId);
    const language = currentLanguage();
    const imageReference = await imageRepository.save(file.buffer, {
        filename: `${user._id}-${Date.now()}.${image.ext}`,
        contentType: image.type,
        metadata: { userId: user._id },
    });
    const row = await repository.create({ userId: user._id, tripPlanId, imageReference, language, status: "processing" });
    try {
        const candidates = await admin.track(user._id, "analyze", settings, async (options) => {
            const list = await recognise({ buffer: file.buffer, mimeType: image.type }, language, settings, options);
            return list;
        }, (list) => (list.length ? "ok" : "unknown"));
        if (candidates.length) {
            await repository.createCandidates(candidates.map((c) => ({ ...c, recognitionId: row._id, userId: user._id })));
        }
        const done = await repository.update(row._id, { status: candidates.length ? "completed" : "unknown" });
        return detail(user, done, settings);
    } catch (err) {
        await removeImage(imageReference);
        await repository.update(row._id, { status: "failed", errorCode: err.body?.code ?? "AI_ERROR", imageReference: null });
        throw err;
    }
};

// ---- history -------------------------------------------------------------------------------------

const history = async (user, { page } = {}) => {
    const current = Math.max(1, Number.parseInt(page, 10) || 1);
    const [rows, total, settings] = await Promise.all([
        repository.listByUser(user._id, { skip: (current - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
        repository.countByUser(user._id),
        admin.getSettings(),
    ]);
    // the first two candidates of each: whether the first may be shown as fact depends on the second
    const leading = new Map();
    for (const candidate of await repository.listTopCandidates(rows.map((r) => r._id))) {
        const key = String(candidate.recognitionId);
        leading.set(key, [...(leading.get(key) ?? []), candidate]);
    }
    return {
        recognitions: rows.map((row) => {
            const candidates = leading.get(String(row._id)) ?? [];
            const [top] = candidates;
            return { ...head(row, settings), top: top ? { landmarkName: top.landmarkName, location: top.location, confidence: top.confidence, certain: isCertain(candidates) } : null };
        }),
        page: current,
        pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        total,
        // the upload rules the client shows before anything is sent
        limits: { enabled: settings.enabled, maxImageMb: settings.maxImageMb, retentionDays: settings.retentionDays },
    };
};

const owned = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findOwned(id, user._id) : null;
    if (!row) throw notFound("recognition");
    return row;
};

const get = async (user, id) => detail(user, await owned(user, id), await admin.getSettings());

const remove = async (user, id) => {
    const row = await owned(user, id);
    if (row.imageReference && !(await removeImage(row.imageReference))) {
        throw new HttpError(500, "The photo could not be deleted, try again");
    }
    await repository.remove(row._id);
    return { message: "Recognition deleted" };
};

// The stored photo, for its owner only: { file, stream }
const image = async (user, id) => {
    const [row, settings] = await Promise.all([owned(user, id), admin.getSettings()]);
    const file = head(row, settings).hasImage ? await imageRepository.findById(row.imageReference) : null;
    if (!file) throw notFound("photo");
    return { file, stream: imageRepository.openDownloadStream(file._id) };
};

// ---- questions -----------------------------------------------------------------------------------

const candidateOf = async (row, candidateId) => {
    const candidates = await repository.listCandidates(row._id);
    const found = candidateId ? candidates.find((c) => String(c._id) === String(candidateId)) : candidates[0];
    if (!found) throw notFound("landmark");
    return found;
};

const ask = async (user, id, body) => {
    const question = typeof body?.question === "string" ? body.question.replace(/\s+/g, " ").trim() : "";
    if (!question || question.length > MAX_LANDMARK_QUESTION) throw bad(`Ask a question of 1 to ${MAX_LANDMARK_QUESTION} characters`, "INVALID_QUESTION");
    const row = await owned(user, id);
    const candidate = await candidateOf(row, body.candidateId);
    const settings = await admin.admit(user._id, "question");
    const known = presentKnowledge(candidate, await activeSourceIds());
    const usable = new Set(known.sourceReferences.map((ref) => ref.id));
    const earlier = (await repository.listConversations(row._id, user._id))
        .filter((turn) => String(turn.candidateId) === String(candidate._id) && turn.grounded)
        .slice(-EARLIER_TURNS)
        .map((turn) => ({ question: turn.question, answer: turn.answer }));
    const sources = candidate.sourceReferences.filter((ref) => usable.has(ref.id));
    // with nothing to rely on there is nothing to ask the AI about
    const reply = sources.length || known.nearby.length
        ? await admin.track(user._id, "question", settings, (options) =>
            aiService.answerQuestion({ candidate: known, sources, earlier, question, language: currentLanguage() }, options))
        : { answer: "", grounded: false, sourceIds: [] };
    const turn = await repository.addConversation({ recognitionId: row._id, candidateId: candidate._id, userId: user._id, question, ...reply });
    return { turn: presentTurn(turn) };
};

// ---- the saved collection ------------------------------------------------------------------------

const presentSaved = (row, active) => ({ id: String(row._id), candidateId: String(row.candidateId), createdAt: row.createdAt, ...presentKnowledge(row, active) });

const save = async (user, id, body) => {
    const row = await owned(user, id);
    const candidate = await candidateOf(row, body?.candidateId);
    const already = await repository.findSavedByCandidates(user._id, [candidate._id]);
    if (!already.length && (await repository.countSaved(user._id)) >= MAX_SAVED_LANDMARKS) {
        throw new HttpError(409, `Your collection is full (${MAX_SAVED_LANDMARKS} landmarks)`, { code: "COLLECTION_FULL" });
    }
    const { landmarkName, location, confidence, description, sourceReferences, metadata } = candidate;
    const saved = await repository.save(user._id, candidate._id, { landmarkName, location, confidence, description, sourceReferences, metadata });
    return { saved: presentSaved(saved, await activeSourceIds()) };
};

const listSaved = async (user) => {
    const [rows, active] = await Promise.all([repository.listSaved(user._id), activeSourceIds()]);
    return { landmarks: rows.map((row) => presentSaved(row, active)) };
};

const getSaved = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findSavedOwned(id, user._id) : null;
    if (!row) throw notFound("saved landmark");
    return { saved: presentSaved(row, await activeSourceIds()) };
};

const removeSaved = async (user, id) => {
    if (!mongoose.isValidObjectId(id) || !(await repository.removeSavedOwned(id, user._id))) throw notFound("saved landmark");
    return { message: "Removed from your collection" };
};

// ---- retention -----------------------------------------------------------------------------------

// Deletes the photos older than the retention of the settings; what was recognised stays.
const purgeExpiredImages = async (now = new Date()) => {
    const { retentionDays } = await admin.getSettings();
    const rows = await repository.listImagesOlderThan(new Date(now.getTime() - retentionDays * DAY_MS), PURGE_BATCH);
    let removed = 0;
    for (const row of rows) {
        if (await removeImage(row.imageReference)) {
            await repository.update(row._id, { imageReference: null });
            removed += 1;
        }
    }
    return removed;
};

export default { analyze, history, get, remove, image, ask, save, listSaved, getSaved, removeSaved, purgeExpiredImages };
