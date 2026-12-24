import { createHash } from "node:crypto";
import mongoose from "mongoose";
import repository from "../repositories/accessibilityRepository.js";
import adminRepository from "../repositories/accessibilityAdminRepository.js";
import admin from "./accessibilityAdminService.js";
import dataService from "./accessibilityDataService.js";
import aiService from "./accessibilityAiService.js";
import { collectFacts, confidenceOf, describeDestination, evaluateCategory, overallOf } from "./accessibilityRules.js";
import { destinationKey, readName, readProvince } from "./accessibilityPlace.js";
import { MAX_CUSTOM_LENGTH, MAX_CUSTOM_REQUIREMENTS } from "../models/AccessibilityPreference.js";
import HttpError from "../utils/HttpError.js";
import { currentLanguage } from "../utils/requestLanguage.js";

// AI-011 AI Accessibility Travel Assistant. Preferences and assessments belong to ONE person: another id answers 404.

const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000; // a failed provider is asked again after this long
export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;
const MAX_ALTERNATIVES = 3;

const bad = (message, code) => new HttpError(400, message, { code });
const notFound = (what) => new HttpError(404, `This ${what} does not exist`);
const unique = (values) => [...new Set(values)];

// ---- preferences ------------------------------------------------------------------------------

const presentPreferences = (stored) => ({
    requirements: stored?.requirements ?? [],
    customRequirements: stored?.customRequirements ?? [],
    updatedAt: stored?.updatedAt ?? null,
});

const readRequirements = (body, categories) => {
    const keys = categories.filter((c) => c.enabled).map((c) => c.key);
    const requirements = body?.requirements ?? [];
    const custom = body?.customRequirements ?? [];
    if (!Array.isArray(requirements) || requirements.some((key) => !keys.includes(key))) {
        throw bad(`requirements must be a list of: ${keys.join(", ")}`, "INVALID_PREFERENCES");
    }
    if (!Array.isArray(custom) || custom.some((item) => typeof item !== "string" || item.trim().length > MAX_CUSTOM_LENGTH)) {
        throw bad(`customRequirements must be a list of texts of at most ${MAX_CUSTOM_LENGTH} characters`, "INVALID_PREFERENCES");
    }
    const texts = [...new Map(custom.map((item) => [item.trim().toLowerCase(), item.replace(/\s+/g, " ").trim()]).filter(([key]) => key)).values()];
    if (texts.length > MAX_CUSTOM_REQUIREMENTS) throw bad(`At most ${MAX_CUSTOM_REQUIREMENTS} custom requirements`, "INVALID_PREFERENCES");
    return { requirements: keys.filter((key) => requirements.includes(key)), customRequirements: texts };
};

const getPreferences = async (user) => presentPreferences(await repository.findPreference(user._id));

const savePreferences = async (user, body) =>
    presentPreferences(await repository.savePreference(user._id, readRequirements(body, await admin.getCategories())));

const categories = async () => ({ categories: (await admin.getCategories()).filter((c) => c.enabled) });

// ---- places -----------------------------------------------------------------------------------

const visibleTo = (row, userId) => Boolean(row) && (row.listed || (row.viewers ?? []).some((id) => String(id) === String(userId)));

const summary = (row) => ({
    id: String(row._id),
    name: row.name,
    province: row.province,
    address: row.address ?? "",
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
});

// the facts and their sources as the person sees them
const context = async () => {
    const [allCategories, sources] = await Promise.all([admin.getCategories(), adminRepository.listSources()]);
    return { categories: allCategories, sources };
};

const sourceReferences = (facts, destination, sources) => {
    const bySource = new Map(sources.map((source) => [String(source._id), source]));
    return unique(facts.map((fact) => fact.sourceId)).map((id) => {
        const own = facts.filter((fact) => fact.sourceId === id);
        const date = own.map((fact) => fact.date).sort()[0];
        if (id === "openstreetmap") {
            return { id, kind: "open_data", name: "OpenStreetMap", url: destination.openData?.url ?? "https://www.openstreetmap.org/copyright", date };
        }
        const source = bySource.get(id);
        return { id, kind: "verified", name: source.name, publisher: source.publisher ?? "", url: source.url ?? "", date };
    });
};

