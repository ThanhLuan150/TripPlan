import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import HttpError from "../utils/HttpError.js";
import { startChat, getResponseText } from "../utils/gemini.js";
import parseJsonObject from "../utils/parseJsonObject.js";
import { AI_LANGUAGES, isAiLanguage, languageEnglishName } from "../utils/worldLanguages.js";
import translationRepository from "../repositories/translationRepository.js";

// English texts of the apps (copies of web/src/locales/en.json and mobile/src/i18n/en.json, a test keeps
// them equal). A language the apps do not ship is translated from them by the AI, once, then stored.
const SOURCES = {
    web: JSON.parse(readFileSync(new URL("../locales/web.en.json", import.meta.url), "utf8")),
    mobile: JSON.parse(readFileSync(new URL("../locales/mobile.en.json", import.meta.url), "utf8")),
};
export const PLATFORMS = Object.keys(SOURCES);

const CHUNK_SIZE = 60;
const RETRIES = 2;
const RETRY_AFTER_FAILURE_MS = 60_000;

const hashOf = (platform) => createHash("sha1").update(JSON.stringify(SOURCES[platform])).digest("hex");

// Strings of a texts file in reading order, and the file rebuilt from translated strings in that order.
export const collectStrings = (node, out = []) => {
    if (typeof node === "string") {
        out.push(node);
    } else if (Array.isArray(node)) {
        node.forEach((item) => collectStrings(item, out));
    } else if (node && typeof node === "object") {
        Object.values(node).forEach((item) => collectStrings(item, out));
    }
    return out;
};

export const rebuild = (node, next) => {
    if (typeof node === "string") {
        return next();
    }
    if (Array.isArray(node)) {
        return node.map((item) => rebuild(item, next));
    }
    if (node && typeof node === "object") {
        return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, rebuild(value, next)]));
    }
    return node;
};

const placeholders = (text) =>
    [...new Set([...String(text).matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]))].sort().join();

// A translation is kept only if it is text and keeps the {{placeholders}} of the English one;
// otherwise the English text is used, so the app never shows a broken sentence.
export const acceptTranslation = (source, translated) =>
    typeof translated === "string" && translated.trim() && placeholders(translated) === placeholders(source) ? translated : source;

const buildPrompt = (code, chunk) => `
        Translate the VALUES of this JSON object from English into ${languageEnglishName(code)} (language code "${code}") for the user interface of a travel planning app.
        Rules: keep every key exactly as it is; keep every {{placeholder}} exactly as written (do not translate the name inside the braces); keep brand and technical names (Aloca, YouTube, PDF, VND, GPS, Wi-Fi, AI); keep punctuation marks such as … and ·; keep the same meaning and a natural, short UI tone.
        Return ONLY one JSON object with the same keys, no other text.
        ${JSON.stringify(Object.fromEntries(chunk.map((text, i) => [String(i), text])))}`;

const translateChunk = async (code, chunk) => {
    for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
        try {
            const chat = startChat({ maxOutputTokens: 8192, temperature: 0.2, timeoutMs: 120_000 });
            const text = getResponseText(await chat.sendMessage(buildPrompt(code, chunk)));
            const parsed = text ? parseJsonObject(text) : undefined;
            if (parsed && chunk.every((_, i) => i in parsed)) {
                return chunk.map((source, i) => acceptTranslation(source, parsed[i]));
            }
        } catch (error) {
            if (attempt === RETRIES) {
                throw error;
            }
        }
    }
    throw new HttpError(502, "The AI returned a translation that could not be read");
};

export const translateTexts = async (code, platform) => {
    const strings = collectStrings(SOURCES[platform]);
    const translated = [];
    for (let i = 0; i < strings.length; i += CHUNK_SIZE) {
        translated.push(...(await translateChunk(code, strings.slice(i, i + CHUNK_SIZE))));
    }
    const iterator = translated[Symbol.iterator]();
    return rebuild(SOURCES[platform], () => iterator.next().value);
};

// One translation at a time (the AI quota is shared), and one job per language + platform.
const jobs = new Map();
const failures = new Map();
let queue = Promise.resolve();

const startJob = (code, platform) => {
    const key = `${code}:${platform}`;
    const job = queue
        .then(async () => {
            const data = await translateTexts(code, platform);
            await translationRepository.save(code, platform, hashOf(platform), data);
        })
        .catch((error) => {
            failures.set(key, Date.now());
            console.error(`[i18n] could not translate ${key}: ${error.message}`);
        })
        .finally(() => jobs.delete(key));
    queue = job;
    jobs.set(key, job);
};

// { status: "ready", data } | { status: "pending" } | { status: "failed" }
const getTranslation = async (code, platform) => {
    if (!PLATFORMS.includes(platform)) {
        throw new HttpError(400, "Unknown platform");
    }
    if (!isAiLanguage(code)) {
        throw new HttpError(404, "Language not supported");
    }
    const stored = await translationRepository.find(code, platform);
    if (stored && stored.sourceHash === hashOf(platform)) {
        return { status: "ready", data: stored.data };
    }
    const key = `${code}:${platform}`;
    if (jobs.has(key)) {
        return { status: "pending" };
    }
    const failedAt = failures.get(key);
    if (failedAt && Date.now() - failedAt < RETRY_AFTER_FAILURE_MS) {
        return { status: "failed" };
    }
    failures.delete(key);
    startJob(code, platform);
    return { status: "pending" };
};

const listTranslations = async () => ({
    message: "Successfully",
    data: (await translationRepository.list()).map((t) => ({
        lang: t.lang,
        platform: t.platform,
        createdAt: t.createdAt,
        stale: t.sourceHash !== hashOf(t.platform),
    })),
});

// Removes a stored translation (a bad one): it is made again the next time the language is opened.
const removeTranslation = async (code, platform) => {
    if (!PLATFORMS.includes(platform) || !isAiLanguage(code)) {
        throw new HttpError(404, "Translation not found");
    }
    const result = await translationRepository.remove(code, platform);
    if (!result.deletedCount) {
        throw new HttpError(404, "Translation not found");
    }
    failures.delete(`${code}:${platform}`);
    return { message: "Translation removed" };
};

// Translates and stores every language the apps do not ship (or the given ones), one after the other,
// so users never wait for the AI when they pick a language. A translation that is already stored and
// matches the current English texts is skipped, so it can be run again after the texts changed (or
// after an interruption) and only does what is missing. A failure is reported and does not stop the rest.
// onProgress({ lang, platform, status: "skipped" | "done" | "failed", error? })
const warmAll = async ({ languages = AI_LANGUAGES, platforms = PLATFORMS, onProgress = () => {} } = {}) => {
    const summary = { done: 0, skipped: 0, failed: 0 };
    for (const lang of languages.filter(isAiLanguage)) {
        for (const platform of platforms.filter((p) => PLATFORMS.includes(p))) {
            const stored = await translationRepository.find(lang, platform);
            if (stored && stored.sourceHash === hashOf(platform)) {
                summary.skipped += 1;
                onProgress({ lang, platform, status: "skipped" });
                continue;
            }
            try {
                await translationRepository.save(lang, platform, hashOf(platform), await translateTexts(lang, platform));
                summary.done += 1;
                onProgress({ lang, platform, status: "done" });
            } catch (error) {
                summary.failed += 1;
                onProgress({ lang, platform, status: "failed", error: error.message });
            }
        }
    }
    return summary;
};

export default { getTranslation, listTranslations, removeTranslation, warmAll };
