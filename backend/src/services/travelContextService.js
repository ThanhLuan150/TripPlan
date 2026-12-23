import tripDayRepository from "../repositories/tripDayRepository.js";
import challengeRepository from "../repositories/challengeRepository.js";
import travelPreferenceService from "./travelPreferenceService.js";
import weatherService from "./weatherService.js";
import { PROVIDER as WEATHER_PROVIDER } from "./weatherProvider.js";
import HttpError from "../utils/HttpError.js";
import { addDays, ymdOf } from "../utils/timezone.js";

// AI-008 context retrieval for the Live Travel Copilot: everything the AI is told about the trip, and nothing else.
//
// ACCESS: this module only ever receives a trip the caller was ALREADY allowed to open (the service checks it with
// tripAccessService on every request) and reads only that trip's days and places, plus the CALLER's own travel
// preferences. There is no way to name another trip here: not in a message, not in a reference.
// PRIVATE DATA of the trip (notes, expenses, budget, packing lists, group balances) is never read.
//
// SIZE: the context is cut to LIMITS before it is sent, and the part that is cut is the part farthest from the
// day the user is asking about; the answer says so (`truncated`).

export const LIMITS = Object.freeze({
    maxDays: 30,
    maxActivitiesPerDay: 10,
    maxSummaryChars: 160,
    maxNameChars: 80,
    maxLocationChars: 80,
    // the whole context block (itinerary part), roughly 2000 tokens
    maxContextChars: 7000,
    // conversation history sent with a request
    maxHistoryMessages: 12,
    maxHistoryChars: 6000,
    maxReferences: 5,
    maxCitations: 10,
});

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Text from users (place names, summaries) goes into the prompt as DATA: one line, no angle brackets, so it can
// neither close the data block nor pass for a tag.
const clean = (value, max) => String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

// A block of text another service wrote (preferences, weather), as data: no angle brackets, "" when there is none
const block = (value) => (typeof value === "string" ? value.replace(/[<>]/g, "").trim() : "");

// "2026-02-31" has the shape of a date but is not one
export const isCalendarDate = (value) => {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
        return false;
    }
    return ymdOf(new Date(`${value}T00:00:00Z`)) === value;
};

// ---- the itinerary ----------------------------------------------------------------------------

// [{ ref: "D1", id, number, date, title, activities: [{ ref: "D1.A1", id, name, summary, location }], omitted }]
// plus how many days did not fit. Ids are the real ones; `ref` is the short handle the AI may cite.
export const loadItinerary = async (trip) => {
    const stored = await tripDayRepository.findByTripId(trip._id);
    const shown = stored.slice(0, LIMITS.maxDays);
    const startDate = trip.startDate ? ymdOf(trip.startDate) : null;
    const days = await Promise.all(
        shown.map(async (day, index) => {
            // days are shown as "Day 1, Day 2..." in the order of the trip (the stored `day` is 0-based: 0 = the start date)
            const number = index + 1;
            const challenges = await challengeRepository.findByTripDayId(day._id);
            const activities = challenges.slice(0, LIMITS.maxActivitiesPerDay).map((challenge, i) => ({
                ref: `D${number}.A${i + 1}`,
                id: String(challenge._id),
                name: clean(challenge.nameLocation || challenge.challengeSummary, LIMITS.maxNameChars),
                summary: clean(challenge.challengeSummary, LIMITS.maxSummaryChars),
                location: clean(challenge.location, LIMITS.maxLocationChars),
            }));
            return {
                ref: `D${number}`,
                id: String(day._id),
                number,
                date: day.date ? ymdOf(day.date) : startDate ? addDays(startDate, number - 1) : null,
                title: clean(day.title, LIMITS.maxNameChars),
                activities,
                omitted: Math.max(0, challenges.length - activities.length),
            };
        }),
    );
    return { days, omittedDays: stored.length - shown.length };
};

// ---- what the user pointed at -----------------------------------------------------------------

const publicDay = (day) => ({ type: "day", id: day.id, ref: day.ref, day: day.number, date: day.date, label: day.title || day.ref });
const publicActivity = (day, activity) => ({
    type: "activity",
    id: activity.id,
    ref: activity.ref,
    dayId: day.id,
    day: day.number,
    date: day.date,
    label: activity.name,
    destination: activity.location || null,
});

// Every item the AI may cite or the user may reference, by its short handle: Map("D1.A2" -> public reference)
export const referenceIndex = (itinerary) => {
    const index = new Map();
    for (const day of itinerary.days) {
        index.set(day.ref, publicDay(day));
        for (const activity of day.activities) {
            index.set(activity.ref, publicActivity(day, activity));
        }
    }
    return index;
};

// The selected day and the items the user referenced, checked against THIS trip. Anything that is not part of it
// (a date outside the trip, an id of another trip's place) is refused: 400, nothing is guessed.
export const select = (itinerary, { date = null, references = [] } = {}) => {
    let day = null;
    if (date !== null) {
        day = itinerary.days.find((candidate) => candidate.date === date) ?? null;
        if (!day) {
            throw new HttpError(400, "That date is not a day of this trip", { code: "DATE_NOT_IN_TRIP" });
        }
    }
    const byId = new Map([...referenceIndex(itinerary).values()].map((ref) => [`${ref.type}:${ref.id}`, ref]));
    const referenced = [];
    for (const item of references) {
        const found = byId.get(`${item?.type}:${item?.id}`);
        if (!found) {
            throw new HttpError(400, "A referenced item is not part of this trip", { code: "INVALID_REFERENCE" });
        }
        if (!referenced.some((ref) => ref.type === found.type && ref.id === found.id)) {
            referenced.push(found);
        }
    }
    return { day, referenced };
};

