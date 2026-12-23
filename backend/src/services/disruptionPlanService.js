import crypto from "node:crypto";
import tripDayRepository from "../repositories/tripDayRepository.js";
import challengeRepository from "../repositories/challengeRepository.js";
import challengeProgressRepository from "../repositories/challengeProgressRepository.js";
import { getLocationFromNameLocation } from "../utils/geocode.js";
import { isDomesticLocation } from "../utils/provinces.js";
import { addDays, ymdOf } from "../utils/timezone.js";

// AI-009: the itinerary side of a recovery plan. A plan is a list of OPERATIONS on the places of a trip:
//   { type: "move",    activityId, fromDayId, toDayId }
//   { type: "skip",    activityId, dayId }
//   { type: "replace", activityId, dayId, replacement: { name, summary, province?, points } }
//   { type: "reorder", dayId, activityIds }   (applied last: the order of a day after the other operations)
// The same simulation is used to check a proposal, to preview it and to save it, so what is shown is what happens.

export const MAX_ACTIVITIES_PER_DAY = 10;

export const norm = (name) => String(name ?? "").trim().toLowerCase();
const plain = (doc) => (typeof doc?.toObject === "function" ? doc.toObject() : { ...doc });
const nameOf = (activity) => activity.nameLocation || activity.challengeSummary || "";

// The days of the trip with their places (in visiting order) and which places somebody already completed.
export const loadPlan = async (trip) => {
    const stored = await tripDayRepository.findByTripId(trip._id);
    const startDate = trip.startDate ? ymdOf(trip.startDate) : null;
    const days = await Promise.all(
        stored.map(async (day, index) => ({
            id: String(day._id),
            number: index + 1,
            date: day.date ? ymdOf(day.date) : startDate ? addDays(startDate, index) : null,
            title: day.title ?? "",
            activities: (await challengeRepository.findByTripDayId(day._id)).map(plain),
        })),
    );
    const ids = days.flatMap((day) => day.activities.map((activity) => activity._id));
    const progress = ids.length > 0 ? await challengeProgressRepository.findByChallengeIds(ids) : [];
    const completed = new Set(progress.filter((row) => row.completed).map((row) => String(row.chaId)));
    return { days, progress, completed };
};

// What "the itinerary did not change" means: the same days, with the same places, in the same order.
export const fingerprint = (days) => {
    const shape = [...days]
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
        .map((day) => [String(day.id), day.activities.map((a) => [String(a._id), norm(nameOf(a))])]);
    return crypto.createHash("sha256").update(JSON.stringify(shape)).digest("hex");
};

export class PlanError extends Error {
    constructor(reason) {
        super(reason);
        this.name = "PlanError";
    }
}

const fail = (reason) => {
    throw new PlanError(reason);
};

// Applies the operations to a copy of the plan. Throws PlanError when one of them cannot be done: a place that is
// not there, a completed place, a day in the past of the event, a full day, a repeated place, two changes of the
// same place. `from` = the date of the disruption (null: no day is in the past).
export const simulate = (plan, operations, { from = null } = {}) => {
    const days = plan.days.map((day) => ({ ...day, activities: day.activities.map((a) => ({ ...a })) }));
    const dayById = new Map(days.map((day) => [day.id, day]));
    const touched = new Set();
    const changes = new Map(); // activity id -> "moved_in" | "replaced"
    const changedDays = new Set();

    const openDay = (id) => {
        const day = dayById.get(String(id)) ?? fail("a day is not part of the trip");
        if (from && day.date && day.date < from) {
            fail("a day before the disruption cannot be changed");
        }
        return day;
    };
    const take = (day, activityId) => {
        const id = String(activityId);
        const index = day.activities.findIndex((a) => String(a._id) === id);
        if (index === -1) fail("a place is not on that day");
        if (plan.completed.has(id)) fail("a completed place cannot be changed");
        if (touched.has(id)) fail("a place is changed twice");
        touched.add(id);
        changedDays.add(day.id);
        return index;
    };
    const hasName = (name, exceptId) =>
        days.some((day) => day.activities.some((a) => String(a._id) !== String(exceptId) && norm(nameOf(a)) === norm(name)));

    const ordered = [...operations].sort((a, b) => Number(a.type === "reorder") - Number(b.type === "reorder"));
    const reordered = new Set();
    for (const operation of ordered) {
        if (operation.type === "move") {
            const source = openDay(operation.fromDayId);
            const target = openDay(operation.toDayId);
            if (source.id === target.id) fail("a place is moved to the same day");
            const [activity] = source.activities.splice(take(source, operation.activityId), 1);
            if (target.activities.some((a) => norm(nameOf(a)) === norm(nameOf(activity)))) fail("the target day already has that place");
            target.activities.push({ ...activity, tripDayId: target.id });
            changedDays.add(target.id);
            changes.set(String(activity._id), "moved_in");
        } else if (operation.type === "skip") {
            const day = openDay(operation.dayId);
            day.activities.splice(take(day, operation.activityId), 1);
        } else if (operation.type === "replace") {
            const day = openDay(operation.dayId);
            const index = take(day, operation.activityId);
            const { name, summary, points } = operation.replacement;
            if (hasName(name, operation.activityId)) fail("the new place is already in the trip");
            day.activities[index] = { ...day.activities[index], nameLocation: name, challengeSummary: summary, points };
            changes.set(String(operation.activityId), "replaced");
        } else if (operation.type === "reorder") {
            const day = openDay(operation.dayId);
            if (reordered.has(day.id)) fail("a day is reordered twice");
            reordered.add(day.id);
            const byId = new Map(day.activities.map((a) => [String(a._id), a]));
            const ids = operation.activityIds.map(String);
            if (ids.length !== byId.size || new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) {
                fail("the new order does not list the places of the day");
            }
            day.activities = ids.map((id) => byId.get(id));
            changedDays.add(day.id);
        } else {
            fail("an unknown kind of change");
        }
    }
    for (const id of changedDays) {
        const day = dayById.get(id);
        const before = plan.days.find((d) => d.id === id).activities.length;
        if (day.activities.length > Math.max(MAX_ACTIVITIES_PER_DAY, before)) fail("a day would have too many places");
    }
    return { days, changes, changedDayIds: days.filter((day) => changedDays.has(day.id)).map((day) => day.id) };
};