const analysisOf = (destination, allCategories, facts, outdated) => ({
    ...describeDestination(allCategories, facts, outdated),
    facts,
    observations: destination.openData?.observations ?? [],
    openDataStatus: destination.openData?.status ?? null,
});

const presentPlace = (row, { categories: allCategories, sources }) => {
    const { facts, outdated } = collectFacts(row, sources);
    return { destination: summary(row), analysis: analysisOf(row, allCategories, facts, outdated), sourceReferences: sourceReferences(facts, row, sources) };
};

// ?q= &province= &features=wheelchair,quiet: with features, only places where each of them is recorded
const listDestinations = async (user, query = {}) => {
    const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
    const province = readProvince(query.province);
    const features = typeof query.features === "string" ? query.features.split(",").filter(Boolean) : [];
    const [rows, ctx] = await Promise.all([repository.searchDestinations({ userId: user._id, q, province }), context()]);
    const destinations = [];
    for (const row of rows) {
        const { facts } = collectFacts(row, ctx.sources);
        const results = ctx.categories.filter((c) => c.enabled).map((c) => evaluateCategory(c.key, facts));
        const known = results.filter((r) => r.status === "met" || r.status === "partial").map((r) => r.key);
        if (features.some((feature) => !known.includes(feature))) continue;
        destinations.push({
            ...summary(row),
            features: known,
            barriers: results.filter((r) => r.status === "not_met").map((r) => r.key),
            verified: facts.some((fact) => fact.kind === "verified"),
            unverified: results.filter((r) => r.basis && r.basis !== "verified").map((r) => r.key),
        });
        if (destinations.length === 50) break;
    }
    return { destinations };
};

const visibleDestination = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findDestination(id) : null;
    if (!visibleTo(row, user._id)) throw notFound("place");
    return row;
};

const getDestination = async (user, id) => presentPlace(await visibleDestination(user, id), await context());

// the place of a request: one already known (destinationId) or a name, which is remembered for this person
const resolveDestination = async (user, body) => {
    if (body?.destinationId !== undefined) return visibleDestination(user, body.destinationId);
    const name = readName(body?.name);
    const province = readProvince(body?.province);
    const row = await repository.ensureDestination(destinationKey(name, province), { name, province, listed: false });
    await repository.addViewer(row._id, user._id);
    return row;
};

const needsLookup = (row, settings, now) => {
    if (!settings.openDataEnabled) return false;
    if (!row.openData) return true;
    const age = now.getTime() - new Date(row.openData.fetchedAt).getTime();
    return age > (["unavailable", "not_located"].includes(row.openData.status) ? RETRY_MS : settings.cacheDays * DAY_MS);
};

const refresh = async (user, row, settings, now) => {
    const found = await dataService.lookup(row, now);
    if (found.openData.status === "unavailable") {
        await admin.record({ userId: user._id, kind: "open_data", status: "failed", code: "OPEN_DATA_UNAVAILABLE" });
        // the last good copy is kept rather than thrown away
        if (row.openData?.facts?.length) return row;
    }
    const changes = { openData: found.openData };
    if (Number.isFinite(found.latitude)) Object.assign(changes, { latitude: found.latitude, longitude: found.longitude });
    if (found.address) changes.address = found.address;
    // a name the public map knows is not a private one
    if (found.matched) changes.listed = true;
    return repository.updateDestination(row._id, changes);
};

// ---- assessments --------------------------------------------------------------------------------

// places in the same province whose recorded facts answer more of the requirements, with no recorded barrier
const alternativesFor = async (user, destination, requirements, met, ctx) => {
    if (!requirements.length || !destination.province || met === requirements.length) return [];
    const rows = await repository.searchDestinations({ userId: user._id, q: "", province: destination.province });
    return rows
        .filter((row) => String(row._id) !== String(destination._id))
        .map((row) => {
            const { facts } = collectFacts(row, ctx.sources);
            const results = requirements.map((key) => evaluateCategory(key, facts));
            return { ...summary(row), met: results.filter((r) => r.status === "met").length, total: requirements.length, overall: overallOf(results) };
        })
        .filter((other) => other.met > met && other.overall !== "barriers")
        .sort((a, b) => b.met - a.met || a.name.localeCompare(b.name))
        .slice(0, MAX_ALTERNATIVES);
};

