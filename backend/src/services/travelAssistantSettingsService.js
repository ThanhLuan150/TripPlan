import env from "../config/env.js";
import settingsRepository from "../repositories/travelAssistantSettingsRepository.js";
import activityLogService from "./activityLogService.js";
import { TRAVEL_ASSISTANT_BOUNDS, TRAVEL_ASSISTANT_DEFAULTS } from "../models/TravelAssistantSettings.js";
import HttpError from "../utils/HttpError.js";

// What an admin may set for the Live Travel Copilot (AI-008): a switch, the quota of each person, how long the
// provider is given to answer, and which of the configured models is tried first. The provider itself (Gemini),
// its key and the list of models are the server's .env (API_KEY_CHAT, MODEL_NAME, MODEL_FALLBACKS): the panel can
// choose among them but never adds a model, and it never shows the key.

const FIELDS = ["enabled", "hourlyLimit", "dailyLimit", "timeoutSeconds", "preferredModel"];

const bad = (message, code) => new HttpError(400, message, { code });

// the models the server was set up with, main one first
export const configuredModels = () => [...new Set([env.geminiModel, ...env.geminiFallbacks].filter(Boolean))];

const present = (stored) => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, stored?.[field] ?? TRAVEL_ASSISTANT_DEFAULTS[field]])),
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? "",
});

// the settings as they apply now (the defaults until an admin saves something). Read on every request, so a change
// is effective at once.
const get = async () => present(await settingsRepository.get());

const checkInteger = (field, value) => {
    const [min, max] = TRAVEL_ASSISTANT_BOUNDS[field];
    if (!Number.isInteger(value) || value < min || value > max) {
        throw bad(`${field} must be a whole number from ${min} to ${max}`, "INVALID_SETTINGS");
    }
    return value;
};

// Only the fields sent are changed. Returns the clean changes.
const validate = (body, current) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw bad("Send a JSON object", "INVALID_BODY");
    }
    const changes = {};
    if (body.enabled !== undefined) {
        if (typeof body.enabled !== "boolean") {
            throw bad("enabled must be true or false", "INVALID_SETTINGS");
        }
        changes.enabled = body.enabled;
    }
    for (const field of ["hourlyLimit", "dailyLimit", "timeoutSeconds"]) {
        if (body[field] !== undefined) {
            changes[field] = checkInteger(field, body[field]);
        }
    }
    if (body.preferredModel !== undefined) {
        const model = typeof body.preferredModel === "string" ? body.preferredModel.trim() : null;
        if (model === null || (model !== "" && !configuredModels().includes(model))) {
            throw bad("preferredModel must be empty or one of the configured models", "INVALID_MODEL");
        }
        changes.preferredModel = model;
    }
    if (Object.keys(changes).length === 0) {
        throw bad("Send at least one setting to change", "NO_SETTINGS");
    }
    const next = { ...current, ...changes };
    if (next.dailyLimit < next.hourlyLimit) {
        throw bad("dailyLimit cannot be lower than hourlyLimit", "INVALID_LIMITS");
    }
    return changes;
};

// Saves the changes (only the ones that differ) and records them in the activity log.
const update = async (actor, body) => {
    const current = await get();
    const changes = validate(body, current);
    const changed = Object.entries(changes).filter(([field, value]) => current[field] !== value);
    if (changed.length === 0) {
        return { message: "Settings unchanged", settings: current };
    }
    const saved = await settingsRepository.save({ ...Object.fromEntries(changed), updatedBy: actor?.username ?? actor?.fullname ?? "" });
    await activityLogService.record({
        actor,
        action: "updateTravelAssistant",
        target: changed.map(([field, value]) => `${field}=${value === "" ? "default" : value}`).join(", "),
        level: changes.enabled === false ? "warning" : "info",
    });
    return { message: "Settings saved", settings: present(saved) };
};

export default { get, update, validate, configuredModels };
