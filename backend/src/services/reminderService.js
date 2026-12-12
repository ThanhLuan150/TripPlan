import tripPlanRepository from "../repositories/tripPlanRepository.js";
import tripDayRepository from "../repositories/tripDayRepository.js";
import challengeRepository from "../repositories/challengeRepository.js";
import userRepository from "../repositories/userRepository.js";
import notificationRepository from "../repositories/notificationRepository.js";
import { present } from "./reminderSettingsService.js";
import { addDays, localNow, minutesOf, ymdOf, zonedInstant } from "../utils/timezone.js";

// Creates the schedule reminders (NOTIFICATION-001). run() is called by the scheduler every minute
// (reminderScheduler) and is safe to call any number of times: each reminder has a dedupeKey, so the
// same one is never created twice (for a trip date, a trip end, or a day).
//
// Trip dates are calendar dates; "now" is read in each OWNER's time zone (User.reminderSettings.timezone):
//  - trip_start: from `daysBefore` days before the start date at `tripTime`, until the start date ends.
//  - trip_end: from `daysBefore` days before the end date at `tripTime` (never before the trip starts).
//  - daily_itinerary: every day at `daily.time`, about the NEXT local day when it has a plan.

const DAY_MS = 86400000;
const LOOK_AHEAD_DAYS = 16; // > the largest daysBefore (14) plus the time zone offset
const MAX_ACTIVITIES = 8;

// has the reminder moment (local date + time) been reached?
const reached = (now, triggerYmd, minutes) => now.ymd > triggerYmd || (now.ymd === triggerYmd && now.minutes >= minutes);

const tripReminders = (trip, settings, now) => {
    const found = [];
    const startYmd = trip.startDate ? ymdOf(trip.startDate) : null;
    const endYmd = trip.endDate ? ymdOf(trip.endDate) : null;
    const base = { userId: trip.userId, tripId: trip._id };
    const data = { tripName: trip.nameTrip, location: trip.location, startDate: startYmd, endDate: endYmd };
    const minutes = minutesOf(settings.tripTime);

    if (startYmd && settings.tripStart.enabled) {
        const { daysBefore } = settings.tripStart;
        const trigger = addDays(startYmd, -daysBefore);
        if (reached(now, trigger, minutes) && now.ymd <= startYmd) {
            found.push({
                ...base,
                type: "trip_start",
                dedupeKey: `trip_start:${trip._id}:${startYmd}`,
                data: { ...data, daysBefore: Math.max(0, Math.round((Date.parse(startYmd) - Date.parse(now.ymd)) / DAY_MS)) },
                notificationDate: zonedInstant(trigger, settings.tripTime, settings.timezone),
            });
        }
    }
    if (endYmd && settings.tripEnd.enabled) {
        const { daysBefore } = settings.tripEnd;
        let trigger = addDays(endYmd, -daysBefore);
        if (startYmd && trigger < startYmd) {
            trigger = startYmd; // not before the trip has begun
        }
        if (reached(now, trigger, minutes) && now.ymd <= endYmd) {
            found.push({
                ...base,
                type: "trip_end",
                dedupeKey: `trip_end:${trip._id}:${endYmd}`,
                data: { ...data, daysBefore: Math.max(0, Math.round((Date.parse(endYmd) - Date.parse(now.ymd)) / DAY_MS)) },
                notificationDate: zonedInstant(trigger, settings.tripTime, settings.timezone),
            });
        }
    }
    return found;
};

const dailyReminder = async (trip, day, settings) => {
    const challenges = await challengeRepository.findByTripDayId(day._id);
    const ymd = ymdOf(day.date);
    return {
        userId: trip.userId,
        tripId: trip._id,
        tripDayId: day._id,
        type: "daily_itinerary",
        dedupeKey: `daily_itinerary:${trip._id}:${ymd}`,
        data: {
            tripName: trip.nameTrip,
            location: trip.location,
            date: ymd,
            // TripDay.day counts from 0
            dayNumber: (day.day ?? 0) + 1,
            title: day.title,
            activities: challenges.map((c) => c.nameLocation).filter(Boolean).slice(0, MAX_ACTIVITIES),
            activityCount: challenges.length,
        },
        notificationDate: zonedInstant(addDays(ymd, -1), settings.daily.time, settings.timezone),
    };
};

// One pass. Returns how many NEW notifications were created.
const run = async (now = new Date()) => {
    const from = new Date(now.getTime() - 2 * DAY_MS);
    const to = new Date(now.getTime() + LOOK_AHEAD_DAYS * DAY_MS);
    const days = await tripDayRepository.findByDateBetween(from, new Date(now.getTime() + 3 * DAY_MS));
    const tripsByDate = await tripPlanRepository.findActiveStartingOrEndingBetween(from, to);
    const extraIds = [...new Set(days.map((d) => String(d.tripId)))].filter((id) => !tripsByDate.some((t) => String(t._id) === id));
    const trips = [...tripsByDate, ...(extraIds.length ? await tripPlanRepository.findActiveByIds(extraIds) : [])];
    if (trips.length === 0) {
        return 0;
    }

    const users = await userRepository.findActiveReminderTargets([...new Set(trips.map((t) => String(t.userId)))]);
    const settingsOf = new Map(users.map((u) => [String(u._id), present(u.reminderSettings)]));
    const daysOfTrip = new Map();
    for (const day of days) {
        const key = String(day.tripId);
        daysOfTrip.set(key, [...(daysOfTrip.get(key) ?? []), day]);
    }

    let created = 0;
    for (const trip of trips) {
        const settings = settingsOf.get(String(trip.userId));
        if (!settings) {
            continue; // owner deleted, suspended or not confirmed
        }
        const local = localNow(now, settings.timezone);
        const due = tripReminders(trip, settings, local);

        if (settings.daily.enabled && reached(local, local.ymd, minutesOf(settings.daily.time))) {
            const tomorrow = addDays(local.ymd, 1);
            const day = (daysOfTrip.get(String(trip._id)) ?? []).find((d) => ymdOf(d.date) === tomorrow);
            if (day) {
                due.push(await dailyReminder(trip, day, settings));
            }
        }
        for (const notification of due) {
            if (await notificationRepository.createOnce(notification)) {
                created += 1;
            }
        }
    }
    return created;
};

export default { run };
