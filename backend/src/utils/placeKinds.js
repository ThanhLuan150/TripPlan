import { keywordPattern, stripAccents } from "./searchPattern.js";

// "Loại địa điểm" of a place. Places have no stored type, so it is worked out from the words of the
// place name / summary. The same table also lets a keyword such as "beach" or "bãi biển" find the
// places of that kind (searching by type). Order matters: the first matching kind wins.
export const PLACE_KINDS = [
    { id: "beach", terms: ["beach", "bai bien", "bien", "bai tam", "coast"] },
    { id: "mountain", terms: ["mountain", "nui", "doi", "deo", "peak", "hill"] },
    { id: "waterfall", terms: ["waterfall", "thac"] },
    { id: "island", terms: ["island", "dao", "hon"] },
    { id: "nationalPark", terms: ["national park", "vuon quoc gia", "nature reserve", "khu bao ton"] },
    { id: "museum", terms: ["museum", "bao tang", "gallery"] },
    { id: "temple", terms: ["temple", "pagoda", "chua", "den", "church", "nha tho", "cathedral", "mosque"] },
    { id: "market", terms: ["market", "cho", "mall", "shopping", "trung tam thuong mai"] },
    { id: "restaurant", terms: ["restaurant", "nha hang", "quan", "an uong", "food", "pho", "bun", "banh", "street food"] },
    { id: "cafe", terms: ["cafe", "coffee", "ca phe", "tea", "tra"] },
    { id: "hotel", terms: ["hotel", "resort", "homestay", "hostel", "villa", "khach san"] },
    { id: "park", terms: ["park", "garden", "cong vien", "vuon", "lake", "ho "] },
    { id: "historic", terms: ["historic", "ancient", "citadel", "palace", "co do", "thanh co", "di tich", "lang"] },
];

export const KIND_IDS = PLACE_KINDS.map((kind) => kind.id);

const plain = (value) => stripAccents(String(value ?? "")).toLowerCase();

// word-boundary test so "dao" does not match "daodao" and "den" does not match "dense"
const hasTerm = (text, term) => new RegExp(`(^|[^a-z0-9])${term.trim()}([^a-z0-9]|$)`).test(text);

// Kind id of a place from its name and summary; "place" when nothing matches.
export const kindOf = (...texts) => {
    const text = plain(texts.join(" "));
    return PLACE_KINDS.find((kind) => kind.terms.some((term) => hasTerm(text, term)))?.id ?? "place";
};

// Kinds a keyword names exactly (the id or one of its terms): "beach" / "bai bien" -> ["beach"].
export const kindsNamedBy = (keyword) => {
    const word = plain(keyword).trim();
    if (!word) {
        return [];
    }
    return PLACE_KINDS.filter((kind) => plain(kind.id) === word || kind.terms.some((term) => term.trim() === word)).map((kind) => kind.id);
};

// Regular expression sources (accent insensitive, escaped) of the words of these kinds.
export const kindPatterns = (kindIds) =>
    PLACE_KINDS.filter((kind) => kindIds.includes(kind.id)).flatMap((kind) => kind.terms.map((term) => `\\b${keywordPattern(term.trim())}\\b`));
