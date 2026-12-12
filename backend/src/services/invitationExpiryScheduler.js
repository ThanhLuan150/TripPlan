import env from "../config/env.js";
import tripInvitationService from "./tripInvitationService.js";

// Background job: marks the invitations past their date as "expired" (they are also treated as expired on read,
// so this is only housekeeping that keeps the stored statuses and the admin statistics true). Runs on the same
// interval and switch as the reminders (REMINDER_SCHEDULER=off turns it off). A pass never overlaps the previous one.
let timer = null;
let running = false;

export const tick = async () => {
    if (running) {
        return 0;
    }
    running = true;
    try {
        const expired = await tripInvitationService.expireDue();
        if (expired > 0) {
            console.log(`[invitations] ${expired} invitation(s) expired`);
        }
        return expired;
    } catch (err) {
        console.error(`[invitations] ${err?.message ?? err}`);
        return 0;
    } finally {
        running = false;
    }
};

export const startInvitationExpiryScheduler = () => {
    if (!env.reminders.enabled || timer) {
        return false;
    }
    timer = setInterval(tick, env.reminders.intervalSeconds * 1000);
    timer.unref?.();
    return true;
};

export const stopInvitationExpiryScheduler = () => {
    clearInterval(timer);
    timer = null;
};