const presentAssessment = (row, { cached, now = new Date() }) => ({
    id: String(row._id),
    ...row.assessment,
    preferenceSnapshot: row.preferenceSnapshot,
    confidence: row.confidence,
    sourceReferences: row.sourceReferences,
    assessedAt: row.assessedAt,
    expiresAt: row.expiresAt,
    stale: new Date(row.expiresAt) <= now,
    cached,
});

const hashOf = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

const assessOne = async (user, destinationRow, wanted, settings, ctx, now) => {
    let destination = destinationRow;
    let admitted = false;
    const admit = async () => {
        if (!admitted) await admin.admit(user._id, settings, now);
        admitted = true;
    };
    const startedAt = Date.now();
    let lookedUp = false;
    if (needsLookup(destination, settings, now)) {
        await admit();
        destination = await refresh(user, destination, settings, now);
        lookedUp = true;
    }

    const { facts, outdated, validUntil } = collectFacts(destination, ctx.sources, now);
    const observations = destination.openData?.observations ?? [];
    const language = currentLanguage();
    const labelOf = (key) => {
        const category = ctx.categories.find((c) => c.key === key);
        return (language === "vi" ? category?.labelVi : category?.labelEn) || undefined;
    };
    const requirements = wanted.requirements.map((key) => ({ ...evaluateCategory(key, facts), ...(labelOf(key) && { label: labelOf(key) }) }));
    // ids of the facts change with their order, so the hash is over what they say
    const cacheKey = hashOf({
        ...wanted,
        language,
        facts: facts.map(({ id, date, ...fact }) => fact),
        observations,
        outdated,
        categories: ctx.categories.map(({ key, enabled, labelEn, labelVi }) => [key, enabled, labelEn, labelVi]),
    });
    const cached = await repository.findFreshAssessment(user._id, destination._id, cacheKey, now);
    if (cached) {
        if (lookedUp) await admin.record({ userId: user._id, kind: "assess", status: "ok", latencyMs: Date.now() - startedAt });
        return presentAssessment(cached, { cached: true, now });
    }

    // without any information there is nothing to explain: the AI is not asked, so it cannot fill the gap
    let ai = null;
    let aiStatus = "not_needed";
    if (facts.length > 0 || observations.length > 0) {
        await admit();
        try {
            ai = await aiService.explain(
                {
                    name: destination.name,
                    requirements: requirements.map((r) => ({ ...r, label: r.label ?? r.key })),
                    customRequirements: wanted.customRequirements,
                    facts,
                    observations,
                },
                { timeoutMs: settings.timeoutSeconds * 1000, preferredModel: settings.preferredModel || null },
            );
            aiStatus = "used";
            await admin.record({ userId: user._id, kind: "assess", status: "ok", latencyMs: Date.now() - startedAt });
        } catch (err) {
            aiStatus = "failed";
            const code = err.body?.code ?? "AI_ERROR";
            await admin.record({ userId: user._id, kind: "assess", status: code === "AI_INVALID_RESPONSE" ? "blocked" : "failed", code, latencyMs: Date.now() - startedAt });
        }
    } else if (lookedUp) {
        await admin.record({ userId: user._id, kind: "assess", status: "ok", latencyMs: Date.now() - startedAt });
    }

    // whatever the AI judged says so: it must never look like a recorded fact
    const judged = ai?.custom ?? wanted.customRequirements.map((text) => ({ text, status: "unknown", evidence: [], explanation: "" }));
    const custom = judged.map((c) => ({ ...c, basis: c.status === "unknown" ? null : "ai" }));
    const all = [...requirements, ...custom.map((c) => ({ ...c, conflict: false }))];
    const { confidence, confidenceLevel } = confidenceOf(all);
    const met = requirements.filter((r) => r.status === "met").length;

    const assessment = {
        destination: summary(destination),
        overall: overallOf(all),
        confidenceLevel,
        summary: ai?.summary ?? "",
        requirements: requirements.map((r) => ({ ...r, explanation: "", difficulty: "", ...ai?.explained.get(r.key) })),
        custom,
        difficulties: ai?.difficulties ?? [],
        analysis: analysisOf(destination, ctx.categories, facts, outdated),
        alternatives: await alternativesFor(user, destination, wanted.requirements, met, ctx),
        aiStatus,
    };

    const horizons = [now.getTime() + settings.cacheDays * DAY_MS];
    if (validUntil) horizons.push(validUntil.getTime());
    if (destination.openData?.fetchedAt) horizons.push(new Date(destination.openData.fetchedAt).getTime() + settings.cacheDays * DAY_MS);
    if (aiStatus === "failed" || destination.openData?.status === "unavailable") horizons.push(now.getTime() + RETRY_MS);

    const row = await repository.createAssessment({
        userId: user._id,
        destinationId: destination._id,
        cacheKey,
        preferenceSnapshot: { ...wanted, language },
        assessment,
        confidence,
        sourceReferences: sourceReferences(facts, destination, ctx.sources),
        assessedAt: now,
        expiresAt: new Date(Math.max(Math.min(...horizons), now.getTime() + 60 * 1000)),
    });
    return presentAssessment(row, { cached: false, now });
};

