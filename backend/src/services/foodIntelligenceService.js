import mongoose from "mongoose";
import repository from "../repositories/menuAnalysisRepository.js";
import imageRepository from "../repositories/menuImageRepository.js";
import preferenceRepository from "../repositories/foodPreferenceRepository.js";
import savedRepository from "../repositories/savedDishRepository.js";
import tripAccessService from "./tripAccessService.js";
import assistant from "./foodAssistantService.js";
import foodAiService from "./foodAiService.js";
import { alternatives, evaluate, normalize } from "./dietaryCompatibility.js";
import { MAX_EXCLUDED, MAX_EXCLUDED_LENGTH, PREFERENCE_TYPES } from "../models/FoodPreference.js";
import { MAX_SAVED_DISHES } from "../models/SavedDish.js";
import HttpError from "../utils/HttpError.js";
import { detectImageType } from "../utils/imageType.js";
import { currentLanguage } from "../utils/requestLanguage.js";

// AI-010 AI Food & Menu Intelligence. Everything here belongs to ONE person: someone else's id answers 404.

export const MENU_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_QUESTION = 300;
const MAX_QUESTIONS_KEPT = 20;
const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_BATCH = 100;

const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const bad = (message, code) => new HttpError(400, message, { code });

// ---- preferences ------------------------------------------------------------------------------

const presentPreferences = (stored) => ({
    preferenceType: stored?.preferenceType ?? [],
    excludedIngredients: stored?.excludedIngredients ?? [],
    updatedAt: stored?.updatedAt ?? null,
});

const getPreferences = async (user) => presentPreferences(await preferenceRepository.findByUser(user._id));

const readPreferences = (body) => {
    const types = body?.preferenceType ?? [];
    const excluded = body?.excludedIngredients ?? [];
    if (!Array.isArray(types) || types.some((type) => !PREFERENCE_TYPES.includes(type))) {
        throw bad(`preferenceType must be a list of: ${PREFERENCE_TYPES.join(", ")}`, "INVALID_PREFERENCES");
    }
    if (!Array.isArray(excluded) || excluded.some((item) => typeof item !== "string" || item.trim().length > MAX_EXCLUDED_LENGTH)) {
        throw bad(`excludedIngredients must be a list of texts of at most ${MAX_EXCLUDED_LENGTH} characters`, "INVALID_PREFERENCES");
    }
    const unique = [...new Map(excluded.map((item) => [normalize(item), item.trim()]).filter(([key]) => key)).values()];
    if (unique.length > MAX_EXCLUDED) throw bad(`At most ${MAX_EXCLUDED} excluded ingredients`, "INVALID_PREFERENCES");
    return { preferenceType: PREFERENCE_TYPES.filter((type) => types.includes(type)), excludedIngredients: unique };
};

const savePreferences = async (user, body) => presentPreferences(await preferenceRepository.save(user._id, readPreferences(body)));

// ---- views ------------------------------------------------------------------------------------

const imageExpiry = (analysis, settings) => new Date(new Date(analysis.createdAt).getTime() + settings.retentionDays * DAY_MS);

const presentAnalysis = (analysis, settings, now = new Date()) => {
    const hasImage = Boolean(analysis.imageReference) && imageExpiry(analysis, settings) > now;
    return {
        id: String(analysis._id),
        tripPlanId: analysis.tripPlanId ? String(analysis.tripPlanId) : null,
        status: analysis.status,
        errorCode: analysis.errorCode ?? null,
        language: analysis.language,
        menuLanguage: analysis.menuLanguage,
        dishCount: analysis.dishCount,
        createdAt: analysis.createdAt,
        hasImage,
        imageExpiresAt: hasImage ? imageExpiry(analysis, settings) : null,
    };
};

// What the menu printed and what the AI guessed are always two separate lists.
const presentDish = (dish) => {
    const list = (source) =>
        (dish.ingredients ?? []).filter((i) => i.source === source).map(({ name, certainty }) => ({ name, ...(certainty && { certainty }) }));
    return {
        name: dish.name,
        translatedName: dish.translatedName,
        description: dish.description,
        category: dish.category,
        cookingMethod: dish.cookingMethod,
        listedIngredients: list("menu"),
        inferredIngredients: list("inferred"),
        uncertainties: dish.metadata?.uncertainties ?? [],
        price: dish.estimatedPrice ?? null,
        confidence: dish.confidence,
        requiresConfirmation: true,
    };
};

