import mongoose from "mongoose";
import repository from "../repositories/languageCoachRepository.js";
import admin, { LANGUAGES } from "./languageCoachAdminService.js";
import aiService, { INVALID } from "./languageCoachAiService.js";
import { MAX_MESSAGE, SESSION_STATUSES } from "./languageCoachConstants.js";
import { cleanText, mergeVocabulary } from "./languageCoachRules.js";
import HttpError from "../utils/HttpError.js";
import { currentLanguage, languageName } from "../utils/requestLanguage.js";

// AI-013 AI Language Roleplay Coach. Sessions belong to ONE person: another id answers 404.

const DAY_MS = 24 * 60 * 60 * 1000;
export const PAGE_SIZE = 20;
const CALENDAR_DAYS = 30;
const PROGRESS_SESSIONS = 500;
const MAX_WORDS = 300;
// a lock outlives the slowest AI call (all models timing out), then frees itself
const LOCK_FACTOR = 4;

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const conflict = (message, code) => new HttpError(409, message, { code });

const nativeName = (code) => {
    try {
        return new Intl.DisplayNames([code], { type: "language" }).of(code) ?? languageName(code);
    } catch {
        return languageName(code);
    }
};

// scenarios in the reader's language; the prompt template stays on the server
const localName = (row) => (currentLanguage() === "vi" && row.nameVi) || row.name;
const presentScenario = (row, settings) => ({
    id: String(row._id),
    name: localName(row),
    description: (currentLanguage() === "vi" && row.descriptionVi) || row.description,
    category: row.category,
    difficulty: row.difficulty,
    supportedLanguages: row.supportedLanguages?.length
        ? row.supportedLanguages.filter((code) => settings.targetLanguages.includes(code))
        : settings.targetLanguages,
});
const enabledLevels = (settings) => settings.levels.filter((level) => level.enabled).map((level) => level.key);

const listScenarios = async () => {
    await admin.ensureScenarios();
    const [rows, settings] = await Promise.all([repository.listScenarios({ activeOnly: true }), admin.getSettings()]);
    return {
        enabled: settings.enabled,
        // a scenario whose languages are all switched off cannot be practised
        scenarios: rows.map((row) => presentScenario(row, settings)).filter((row) => row.supportedLanguages.length),
        targetLanguages: settings.targetLanguages.map((code) => ({ code, name: nativeName(code) })),
        sourceLanguages: LANGUAGES.map((code) => ({ code, name: nativeName(code) })),
        levels: enabledLevels(settings),
        limits: { maxMessage: MAX_MESSAGE, maxTurns: settings.maxTurns },
    };
};

const activeScenario = async (id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findScenario(id) : null;
    if (!row?.isActive) throw notFound("scenario");
    return row;
};

const getScenario = async (id) => {
    const [row, settings] = await Promise.all([activeScenario(id), admin.getSettings()]);
    return { scenario: presentScenario(row, settings) };
};

// ---- the AI ---------------------------------------------------------------------------------------

const prepare = async () => {
    const settings = await admin.getSettings();
    if (!settings.enabled) throw new HttpError(503, "The language coach is switched off right now", { code: "LANGUAGE_COACH_DISABLED" });
    return { ...settings, ai: { timeoutMs: settings.timeoutSeconds * 1000, preferredModel: settings.preferredModel || null } };
};

// one AI call: counted against the quota, its outcome recorded without any content
const track = async (user, kind, settings, call) => {
    await admin.admit(user._id, kind, settings);
    const startedAt = Date.now();
    try {
        const result = await call();
        await admin.record({ userId: user._id, kind, status: "ok", latencyMs: Date.now() - startedAt });
        return result;
    } catch (err) {
        const code = err.body?.code ?? "AI_ERROR";
        await admin.record({ userId: user._id, kind, status: code === INVALID ? "blocked" : "failed", code, latencyMs: Date.now() - startedAt });
        throw err;
    }
};

const requestFor = (scenario, settings, { sourceLanguage, targetLanguage, proficiencyLevel }) => ({
    scenario,
    sourceLanguage,
    targetLanguage,
    level: proficiencyLevel,
    instruction: settings.levels.find((level) => level.key === proficiencyLevel).instruction,
});

// ---- sessions -------------------------------------------------------------------------------------

