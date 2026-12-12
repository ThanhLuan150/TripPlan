import env from "../config/env.js";
import reminderService from "./reminderService.js";

// Background job: checks the reminders every REMINDER_INTERVAL_SECONDS (default 60) while the server
// runs. Turn it off with REMINDER_SCHEDULER=off (e.g. when another instance does the job: sending
// twice is impossible anyway, see Notification.dedupeKey). A pass that fails is logged and the next
// one tries again; a pass never overlaps the previous one.
let timer = null;
let running = false;

export const tick = async () => {
    if (running) {
        return;
    }
    running = true;
    try {
        const created = await reminderService.run(new Date());
        if (created > 0) {
            console.log(`[reminders] ${created} new notification(s)`);
        }
    } catch (err) {
        console.error(`[reminders] ${err?.message ?? err}`);
    } finally {
        running = false;
    }
};

export const startReminderScheduler = () => {
    if (!env.reminders.enabled || timer) {
        return false;
    }
    timer = setInterval(tick, env.reminders.intervalSeconds * 1000);
    timer.unref?.();
    return true;
};

export const stopReminderScheduler = () => {
    clearInterval(timer);
    timer = null;
};
