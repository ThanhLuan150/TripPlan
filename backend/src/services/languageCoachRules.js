import { MAX_VOCABULARY } from "./languageCoachConstants.js";

// AI-013: what is kept of an AI answer. Anything malformed is dropped; no score of any kind is ever read,
// so practice feedback can never look like a proficiency certificate.

const MAX_LINE = 600;
const MAX_ITEMS = 5;

export const cleanText = (value, max = MAX_LINE) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (value, read) => (Array.isArray(value) ? value : []).map(read).filter(Boolean).slice(0, MAX_ITEMS);
const texts = (value) => list(value, (item) => cleanText(item));

const record = (fields, required) => (item) => {
    const row = Object.fromEntries(fields.map((field) => [field, cleanText(item?.[field])]));
    return required.every((field) => row[field]) ? row : null;
};

export const readReply = (parsed) => ({
    reply: cleanText(parsed?.reply),
    translation: cleanText(parsed?.translation),
    hint: cleanText(parsed?.hint),
});

export const readFeedback = (value) => ({
    comment: cleanText(value?.comment),
    grammar: list(value?.grammar, record(["original", "correction", "explanation"], ["correction"])),
    natural: texts(value?.natural),
    alternatives: texts(value?.alternatives),
    vocabulary: list(value?.vocabulary, record(["term", "meaning", "example"], ["term", "meaning"])),
    pronunciation: list(value?.pronunciation, record(["term", "guide"], ["term", "guide"])),
});

// newest words first, each term once
export const mergeVocabulary = (known = [], added = []) => {
    const seen = new Set();
    return [...added, ...known]
        .filter(({ term }) => {
            const key = String(term).toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, MAX_VOCABULARY)
        .map(({ term, meaning, example }) => ({ term, meaning, example }));
};
