import { CLEAR_MARGIN, DETAIL_SECTIONS, HIGH_CONFIDENCE, MEDIUM_CONFIDENCE, MIN_CONFIDENCE, NEARBY_SOURCE_ID } from "./landmarkConstants.js";
import { stripAccents } from "../utils/searchPattern.js";

// AI-014: what may be claimed about a photo and a landmark. Nothing here trusts the AI's word on its own.

const MAX_TEXT = 600;
const MAX_ITEMS = 6;

const array = (value) => (Array.isArray(value) ? value : []);
export const cleanText = (value, max = MAX_TEXT) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const plain = (value) => stripAccents(String(value ?? "")).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const confidenceLevel = (value) => (value >= HIGH_CONFIDENCE ? "high" : value >= MEDIUM_CONFIDENCE ? "medium" : "low");

// "this is X" is only allowed when the first candidate is very likely AND clearly ahead of the next one
export const isCertain = (candidates) => {
    const [first, second] = candidates;
    return Boolean(first) && first.confidence >= HIGH_CONFIDENCE && (!second || first.confidence - second.confidence >= CLEAR_MARGIN - 1e-9);
};

// What the vision model answered -> candidates, most likely first. None = unknown landmark.
export const readCandidates = (data, max) => {
    const found = new Map();
    for (const raw of array(data?.candidates)) {
        const name = cleanText(raw?.name, 160);
        const confidence = Number(raw?.confidence);
        if (!name || !Number.isFinite(confidence)) continue;
        // a percentage is not a share of 1: 85 means nothing safe, so it is clamped only within [0, 1]
        const value = Math.round(Math.min(1, Math.max(0, confidence > 1 ? confidence / 100 : confidence)) * 100) / 100;
        const key = plain(name);
        if (value < MIN_CONFIDENCE || !key || (found.get(key)?.confidence ?? -1) >= value) continue;
        found.set(key, {
            landmarkName: name,
            englishName: cleanText(raw.englishName, 160),
            location: cleanText(raw.location, 160),
            confidence: value,
            description: cleanText(raw.visualClues, 400),
        });
    }
    return [...found.values()].sort((a, b) => b.confidence - a.confidence).slice(0, max);
};

// whether an article title is about the landmark asked for (and not merely something that mentions it)
export const sameLandmark = (title, names) => {
    const wanted = plain(title.replace(/\([^)]*\)/g, ""));
    if (!wanted) return false;
    return names.map(plain).filter(Boolean).some((name) => {
        if (name === wanted) return true;
        const a = new Set(name.split(" "));
        const b = new Set(wanted.split(" "));
        const common = [...a].filter((word) => b.has(word)).length;
        return common >= 2 && common / Math.max(a.size, b.size) >= 0.6;
    });
};

// Statements of one candidate: each must cite a source it was really given, or it is dropped.
export const readDetails = (raw, ids) =>
    Object.fromEntries(DETAIL_SECTIONS.map((section) => [
        section,
        array(raw?.[section])
            .map((item) => ({ text: cleanText(item?.text), sourceIds: [...new Set(array(item?.sourceIds).map(String).filter((id) => ids.has(id)))] }))
            .filter((item) => item.text && item.sourceIds.length)
            .slice(0, MAX_ITEMS),
    ]));

export const readAnswer = (data, ids) => {
    const answer = cleanText(data?.answer, 1500);
    const sourceIds = [...new Set(array(data?.sourceIds).map(String).filter((id) => ids.has(id)))];
    const grounded = Boolean(answer) && sourceIds.length > 0;
    return { answer: grounded ? answer : "", grounded, sourceIds: grounded ? sourceIds : [] };
};

// What a stored candidate shows now: a curated source the admin revoked or deleted stops backing its statements.
export const presentKnowledge = (row, activeSourceIds) => {
    const references = array(row.sourceReferences).filter((ref) => ref.type !== "curated" || activeSourceIds.has(ref.id));
    const usable = new Set(references.map((ref) => ref.id));
    const details = Object.fromEntries(DETAIL_SECTIONS.map((section) => [
        section,
        array(row.metadata?.details?.[section])
            .map((item) => ({ text: item.text, sourceIds: item.sourceIds.filter((id) => usable.has(id)) }))
            .filter((item) => item.sourceIds.length),
    ]));
    const nearby = array(row.metadata?.nearby);
    return {
        landmarkName: row.landmarkName,
        location: row.location,
        confidence: row.confidence,
        confidenceLevel: confidenceLevel(row.confidence),
        description: row.description,
        details,
        hasDetails: DETAIL_SECTIONS.some((section) => details[section].length),
        nearby,
        sourceReferences: references.map(({ id, type, name, publisher, url }) => ({ id, type, name, publisher, url })),
    };
};

export { NEARBY_SOURCE_ID };
