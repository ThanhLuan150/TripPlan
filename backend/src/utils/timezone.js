// Time zone helpers for the reminders. A trip date is a CALENDAR date (the UTC date of the stored
// value, e.g. 2026-12-20T00:00Z is "20 December"), while "now" is read in the user's own time zone.

export const isValidTimezone = (tz) => {
    if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) {
        return false;
    }
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
    } catch {
        return false;
    }
};

const pad = (n) => String(n).padStart(2, "0");

// "YYYY-MM-DD" and minutes since midnight of `now` in the time zone
export const localNow = (now, timezone) => {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        })
            .formatToParts(now)
            .map((p) => [p.type, p.value]),
    );
    return { ymd: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
};

// calendar date (UTC part) of a stored trip date, "YYYY-MM-DD"
export const ymdOf = (date) => {
    const d = new Date(date);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const addDays = (ymd, days) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return ymdOf(new Date(Date.UTC(y, m - 1, d + days)));
};

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const minutesOf = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
};

// UTC instant of "this local calendar date at HH:MM" in the time zone (for the notification date)
export const zonedInstant = (ymd, hhmm, timezone) => {
    const [y, m, d] = ymd.split("-").map(Number);
    const wanted = Date.UTC(y, m - 1, d) + minutesOf(hhmm) * 60000;
    let guess = wanted;
    // two passes converge, also across a daylight saving change
    for (let i = 0; i < 2; i++) {
        const seen = localNow(new Date(guess), timezone);
        const [sy, sm, sd] = seen.ymd.split("-").map(Number);
        const shown = Date.UTC(sy, sm - 1, sd) + seen.minutes * 60000;
        guess += wanted - shown;
    }
    return new Date(guess);
};