const dishView = (dish, dishes, preferences, saved) => ({
    id: String(dish._id),
    analysisId: String(dish.analysisId),
    ...presentDish(dish),
    compatibility: evaluate(dish, preferences),
    alternatives: ["conflict", "possible_conflict"].includes(evaluate(dish, preferences).status)
        ? alternatives(dish, dishes, preferences).map((other) => ({ id: String(other._id), name: other.name, translatedName: other.translatedName }))
        : [],
    savedId: saved.get(String(dish._id)) ?? null,
});

const savedMap = async (userId, dishes) =>
    new Map((await savedRepository.findByDishIds(userId, dishes.map((d) => d._id))).map((row) => [String(row.dishId), String(row._id)]));

const detail = async (user, analysis, settings) => {
    const [dishes, preferences] = await Promise.all([repository.listDishes(analysis._id), getPreferences(user)]);
    const saved = await savedMap(user._id, dishes);
    return {
        analysis: presentAnalysis(analysis, settings),
        extractedText: analysis.extractedText ?? "",
        preferences,
        dishes: dishes.map((dish) => dishView(dish, dishes, preferences, saved)),
    };
};

// ---- analyses ---------------------------------------------------------------------------------

const checkImage = (file, settings) => {
    if (!file?.buffer?.length) throw bad("No image in the \"image\" field", "IMAGE_MISSING");
    const detected = detectImageType(file.buffer);
    if (!detected || !MENU_IMAGE_TYPES.includes(detected.type)) throw bad("Only JPEG, PNG or WEBP images", "IMAGE_TYPE");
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
        console.error(`[food] menu photo ${id} not deleted: ${err.message}`);
        return false;
    }
};

const analyze = async (user, file, body = {}) => {
    const settings = await assistant.admit(user._id, "analyze");
    const image = checkImage(file, settings);
    const tripPlanId = await readTripId(user, body.tripPlanId);
    const imageReference = await imageRepository.save(file.buffer, {
        filename: `${user._id}-${Date.now()}.${image.ext}`,
        contentType: image.type,
        metadata: { userId: user._id },
    });
    const analysis = await repository.create({ userId: user._id, tripPlanId, imageReference, language: currentLanguage(), status: "processing" });
    try {
        const menu = await assistant.track(user._id, "analyze", settings, (options) =>
            foodAiService.analyzeMenu({ buffer: file.buffer, mimeType: image.type }, options));
        await repository.createDishes(menu.dishes.map((dish) => ({ ...dish, analysisId: analysis._id, userId: user._id })));
        const done = await repository.update(analysis._id, {
            status: "completed",
            menuLanguage: menu.menuLanguage,
            extractedText: menu.extractedText,
            dishCount: menu.dishes.length,
        });
        return detail(user, done, settings);
    } catch (err) {
        // nothing was read from it: the photo is not kept
        await removeImage(imageReference);
        await repository.update(analysis._id, { status: "failed", errorCode: err.body?.code ?? "AI_ERROR", imageReference: null });
        throw err;
    }
};