const sessionHead = (row) => ({
    id: String(row._id),
    scenarioId: String(row.scenarioId),
    scenarioName: row.scenarioName,
    category: row.category,
    sourceLanguage: row.sourceLanguage,
    targetLanguage: row.targetLanguage,
    proficiencyLevel: row.proficiencyLevel,
    status: row.status,
    turnCount: row.turnCount,
    startedAt: row.startedAt,
    completedAt: row.completedAt ?? null,
});
const presentMessage = (row) => ({
    id: String(row._id),
    role: row.role,
    content: row.content,
    translation: row.translation ?? "",
    hint: row.hint ?? "",
    feedback: row.feedback ?? null,
    createdAt: row.createdAt,
});
const presentSession = (row, messages, settings) => ({
    ...sessionHead(row),
    maxTurns: settings.maxTurns,
    vocabulary: (row.vocabulary ?? []).map(({ term, meaning, example }) => ({ term, meaning, example })),
    messages: messages.map(presentMessage),
});

const ownSession = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findSessionOwned(id, user._id) : null;
    if (!row) throw notFound("session");
    return row;
};

const createSession = async (user, body = {}) => {
    const settings = await prepare();
    const scenario = await activeScenario(body.scenarioId);
    const allowed = presentScenario(scenario, settings).supportedLanguages;
    if (!allowed.includes(body.targetLanguage)) throw bad("This language is not offered for the scenario", "INVALID_TARGET_LANGUAGE");
    const sourceLanguage = body.sourceLanguage || currentLanguage();
    if (!LANGUAGES.includes(sourceLanguage)) throw bad("Unsupported language", "INVALID_SOURCE_LANGUAGE");
    if (sourceLanguage === body.targetLanguage) throw bad("Practise a language other than your own", "SAME_LANGUAGE");
    const proficiencyLevel = body.proficiencyLevel || scenario.difficulty;
    if (!enabledLevels(settings).includes(proficiencyLevel)) throw bad("This level is not offered", "INVALID_LEVEL");

    const request = { sourceLanguage, targetLanguage: body.targetLanguage, proficiencyLevel };
    // the session is only kept when the AI opened the conversation
    const opening = await track(user, "start", settings, () => aiService.openConversation(requestFor(scenario, settings, request), settings));
    const now = new Date();
    const session = await repository.createSession({
        userId: user._id,
        scenarioId: scenario._id,
        scenarioName: localName(scenario),
        category: scenario.category,
        ...request,
        startedAt: now,
    });
    const messages = await repository.addMessages([
        { sessionId: session._id, userId: user._id, role: "assistant", content: opening.reply, translation: opening.translation, hint: opening.hint, createdAt: now },
    ]);
    return { session: presentSession(session, messages, settings) };
};

const getSession = async (user, id) => {
    const session = await ownSession(user, id);
    const [messages, settings] = await Promise.all([repository.listMessages(session._id), admin.getSettings()]);
    return { session: presentSession(session, messages, settings) };
};

const listSessions = async (user, query = {}) => {
    const status = query.status || undefined;
    if (status && !SESSION_STATUSES.includes(status)) throw bad(`status must be one of ${SESSION_STATUSES.join(", ")}`, "INVALID_STATUS");
    const page = Math.max(1, Math.min(1000, Number.parseInt(query.page, 10) || 1));
    const [rows, total] = await Promise.all([
        repository.listSessions(user._id, { status, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }),
        repository.countSessions(user._id, status),
    ]);
    return { sessions: rows.map(sessionHead), page, total, hasMore: page * PAGE_SIZE < total };
};

const sendMessage = async (user, id, body = {}) => {
    const settings = await prepare();
    const content = cleanText(body.content, MAX_MESSAGE + 1);
    if (!content || content.length > MAX_MESSAGE) throw bad(`content must have 1 to ${MAX_MESSAGE} characters`, "INVALID_MESSAGE");
    const found = await ownSession(user, id);
    if (found.status !== "active") throw conflict("This session has ended", "SESSION_COMPLETED");
    if (found.turnCount >= settings.maxTurns) throw conflict("This session reached its last turn", "SESSION_FULL");
    const scenario = await repository.findScenario(found.scenarioId);
    if (!scenario?.isActive) throw conflict("This scenario is no longer available", "SCENARIO_UNAVAILABLE");
    if (!settings.levels.some((level) => level.key === found.proficiencyLevel)) throw conflict("This level is no longer available", "SCENARIO_UNAVAILABLE");

    const now = new Date();
    const session = await repository.lockSession(found._id, user._id, now, new Date(now.getTime() + settings.ai.timeoutMs * LOCK_FACTOR));
    if (!session) throw conflict("Your previous answer is still being checked", "SESSION_BUSY");
    try {
        return await takeTurn(user, session, scenario, settings, content, now);
    } catch (err) {
        // the person can send the same answer again
        await repository.unlockSession(session._id);
        throw err;
    }
};

