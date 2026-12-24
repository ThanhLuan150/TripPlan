// AI-010: compares a recognised dish with what a person avoids. Computed on every read (not by the AI), so a change of
// preferences applies to old analyses too. It can only find reasons AGAINST a dish: there is no "safe" answer.

const AVOID = {
    vegetarian: ["meat", "pork", "poultry", "fish", "shellfish", "gelatin"],
    vegan: ["meat", "pork", "poultry", "fish", "shellfish", "gelatin", "egg", "dairy", "honey"],
    halal: ["pork", "alcohol", "gelatin"],
    gluten_free: ["gluten"],
    dairy_free: ["dairy"],
};
// meat of an allowed animal: the menu photo cannot tell how it was slaughtered
const HALAL_UNCERTAIN = ["meat", "poultry"];
const LOW_CONFIDENCE = 0.5;

// a second net under the AI's flags, from the English name of the ingredient
const KEYWORDS = [
    ["pork", /\b(pork|bacon|ham|lard)\b/],
    ["meat", /\b(beef|lamb|veal|mutton|goat|venison|meat)\b/],
    ["poultry", /\b(chicken|duck|turkey|quail)\b/],
    ["shellfish", /\b(shrimps?|prawns?|crabs?|lobsters?|clams?|oysters?|mussels?|squid|octopus|shellfish|scallops?)\b/],
    ["fish", /\b(fish|anchov(y|ies)|tuna|salmon|cod)\b/],
    ["egg", /\beggs?\b/],
    ["dairy", /(?<!\b(coconut|soy|soya|almond|oat|rice|peanut|cocoa) )\b(milk|cheese|cream|butter|yogh?urt|whey|ghee)\b/],
    ["gluten", /\b(wheat|barley|rye|seitan)\b/],
    ["alcohol", /\b(wine|beer|rum|sake|mirin|liquor|brandy)\b/],
    ["honey", /\bhoney\b/],
    ["gelatin", /\bgelatine?\b/],
];

export const normalize = (value) => String(value ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// whole word ("egg" is not in "eggplant"), with a plural; scripts written without spaces match anywhere
export const mentions = (text, term) => {
    const needle = normalize(term);
    if (!needle) return false;
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(needle)) return normalize(text).includes(needle);
    return new RegExp(`(?<![\\p{L}\\p{M}])${escape(needle)}(e?s)?(?![\\p{L}\\p{M}])`, "u").test(normalize(text));
};

export const flagsOf = (ingredient) => {
    const english = normalize(ingredient.english);
    return new Set([...(ingredient.flags ?? []), ...KEYWORDS.filter(([, pattern]) => pattern.test(english)).map(([flag]) => flag)]);
};

const reasonsFor = (dish, preferences) => {
    const reasons = [];
    const seen = new Set();
    const add = (reason) => {
        const key = `${reason.preference}|${normalize(reason.ingredient)}`;
        if (!seen.has(key)) {
            seen.add(key);
            reasons.push(reason);
        }
    };
    // printed ingredients first, so a confirmed reason wins over a guessed one
    const ingredients = [...(dish.ingredients ?? [])].sort((a, b) => (a.source === b.source ? 0 : a.source === "menu" ? -1 : 1));
    for (const ingredient of ingredients) {
        const flags = flagsOf(ingredient);
        const base = { ingredient: ingredient.name, source: ingredient.source, certainty: ingredient.certainty ?? null };
        for (const preference of preferences.preferenceType ?? []) {
            if (AVOID[preference]?.some((flag) => flags.has(flag))) add({ preference, ...base });
            else if (preference === "halal" && HALAL_UNCERTAIN.some((flag) => flags.has(flag))) add({ preference, ...base, needsCertification: true });
        }
        for (const excluded of preferences.excludedIngredients ?? []) {
            if (mentions(ingredient.name, excluded) || mentions(ingredient.english, excluded)) add({ preference: "excluded", term: excluded, ...base });
        }
    }
    // an excluded word printed in the name or description is confirmed by the menu itself
    for (const excluded of preferences.excludedIngredients ?? []) {
        if (mentions(`${dish.name}. ${dish.description}`, excluded) && !reasons.some((r) => r.term === excluded && r.source === "menu")) {
            reasons.unshift({ preference: "excluded", term: excluded, ingredient: excluded, source: "menu", certainty: null });
        }
    }
    return reasons;
};

export const hasPreferences = (preferences) => Boolean(preferences?.preferenceType?.length || preferences?.excludedIngredients?.length);

// { status, reasons }: "conflict" (the menu itself says so), "possible_conflict" (a guess or unknown certification),
// "unknown" (too little is known), "no_conflict_found" (NOT a guarantee), "not_checked" (no preference set)
export const evaluate = (dish, preferences) => {
    if (!hasPreferences(preferences)) return { status: "not_checked", reasons: [] };
    const reasons = reasonsFor(dish, preferences);
    if (reasons.some((r) => r.source === "menu" && !r.needsCertification)) return { status: "conflict", reasons };
    if (reasons.length > 0) return { status: "possible_conflict", reasons };
    const unclear = !dish.ingredients?.length || (dish.confidence ?? 0) < LOW_CONFIDENCE;
    return { status: unclear ? "unknown" : "no_conflict_found", reasons };
};

// Other dishes of the same menu with no conflict found, the same category first.
export const alternatives = (dish, dishes, preferences, limit = 3) =>
    dishes
        .filter((other) => String(other._id) !== String(dish._id) && evaluate(other, preferences).status === "no_conflict_found")
        .sort((a, b) => Number(b.category === dish.category) - Number(a.category === dish.category) || a.position - b.position)
        .slice(0, limit);
