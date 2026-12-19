import env from "../config/env.js";
import suspensionService from "./suspensionService.js";

// Background job: restores the accounts whose temporary suspension ended. (A suspended account is also restored
// the moment it signs in or calls the API after its end date, so this keeps the admin lists true.) Same interval
// and switch as the reminders (REMINDER_SCHEDULER=off turns it off). A pass never overlaps the previous one.
let timer = null;
let running = false;

export const tick = async () => {
    if (running) {
        return 0;
    }
    running = true;
    try {
        const restored = await suspensionService.expireDue();
        if (restored > 0) {
            console.log(`[suspensions] ${restored} account(s) restored`);
        }
        return restored;
    } catch (err) {
        console.error(`[suspensions] ${err?.message ?? err}`);
        return 0;
    } finally {
        running = false;
    }
};

export const startSuspensionExpiryScheduler = () => {
    if (!env.reminders.enabled || timer) {
        return false;
    }
    timer = setInterval(tick, env.reminders.intervalSeconds * 1000);
    timer.unref?.();
    return true;
};

export const stopSuspensionExpiryScheduler = () => {
    clearInterval(timer);
    timer = null;
};
