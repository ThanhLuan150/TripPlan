import adminRepository from "../repositories/adminRepository.js";
import contentRepository from "../repositories/contentRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import { REPORT_REASONS, REPORT_STATUSES, REPORT_TYPES } from "../models/ContentReport.js";
import HttpError from "../utils/HttpError.js";

// Analytics dashboard of the admin panel (ADMIN-005). Everything is counted by the database (one
// aggregation per metric, grouped by UTC day) and only the small per-day result is bucketed here, so
// the web app never receives (or sums up) the records themselves.

export const MAX_RANGE_DAYS = 366;
export const DEFAULT_RANGE_DAYS = 30;
const DAY_MS = 86_400_000;
const WEEK_AFTER_DAYS = 31; // up to 31 days: one point a day
const MAX_DAILY_DAYS = 92; // a chosen daily series stays readable (and fits the PDF)
const MONTH_AFTER_DAYS = 183; // up to about 6 months: one point a week, then one a month

const dayKey = (time) => new Date(time).toISOString().slice(0, 10);
const startOfUtcDay = (time) => {
    const date = new Date(time);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

// "2026-03-05" -> UTC midnight (ms); anything else (or a day that does not exist, 2026-02-31) is a 400
const parseDay = (value, name) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new HttpError(400, `${name} must be a date like 2026-03-05`);
    }
    const time = Date.parse(`${value}T00:00:00.000Z`);
    if (Number.isNaN(time) || dayKey(time) !== value) {
        throw new HttpError(400, `${name} must be a real date`);
    }
    return time;
};

// The days asked for (both ends included, UTC days). Default: the last 30 days, today included.
export const GRANULARITIES = ["day", "week", "month"];

// `granularity` (day | week | month) is optional: without it the range picks one that keeps the chart readable.
export const resolveRange = ({ from, to, granularity: asked } = {}, now = Date.now()) => {
    const today = startOfUtcDay(now);
    const last = to ? parseDay(to, "to") : today;
    const first = from ? parseDay(from, "from") : last - (DEFAULT_RANGE_DAYS - 1) * DAY_MS;
    if (last > today) {
        throw new HttpError(400, "to cannot be in the future");
    }
    if (first > last) {
        throw new HttpError(400, "from must not be after to");
    }
    const days = Math.round((last - first) / DAY_MS) + 1;
    if (days > MAX_RANGE_DAYS) {
        throw new HttpError(400, `The range cannot be longer than ${MAX_RANGE_DAYS} days`);
    }
    if (asked !== undefined && !GRANULARITIES.includes(asked)) {
        throw new HttpError(400, `granularity must be one of: ${GRANULARITIES.join(", ")}`);
    }
    if (asked === "day" && days > MAX_DAILY_DAYS) {
        throw new HttpError(400, `A daily chart is limited to ${MAX_DAILY_DAYS} days`);
    }
    const granularity = asked ?? (days <= WEEK_AFTER_DAYS ? "day" : days <= MONTH_AFTER_DAYS ? "week" : "month");
    return { first, last, days, granularity, today };
};

// Per-day counts -> the points of a chart: [{ date, value }] (a day, a 7-day week from `first`, or a calendar month)
export const bucketSeries = (perDay, first, days, granularity) => {
    const valueOfDay = new Map(perDay.map(({ _id, value }) => [_id, value]));
    const points = [];
    let current = null;
    for (let i = 0; i < days; i++) {
        const time = first + i * DAY_MS;
        const starts =
            granularity === "day" || (granularity === "week" && i % 7 === 0) || (granularity === "month" && (i === 0 || new Date(time).getUTCDate() === 1));
        if (starts) {
            current = { date: new Date(time).toISOString(), value: 0 };
            points.push(current);
        }
        current.value += valueOfDay.get(dayKey(time)) ?? 0;
    }
    return points;
};

const sum = (points) => points.reduce((total, point) => total + point.value, 0);

// previous === 0: there is nothing to compare with (null), not an infinite growth
const metric = (value, previous) => ({ value, previous, delta: previous ? (value - previous) / previous : null });

// { spam: 3, other: 0 ... }: every known key is present, so the chart never misses a bar
const countsOf = (keys, rows) => Object.fromEntries(keys.map((key) => [key, rows.find((row) => row._id === key)?.value ?? 0]));

const analytics = async (query = {}, now = Date.now()) => {
    const { first, last, days, granularity, today } = resolveRange(query, now);
    const end = last + DAY_MS; // exclusive
    const previousFirst = first - days * DAY_MS;
    const [from, to, previousFrom] = [new Date(first), new Date(end), new Date(previousFirst)];
    // lastActiveAt keeps only the latest visit: exact for a period that reaches today, unknown for the past
    const activeAvailable = last === today;

    const [
        usersPerDay, tripsPerDay, postsPerDay, reportsPerDay,
        usersBefore, tripsBefore, postsBefore, reportsBefore,
        totalUsers, totalTrips, totalPosts, totalReports,
        byStatus, byReason, byType, active,
    ] = await Promise.all([
        adminRepository.usersPerDay(from, to),
        adminRepository.tripsPerDay(from, to),
        tripPlanRepository.postsPerDay(from, to),
        contentRepository.reportsPerDay(from, to),
        adminRepository.countUsersBetween(previousFrom, from),
        adminRepository.countTripsBetween(previousFrom, from),
        tripPlanRepository.countPostsBetween(previousFrom, from),
        contentRepository.countReportsBetween(previousFrom, from),
        adminRepository.countUsers(),
        adminRepository.countTrips(),
        tripPlanRepository.countPosts(),
        contentRepository.countReports(),
        contentRepository.reportsGroupedBy("status", from, to),
        contentRepository.reportsGroupedBy("reason", from, to),
        contentRepository.reportsGroupedBy("type", from, to),
        activeAvailable ? adminRepository.countActiveUsersBetween(from, to) : Promise.resolve(null),
    ]);

    const series = {
        users: bucketSeries(usersPerDay, first, days, granularity),
        trips: bucketSeries(tripsPerDay, first, days, granularity),
        posts: bucketSeries(postsPerDay, first, days, granularity),
        reports: bucketSeries(reportsPerDay, first, days, granularity),
    };

    return {
        range: { from: dayKey(first), to: dayKey(last), days, granularity },
        previousRange: { from: dayKey(previousFirst), to: dayKey(first - DAY_MS) },
        totals: { users: totalUsers, trips: totalTrips, posts: totalPosts, reports: totalReports },
        summary: {
            newUsers: metric(sum(series.users), usersBefore),
            trips: metric(sum(series.trips), tripsBefore),
            posts: metric(sum(series.posts), postsBefore),
            reports: metric(sum(series.reports), reportsBefore),
            // no previous value: the activity of an earlier period cannot be known
            activeUsers: { available: activeAvailable, value: active },
        },
        series,
        reports: {
            byStatus: countsOf(REPORT_STATUSES, byStatus),
            byReason: countsOf(REPORT_REASONS, byReason),
            byType: countsOf(REPORT_TYPES, byType),
        },
    };
};

export default { analytics };