// one answer and the AI's reply, on a locked session; saving the turn frees the lock
const takeTurn = async (user, session, scenario, settings, content, now) => {
    // counted again on the locked row: another answer may just have been saved
    if (session.turnCount >= settings.maxTurns) throw conflict("This session reached its last turn", "SESSION_FULL");
    const history = await repository.listMessages(session._id);
    const turn = await track(user, "reply", settings, () => aiService.continueConversation(requestFor(scenario, settings, session), history, content, settings));
    const messages = await repository.addMessages([
        { sessionId: session._id, userId: user._id, role: "user", content, feedback: turn.feedback, createdAt: now },
        { sessionId: session._id, userId: user._id, role: "assistant", content: turn.reply, translation: turn.translation, hint: turn.hint, createdAt: new Date(now.getTime() + 1) },
    ]);
    const saved = await repository.saveTurn(session._id, user._id, {
        turnCount: session.turnCount + 1,
        vocabulary: mergeVocabulary(session.vocabulary, turn.feedback.vocabulary),
    });
    return {
        messages: messages.map(presentMessage),
        session: { ...sessionHead(saved), maxTurns: settings.maxTurns, vocabulary: saved.vocabulary },
    };
};

const completeSession = async (user, id) => {
    const found = await ownSession(user, id);
    if (found.status === "completed") return getSession(user, id);
    if (!found.turnCount) throw conflict("Answer at least once before finishing", "NOTHING_TO_COMPLETE");
    await repository.completeSession(found._id, user._id, new Date());
    return getSession(user, id);
};

const removeSession = async (user, id) => {
    const session = await ownSession(user, id);
    await repository.removeSessionOwned(session._id, user._id);
    await repository.removeMessages(session._id);
    return { message: "Session deleted" };
};

// ---- progress -------------------------------------------------------------------------------------

const dayKey = (time) => new Date(time).toISOString().slice(0, 10);

const progress = async (user, now = new Date()) => {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const since = new Date(today - (CALENDAR_DAYS - 1) * DAY_MS);
    const [completed, total, words, times] = await Promise.all([
        repository.listCompleted(user._id, PROGRESS_SESSIONS),
        repository.countSessions(user._id, "completed"),
        repository.listWithVocabulary(user._id, PROGRESS_SESSIONS),
        repository.listPracticeTimes(user._id, since),
    ]);

    const scenarios = new Map();
    for (const row of completed) {
        const key = String(row.scenarioId);
        const entry = scenarios.get(key) ?? { scenarioId: key, name: row.scenarioName, category: row.category, count: 0, lastAt: row.completedAt };
        entry.count += 1;
        scenarios.set(key, entry);
    }

    const perDay = new Map();
    for (const time of times) perDay.set(dayKey(time), (perDay.get(dayKey(time)) ?? 0) + 1);
    const calendar = Array.from({ length: CALENDAR_DAYS }, (_, i) => {
        const date = dayKey(since.getTime() + i * DAY_MS);
        return { date, answers: perDay.get(date) ?? 0 };
    });
    // days in a row up to today; a day not practised yet does not break yesterday's run
    let streak = 0;
    for (let i = calendar.length - 1; i >= 0; i -= 1) {
        if (calendar[i].answers) streak += 1;
        else if (i < calendar.length - 1) break;
    }

    const seen = new Set();
    const vocabulary = [];
    for (const row of words) {
        for (const { term, meaning, example } of row.vocabulary) {
            const key = `${row.targetLanguage}:${term.toLowerCase()}`;
            if (seen.has(key) || vocabulary.length >= MAX_WORDS) continue;
            seen.add(key);
            vocabulary.push({ term, meaning, example, language: row.targetLanguage });
        }
    }

    return {
        completedSessions: total,
        practiceDays: calendar.filter((day) => day.answers).length,
        streak,
        scenarios: [...scenarios.values()],
        calendar,
        vocabulary,
    };
};

export default { listScenarios, getScenario, createSession, getSession, listSessions, sendMessage, completeSession, removeSession, progress };