// [{ dayId, number, date, title, before: [{ id, name }], after: [{ id, name, change }] }] for the days that change
export const describeDays = (beforeDays, afterDays, changes = new Map()) =>
    afterDays.flatMap((after) => {
        const before = beforeDays.find((day) => String(day.id ?? day.dayId) === String(after.id ?? after.dayId));
        if (!before) return [];
        return [{
            dayId: String(after.id ?? after.dayId),
            number: after.number,
            date: after.date,
            title: after.title ?? "",
            before: before.activities.map((a) => ({ id: String(a._id), name: nameOf(a) })),
            after: after.activities.map((a) => {
                const old = before.activities.find((b) => String(b._id) === String(a._id));
                const change = changes.get(String(a._id)) ?? (!old ? "moved_in" : norm(nameOf(old)) !== norm(nameOf(a)) ? "replaced" : null);
                return { id: String(a._id), name: nameOf(a), change };
            }),
        }];
    });

const snapshotDays = (days, ids) =>
    days
        .filter((day) => ids.includes(day.id))
        .map((day) => ({ dayId: day.id, number: day.number, date: day.date, title: day.title, activities: day.activities }));

// The days and progress rows as they are now: what an undo puts back.
export const previousSnapshot = (plan, operations, changedDayIds) => {
    const removed = new Set(operations.filter((o) => o.type === "skip").map((o) => String(o.activityId)));
    return { days: snapshotDays(plan.days, changedDayIds), progress: plan.progress.filter((row) => removed.has(String(row.chaId))) };
};

// Looks up the new places BEFORE anything is written: slow, and may fail.
export const locateReplacements = async (trip, operations) => {
    const places = new Map();
    for (const operation of operations.filter((o) => o.type === "replace")) {
        const { name, province } = operation.replacement;
        places.set(String(operation.activityId), await getLocationFromNameLocation(name, province, isDomesticLocation(trip.location)));
    }
    return places;
};

// Writes the simulated days. Returns the snapshot of what is stored now.
export const save = async (result, operations, places) => {
    for (const day of result.days.filter((d) => result.changedDayIds.includes(d.id))) {
        for (const [order, activity] of day.activities.entries()) {
            const replacement = operations.find((o) => o.type === "replace" && String(o.activityId) === String(activity._id))?.replacement;
            if (replacement) {
                const place = places.get(String(activity._id));
                Object.assign(activity, {
                    location: place?.location ?? [replacement.name, replacement.province].filter(Boolean).join(", "),
                    latitude: place?.latitude,
                    longitude: place?.longitude,
                    imageUrl: undefined,
                });
            }
            activity.tripDayId = day.id;
            activity.order = order;
            await challengeRepository.restore(activity);
        }
    }
    const removed = operations.filter((o) => o.type === "skip").map((o) => o.activityId);
    if (removed.length > 0) {
        await challengeRepository.deleteByIds(removed);
        await challengeProgressRepository.deleteByChallengeIds(removed);
    }
    return { days: snapshotDays(result.days, result.changedDayIds) };
};

// Puts a previous snapshot back: every place as it was (created again when it was removed) and its progress rows.
export const restore = async (snapshot) => {
    for (const day of snapshot.days) {
        for (const activity of day.activities) {
            await challengeRepository.restore(activity);
        }
    }
    if (snapshot.progress?.length > 0) {
        const ids = snapshot.progress.map((row) => row.chaId);
        await challengeProgressRepository.deleteByChallengeIds(ids);
        await challengeProgressRepository.insertRows(snapshot.progress);
    }
};

export default { loadPlan, fingerprint, simulate, describeDays, previousSnapshot, locateReplacements, save, restore };