const list = async (user, { page } = {}) => {
    const current = Math.max(1, Number.parseInt(page, 10) || 1);
    const [rows, total, settings] = await Promise.all([
        repository.listByUser(user._id, { skip: (current - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
        repository.countByUser(user._id),
        assistant.getSettings(),
    ]);
    return {
        analyses: rows.map((row) => presentAnalysis(row, settings)),
        page: current,
        pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
        total,
        // the upload rules the client shows before anything is sent
        limits: { enabled: settings.enabled, maxImageMb: settings.maxImageMb, retentionDays: settings.retentionDays },
    };
};

const owned = async (user, id) => {
    const analysis = mongoose.isValidObjectId(id) ? await repository.findOwned(id, user._id) : null;
    if (!analysis) throw notFound("menu analysis");
    return analysis;
};

const get = async (user, id) => detail(user, await owned(user, id), await assistant.getSettings());

const remove = async (user, id) => {
    const analysis = await owned(user, id);
    if (analysis.imageReference && !(await removeImage(analysis.imageReference))) {
        throw new HttpError(500, "The photo could not be deleted, try again");
    }
    await repository.remove(analysis._id);
    return { message: "Menu analysis deleted" };
};

// The stored photo, for its owner only: { file, stream }
const image = async (user, id) => {
    const [analysis, settings] = await Promise.all([owned(user, id), assistant.getSettings()]);
    const file = presentAnalysis(analysis, settings).hasImage ? await imageRepository.findById(analysis.imageReference) : null;
    if (!file) throw notFound("photo");
    return { file, stream: imageRepository.openDownloadStream(file._id) };
};

// ---- dishes -----------------------------------------------------------------------------------

const ownedDish = async (user, id) => {
    const dish = mongoose.isValidObjectId(id) ? await repository.findDishOwned(id, user._id) : null;
    if (!dish) throw notFound("dish");
    return dish;
};

const presentQuestions = (dish) =>
    (dish.metadata?.questions ?? []).map(({ question, answer, createdAt }) => ({ question, answer, createdAt }));

const getDish = async (user, id) => {
    const dish = await ownedDish(user, id);
    const [dishes, preferences] = await Promise.all([repository.listDishes(dish.analysisId), getPreferences(user)]);
    const saved = await savedMap(user._id, [dish]);
    return { dish: dishView(dish, dishes, preferences, saved), questions: presentQuestions(dish) };
};

const askDish = async (user, id, body) => {
    const question = typeof body?.question === "string" ? body.question.replace(/\s+/g, " ").trim() : "";
    if (!question || question.length > MAX_QUESTION) throw bad(`Ask a question of 1 to ${MAX_QUESTION} characters`, "INVALID_QUESTION");
    const dish = await ownedDish(user, id);
    const settings = await assistant.admit(user._id, "question");
    const preferences = await getPreferences(user);
    const answer = await assistant.track(user._id, "question", settings, (options) => foodAiService.answerQuestion(dish, question, preferences, options));
    const saved = await repository.addQuestion(dish._id, { question, answer, createdAt: new Date() }, MAX_QUESTIONS_KEPT);
    return { questions: presentQuestions(saved) };
};

// ---- the personal collection ------------------------------------------------------------------

const presentSaved = (row, preferences) => ({
    id: String(row._id),
    dishId: String(row.dishId),
    createdAt: row.createdAt,
    ...presentDish(row.dish),
    compatibility: evaluate(row.dish, preferences),
});

const listSaved = async (user) => {
    const [rows, preferences] = await Promise.all([savedRepository.listByUser(user._id), getPreferences(user)]);
    return { dishes: rows.map((row) => presentSaved(row, preferences)) };
};

const saveDish = async (user, id) => {
    const dish = await ownedDish(user, id);
    const already = await savedRepository.findByDishIds(user._id, [dish._id]);
    if (already.length === 0 && (await savedRepository.countByUser(user._id)) >= MAX_SAVED_DISHES) {
        throw new HttpError(409, `Your collection is full (${MAX_SAVED_DISHES} dishes)`, { code: "COLLECTION_FULL" });
    }
    const { _id, userId, analysisId, metadata, ...copy } = dish;
    const row = await savedRepository.save(user._id, dish._id, { ...copy, metadata: { uncertainties: metadata?.uncertainties ?? [] } });
    return { saved: presentSaved(row, await getPreferences(user)) };
};

const removeSaved = async (user, id) => {
    if (!mongoose.isValidObjectId(id) || !(await savedRepository.removeOwned(id, user._id))) throw notFound("saved dish");
    return { message: "Removed from your collection" };
};

// ---- retention --------------------------------------------------------------------------------

// Deletes the photos older than the retention of the settings; the analysis and its dishes stay.
const purgeExpiredImages = async (now = new Date()) => {
    const { retentionDays } = await assistant.getSettings();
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

export default {
    getPreferences, savePreferences, analyze, list, get, remove, image, getDish, askDish,
    listSaved, saveDish, removeSaved, purgeExpiredImages,
};
