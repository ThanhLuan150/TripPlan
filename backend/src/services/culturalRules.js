import { CULTURE_CATEGORIES, CULTURE_SCENARIOS, ITEM_TYPES } from "./culturalConstants.js";

// AI-012: what a generated statement may say and claim. Applied when the AI answers AND on every read.

export const MAX_TEXT = 600;
const MAX_ITEMS = 6;

// sweeping statements about a people ("all locals...", "người Nhật luôn..."). Best effort, English and Vietnamese only.
const STEREOTYPES = [
    /\b(?:all|every|no)\s+(?:[\p{L}-]+\s+)?(?:people|locals?|natives?|men|women)\b/iu,
    /\b(?:people|locals|natives|they|men|women)\s+(?:are\s+)?(?:all|always|never)\b/iu,
    /(?:[Nn]gười dân|[Nn]gười \p{Lu}\p{Ll}+)[^.!?]{0,25}?\s(?:đều|luôn|không bao giờ)(?!\p{L})/u,
];
// wording that reads as a legal rule
const LEGAL_CLAIM = /\b(?:illegal|unlawful|by law|against the law|fined|a fine|arrest(?:ed)?|jail|prison)\b|trái (?:pháp )?luật|phạm pháp|phạm luật|bị phạt|theo (?:quy định của )?pháp luật/iu;

export const isStereotype = (text) => STEREOTYPES.some((pattern) => pattern.test(text));
export const readsAsLaw = (text) => LEGAL_CLAIM.test(text);
export const hasBlockedTerm = (text, terms = []) => {
    const lower = text.toLowerCase();
    return terms.some((term) => lower.includes(term.toLowerCase()));
};

const array = (value) => (Array.isArray(value) ? value : []);
export const cleanText = (value, max = MAX_TEXT) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

// ---- what the AI sent ----------------------------------------------------------------------------

// keeps only well formed statements; `flags` collects why something was removed
const readText = (value, settings, flags) => {
    const text = cleanText(value);
    if (!text) return "";
    if (isStereotype(text)) {
        flags.add("stereotype_removed");
        return "";
    }
    if (hasBlockedTerm(text, settings.blockedTerms)) {
        flags.add("blocked_term_removed");
        return "";
    }
    return text;
};

const readItems = (value, { ids, official, settings, flags }) =>
    array(value)
        .slice(0, MAX_ITEMS)
        .map((item) => {
            const text = readText(item?.text, settings, flags);
            if (!text) return null;
            const sourceIds = [...new Set(array(item.sourceIds).map(String).filter((id) => ids.has(id)))];
            const type = ITEM_TYPES.includes(item.type) ? item.type : "recommendation";
            // the law is only what an official source says
            if (type === "law" && !sourceIds.some((id) => official.has(id))) flags.add("law_downgraded");
            if (!settings.showUnsourced && !sourceIds.length) {
                flags.add("unsourced_removed");
                return null;
            }
            return { text, type, sourceIds };
        })
        .filter(Boolean);

const context = (sources, settings) => ({
    ids: new Set(sources.map((source) => String(source._id))),
    official: new Set(sources.filter((source) => source.kind === "official").map((source) => String(source._id))),
    settings,
    flags: new Set(),
});

const section = (value, keys, ctx) => {
    const byKey = new Map(array(value).map((entry) => [entry?.key, entry]));
    return keys.map((key) => ({ key, items: readItems(byKey.get(key)?.items, ctx) })).filter((entry) => entry.items.length);
};

export const readGuide = (data, sources, settings) => {
    const ctx = context(sources, settings);
    const content = {
        overview: readText(data?.overview, settings, ctx.flags),
        categories: section(data?.categories, CULTURE_CATEGORIES, ctx),
        scenarios: section(data?.scenarios, CULTURE_SCENARIOS, ctx),
        mistakes: readItems(data?.mistakes, ctx),
        personal: readItems(data?.personal, ctx),
    };
    return { content, flags: [...ctx.flags] };
};

export const readAnswer = (data, sources, settings) => {
    const ctx = context(sources, settings);
    const content = { answer: readText(data?.answer, settings, ctx.flags), items: readItems(data?.items, ctx) };
    return { content, flags: [...ctx.flags] };
};

export const isEmptyGuide = (content) => !content.categories.length && !content.scenarios.length;

// ---- what the person sees ------------------------------------------------------------------------

export const presentSource = (source) => ({
    id: String(source._id),
    name: source.name,
    publisher: source.publisher ?? "",
    url: source.url ?? "",
    kind: source.kind,
});

// Works out, against the sources approved NOW, what each statement rests on. Returns { items(list), text(value), references() }.
export const presenter = (sources, settings) => {
    const active = new Map(sources.filter((source) => source.status === "active").map((source) => [String(source._id), source]));
    const cited = new Set();
    const hidden = (text) => hasBlockedTerm(text, settings.blockedTerms);
    const item = ({ text, type, sourceIds = [] }) => {
        const found = sourceIds.filter((id) => active.has(id));
        const basis = found.some((id) => active.get(id).kind === "official") ? "official" : found.length ? "reputable" : "ai";
        if (hidden(text) || (!settings.showUnsourced && basis === "ai")) return null;
        const downgraded = type === "law" && basis !== "official";
        found.forEach((id) => cited.add(id));
        return {
            text,
            type: downgraded ? "recommendation" : type,
            basis,
            sourceIds: found,
            verifyLocally: downgraded || (basis !== "official" && readsAsLaw(text)),
        };
    };
    const items = (list = []) => list.map(item).filter(Boolean);
    return {
        items,
        text: (value = "") => (hidden(value) ? "" : value),
        references: () => [...cited].map((id) => presentSource(active.get(id))),
    };
};

export const presentGuideContent = (content, sources, settings) => {
    const view = presenter(sources, settings);
    const sections = (list = []) => list.map(({ key, items }) => ({ key, items: view.items(items) })).filter((entry) => entry.items.length);
    const shown = {
        overview: view.text(content.overview),
        categories: sections(content.categories),
        scenarios: sections(content.scenarios),
        mistakes: view.items(content.mistakes),
        personal: view.items(content.personal),
    };
    return { content: shown, sourceReferences: view.references() };
};

export const presentAnswerContent = (content, sources, settings) => {
    const view = presenter(sources, settings);
    const answer = view.text(content.answer);
    const items = view.items(content.items);
    // the free text of the answer cites nothing: legal wording in it needs an official statement beside it
    const verifyLocally = readsAsLaw(answer) && !items.some((entry) => entry.type === "law");
    return { content: { answer, items, verifyLocally }, sourceReferences: view.references() };
};