// the switch, the settings and what to assess against: what the request names, else the saved preferences
const prepare = async (user, body) => {
    const settings = await admin.getSettings();
    if (!settings.enabled) throw new HttpError(503, "The accessibility assistant is switched off right now", { code: "ACCESSIBILITY_DISABLED" });
    const ctx = await context();
    const given = body?.requirements !== undefined || body?.customRequirements !== undefined;
    const source = given ? body : await getPreferences(user);
    // a saved requirement an admin has since switched off is left out instead of failing the request
    const enabled = new Set(ctx.categories.filter((c) => c.enabled).map((c) => c.key));
    const wanted = readRequirements(given ? source : { ...source, requirements: source.requirements.filter((k) => enabled.has(k)) }, ctx.categories);
    if (!wanted.requirements.length && !wanted.customRequirements.length) throw bad("Choose at least one requirement first", "NO_REQUIREMENTS");
    return { settings, ctx, wanted };
};

const assess = async (user, body = {}) => {
    const { settings, ctx, wanted } = await prepare(user, body);
    const destination = await resolveDestination(user, body);
    return assessOne(user, destination, wanted, settings, ctx, new Date());
};

const getAssessment = async (user, id) => {
    const row = mongoose.isValidObjectId(id) ? await repository.findAssessmentOwned(id, user._id) : null;
    if (!row) throw notFound("assessment");
    return presentAssessment(row, { cached: true });
};

const SCORE = { met: 2, partial: 1, unknown: 0, not_met: -2 };
const scoreOf = (assessment) => [...assessment.requirements, ...assessment.custom].reduce((total, r) => total + SCORE[r.status], 0);

const compare = async (user, body = {}) => {
    const ids = Array.isArray(body.destinationIds) ? unique(body.destinationIds.map(String)) : [];
    if (ids.length < MIN_COMPARE || ids.length > MAX_COMPARE) throw bad(`Choose ${MIN_COMPARE} to ${MAX_COMPARE} different places`, "INVALID_COMPARISON");
    const { settings, ctx, wanted } = await prepare(user, body);
    // every id is checked before anything is asked of a provider
    const rows = [];
    for (const id of ids) rows.push(await visibleDestination(user, id));
    const assessments = [];
    for (const row of rows) assessments.push(await assessOne(user, row, wanted, settings, ctx, new Date()));

    const criteria = [
        ...wanted.requirements.map((key, i) => ({
            key,
            ...(assessments[0].requirements[i].label && { label: assessments[0].requirements[i].label }),
            results: assessments.map((a) => a.requirements[i].status),
            bases: assessments.map((a) => a.requirements[i].basis),
        })),
        ...wanted.customRequirements.map((text, i) => ({ key: `custom:${i}`, label: text, results: assessments.map((a) => a.custom[i].status), bases: assessments.map((a) => a.custom[i].basis) })),
    ];
    const scores = assessments.map(scoreOf);
    const top = Math.max(...scores);
    // no winner when nothing is known or two places are level
    const best = top > 0 && scores.filter((s) => s === top).length === 1 ? assessments[scores.indexOf(top)].destination.id : null;
    return { assessments, criteria, best };
};

export default { categories, getPreferences, savePreferences, listDestinations, getDestination, assess, getAssessment, compare };
