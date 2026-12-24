// AI-011: the deterministic part. A requirement is "met", "partial" or "not_met" only when a recorded fact says so;
// without one it is "unknown". The AI never decides or changes these.

export const BUILTIN_CATEGORIES = [
    "wheelchair",
    "step_free",
    "elevator",
    "short_walking",
    "public_transport",
    "family_friendly",
    "quiet",
    "accessible_restroom",
];

const STATUS = { yes: "met", limited: "partial", no: "not_met" };
const RANK = { no: 0, limited: 1, yes: 2 };
const DAY_MS = 24 * 60 * 60 * 1000;

// the built-in categories with the admin's changes, then the ones the admin added
export const mergeCategories = (stored = []) => {
    const byKey = new Map(stored.map((row) => [row.key, row]));
    const builtin = BUILTIN_CATEGORIES.map((key, i) => ({
        key,
        builtin: true,
        labelEn: byKey.get(key)?.labelEn ?? "",
        labelVi: byKey.get(key)?.labelVi ?? "",
        enabled: byKey.get(key)?.enabled ?? true,
        order: byKey.get(key)?.order ?? i + 1,
    }));
    const custom = stored
        .filter((row) => !BUILTIN_CATEGORIES.includes(row.key))
        .map((row) => ({ key: row.key, builtin: false, labelEn: row.labelEn, labelVi: row.labelVi, enabled: row.enabled !== false, order: row.order ?? 100 }));
    return [...builtin, ...custom].sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
};

// Every fact of a place that may be used now, with an id the AI can cite, and the categories whose recorded fact is too old.
export const collectFacts = (destination, sources, now = new Date()) => {
    const bySource = new Map(sources.map((source) => [String(source._id), source]));
    const facts = [];
    const outdated = new Set();
    let validUntil = null;
    for (const fact of destination.facts ?? []) {
        const source = bySource.get(String(fact.sourceId));
        if (!source || source.status !== "active") continue;
        const until = new Date(new Date(fact.verifiedAt).getTime() + source.validForDays * DAY_MS);
        if (until <= now) {
            outdated.add(fact.category);
            continue;
        }
        if (!validUntil || until < validUntil) validUntil = until;
        facts.push({ category: fact.category, status: fact.status, kind: "verified", note: fact.note ?? "", sourceId: String(source._id), date: new Date(fact.verifiedAt).toISOString() });
    }
    for (const fact of destination.openData?.facts ?? []) {
        facts.push({ ...fact, kind: "open_data", sourceId: "openstreetmap", date: new Date(destination.openData.fetchedAt).toISOString() });
    }
    return { facts: facts.map((fact, i) => ({ id: `f${i + 1}`, ...fact })), outdated: [...outdated], validUntil };
};

// Verified facts win over open data; among equals the worst one wins, and disagreement is flagged.
export const evaluateCategory = (key, facts) => {
    const own = facts.filter((fact) => fact.category === key);
    if (own.length === 0) return { key, status: "unknown", basis: null, conflict: false, evidence: [] };
    const verified = own.filter((fact) => fact.kind === "verified");
    const used = verified.length ? verified : own;
    const worst = used.reduce((low, fact) => (RANK[fact.status] < RANK[low.status] ? fact : low));
    return {
        key,
        status: STATUS[worst.status],
        basis: verified.length ? "verified" : used.every((fact) => fact.distanceM !== undefined) ? "nearby" : "open_data",
        conflict: new Set(own.map((fact) => fact.status)).size > 1,
        evidence: own.map((fact) => fact.id),
    };
};

export const overallOf = (results) => {
    if (results.some((r) => r.status === "not_met")) return "barriers";
    if (results.length && results.every((r) => r.status === "met")) return "compatible";
    if (results.some((r) => r.status !== "unknown")) return "partial";
    return "unknown";
};

// How much of the answer rests on information, and on how good information.
const WEIGHT = { verified: 1, open_data: 0.6, nearby: 0.4, ai: 0.4 };
export const confidenceOf = (results) => {
    if (results.length === 0) return { confidence: 0, confidenceLevel: "low" };
    const total = results.reduce((sum, r) => sum + (WEIGHT[r.basis] ?? 0) * (r.conflict ? 0.5 : 1), 0);
    const confidence = Math.round((total / results.length) * 100) / 100;
    return { confidence, confidenceLevel: confidence >= 0.75 ? "high" : confidence >= 0.4 ? "medium" : "low" };
};

// What is known about a place, whoever asks: features, barriers and what nobody recorded.
export const describeDestination = (categories, facts, outdated = []) => {
    const enabled = categories.filter((category) => category.enabled);
    const results = enabled.map((category) => evaluateCategory(category.key, facts));
    const pick = (...statuses) => results.filter((r) => statuses.includes(r.status));
    return {
        features: pick("met", "partial"),
        barriers: pick("not_met", "partial"),
        missing: pick("unknown").map((r) => ({ key: r.key, outdated: outdated.includes(r.key) })),
        unverified: results.filter((r) => r.basis === "open_data" || r.basis === "nearby").map((r) => r.key),
    };
};
