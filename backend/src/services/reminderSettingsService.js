import userRepository from "../repositories/userRepository.js";
import HttpError from "../utils/HttpError.js";
import { isValidTimezone, TIME_PATTERN } from "../utils/timezone.js";

// The schedule reminders an account wants (User.reminderSettings): the trip start / end reminders, the
// daily "your plan for tomorrow" reminder, when to send them and in which time zone. Every function
// takes the id of the CALLER. A missing / partial stored value uses the defaults, so every account
// gets reminders without doing anything.

export const MAX_DAYS_BEFORE = 14;
export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE && isValidTimezone(process.env.DEFAULT_TIMEZONE) ? process.env.DEFAULT_TIMEZONE : "Asia/Ho_Chi_Minh";
export const DEFAULT_SETTINGS = Object.freeze({
    timezone: DEFAULT_TIMEZONE,
    tripTime: "08:00",
    tripStart: Object.freeze({ enabled: true, daysBefore: 3 }),
    tripEnd: Object.freeze({ enabled: true, daysBefore: 1 }),
    daily: Object.freeze({ enabled: true, time: "20:00" }),
});

const bad = (message) => new HttpError(400, message);
const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

const pick = (stored, fallback, test) => (test(stored) ? stored : fallback);
const isBool = (v) => typeof v === "boolean";
const isDays = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_DAYS_BEFORE;
const isTime = (v) => typeof v === "string" && TIME_PATTERN.test(v);

// the stored value completed with the defaults
export const present = (stored) => ({
    timezone: pick(stored?.timezone, DEFAULT_SETTINGS.timezone, isValidTimezone),
    tripTime: pick(stored?.tripTime, DEFAULT_SETTINGS.tripTime, isTime),
    tripStart: {
        enabled: pick(stored?.tripStart?.enabled, DEFAULT_SETTINGS.tripStart.enabled, isBool),
        daysBefore: pick(stored?.tripStart?.daysBefore, DEFAULT_SETTINGS.tripStart.daysBefore, isDays),
    },
    tripEnd: {
        enabled: pick(stored?.tripEnd?.enabled, DEFAULT_SETTINGS.tripEnd.enabled, isBool),
        daysBefore: pick(stored?.tripEnd?.daysBefore, DEFAULT_SETTINGS.tripEnd.daysBefore, isDays),
    },
    daily: {
        enabled: pick(stored?.daily?.enabled, DEFAULT_SETTINGS.daily.enabled, isBool),
        time: pick(stored?.daily?.time, DEFAULT_SETTINGS.daily.time, isTime),
    },
});

const SECTIONS = {
    tripStart: { enabled: isBool, daysBefore: isDays },
    tripEnd: { enabled: isBool, daysBefore: isDays },
    daily: { enabled: isBool, time: isTime },
};

// Only what the client sent is changed; anything unknown or out of range is refused.
const validate = (body) => {
    if (!isObject(body) || Object.keys(body).length === 0) {
        throw bad("Please send at least one reminder setting");
    }
    const changes = {};
    for (const [key, value] of Object.entries(body)) {
        if (key === "timezone") {
            if (!isValidTimezone(value)) {
                throw bad("Invalid time zone");
            }
            changes.timezone = value;
        } else if (key === "tripTime") {
            if (!isTime(value)) {
                throw bad("Invalid time, use HH:MM");
            }
            changes.tripTime = value;
        } else if (Object.hasOwn(SECTIONS, key)) {
            if (!isObject(value) || Object.keys(value).length === 0) {
                throw bad(`Invalid value for ${key}`);
            }
            changes[key] = {};
            for (const [field, fieldValue] of Object.entries(value)) {
                if (!Object.hasOwn(SECTIONS[key], field)) {
                    throw bad(`Unknown setting "${key}.${String(field).slice(0, 30)}"`);
                }
                if (!SECTIONS[key][field](fieldValue)) {
                    throw bad(field === "daysBefore" ? `daysBefore must be a whole number from 0 to ${MAX_DAYS_BEFORE}` : field === "time" ? "Invalid time, use HH:MM" : `Invalid value for ${key}.${field}`);
                }
                changes[key][field] = fieldValue;
            }
        } else {
            throw bad(`Unknown setting "${String(key).slice(0, 30)}"`);
        }
    }
    return changes;
};

const merge = (current, changes) => ({
    ...current,
    ...changes,
    tripStart: { ...current.tripStart, ...changes.tripStart },
    tripEnd: { ...current.tripEnd, ...changes.tripEnd },
    daily: { ...current.daily, ...changes.daily },
});

const view = (stored) => ({ settings: present(stored), configured: Boolean(stored?.timezone), maxDaysBefore: MAX_DAYS_BEFORE });

const load = async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) {
        throw new HttpError(404, "User not found");
    }
    return user;
};

const get = async (userId) => view((await load(userId)).reminderSettings);

const save = async (userId, body) => {
    const changes = validate(body);
    const user = await load(userId);
    const next = merge(present(user.reminderSettings), changes);
    await userRepository.updateById(userId, { reminderSettings: next });
    return { message: "Reminder settings saved", ...view(next) };
};

export default { get, save, validate, present };