// The handles the AI cited -> the public references they stand for. Unknown handles are dropped (an invented
// reference never reaches the user), duplicates too.
export const resolveCitations = (handles, index) => {
    const found = [];
    for (const handle of Array.isArray(handles) ? handles : []) {
        const ref = typeof handle === "string" ? index.get(handle.trim().toUpperCase()) : undefined;
        if (ref && !found.includes(ref)) {
            found.push(ref);
        }
        if (found.length === LIMITS.maxCitations) {
            break;
        }
    }
    return found;
};

// ---- the context block ------------------------------------------------------------------------

const dayLines = (day, mode) => {
    if (mode === "omit") {
        return [];
    }
    const head = `${day.ref} · ${day.date ?? "no date"}${day.title ? ` · "${day.title}"` : ""}`;
    const places = day.activities.map((a) =>
        mode === "short"
            ? `  ${a.ref} ${a.name}`
            : `  ${a.ref} ${a.name}${a.summary && a.summary !== a.name ? ` — ${a.summary}` : ""}${a.location ? ` (${a.location})` : ""}`,
    );
    const hidden = mode === "full" && day.omitted ? [`  (+${day.omitted} more places not listed)`] : [];
    return [head, ...places, ...hidden];
};

// Fits the itinerary into the size limit: the days farthest from the focus day lose their details first, then
// are left out. Returns { lines, truncated, omittedRefs }.
const fitItinerary = (days, focusNumber, budget) => {
    const modes = days.map(() => "full");
    const render = () => days.flatMap((day, i) => dayLines(day, modes[i])).join("\n");
    const farthestFirst = days.map((_, i) => i).sort((a, b) => Math.abs(days[b].number - focusNumber) - Math.abs(days[a].number - focusNumber) || b - a);
    for (const next of ["short", "omit"]) {
        for (const i of farthestFirst) {
            if (render().length <= budget) {
                break;
            }
            modes[i] = next;
        }
    }
    const omittedRefs = days.filter((_, i) => modes[i] === "omit").map((day) => day.ref);
    return {
        text: render(),
        omittedRefs,
        truncated: modes.some((mode) => mode !== "full") || days.some((day) => day.omitted > 0),
    };
};

// The block of facts the system instruction carries, and what it was made of. `today` is the user's own date
// ("YYYY-MM-DD"). Weather and preferences are optional: when they cannot be had the AI simply works without
// them (and the sources do not list them, so the answer never claims them).
export const build = async ({ trip, userId, itinerary, selected, today }) => {
    const focusNumber = selected.day?.number ?? itinerary.days.find((day) => day.date === today)?.number ?? itinerary.days[0]?.number ?? 1;
    const fitted = fitItinerary(itinerary.days, focusNumber, LIMITS.maxContextChars);
    const days = itinerary.days.length + itinerary.omittedDays;
    const dates = [trip.startDate, trip.endDate].filter(Boolean).map((value) => ymdOf(value));

    const lines = [
        `Trip: "${clean(trip.nameTrip || trip.location, 120)}"`,
        `Destination: ${clean(trip.location, 120)}`,
        ...(dates.length === 2 ? [`Dates: ${dates[0]} to ${dates[1]} (${days} days)`] : [`Days: ${days}`]),
        `Today (the user's date): ${today}`,
        `Selected day: ${selected.day ? `${selected.day.ref} (${selected.day.date})` : "none, the user is asking about the whole trip"}`,
        ...(selected.referenced.length
            ? [`The user points at: ${selected.referenced.map((ref) => `${ref.ref} "${clean(ref.label, LIMITS.maxNameChars)}"`).join("; ")}`]
            : []),
        "Itinerary (places are listed in visiting order; the app stores NO clock times, opening hours or durations):",
        fitted.text || "  (this trip has no days yet)",
        ...(fitted.omittedRefs.length ? [`(Days left out because of the size limit: ${fitted.omittedRefs.join(", ")})`] : []),
        ...(itinerary.omittedDays ? [`(${itinerary.omittedDays} later days are not shown)`] : []),
    ];
    const sections = [`<trip_data>\n${lines.join("\n")}\n</trip_data>`];
    const sources = [{ type: "itinerary", label: clean(trip.nameTrip || trip.location, 120) }];

    const preferences = block(await travelPreferenceService.promptSection(userId));
    if (preferences) {
        sections.push(`<traveler_preferences>\n${preferences}\n</traveler_preferences>`);
        sources.push({ type: "preferences" });
    }
    const weather = block(await weatherService.promptContext(trip));
    if (weather) {
        sections.push(`<provider_weather>\n${weather}\n</provider_weather>`);
        sources.push({ type: "weather", provider: WEATHER_PROVIDER.name });
    }

    return {
        text: sections.join("\n\n"),
        sources,
        truncated: fitted.truncated || itinerary.omittedDays > 0,
        counts: { days, activities: itinerary.days.reduce((sum, day) => sum + day.activities.length, 0) },
    };
};

// ---- conversation history ---------------------------------------------------------------------

// The latest messages that fit the history limits, in the shape the provider wants: it must start with a
// "user" message, so an answer left at the front by the cut is dropped.
export const buildHistory = (messages) => {
    let kept = messages.slice(-LIMITS.maxHistoryMessages);
    let chars = kept.reduce((sum, message) => sum + message.content.length, 0);
    while (kept.length > 0 && (chars > LIMITS.maxHistoryChars || kept[0].role !== "user")) {
        chars -= kept[0].content.length;
        kept = kept.slice(1);
    }
    return kept.map((message) => ({ role: message.role === "assistant" ? "model" : "user", parts: [{ text: message.content }] }));
};

export default { loadItinerary, referenceIndex, select, resolveCitations, build, buildHistory };
