import foodIntelligenceService from "./foodIntelligenceService.js";

// AI-010: deletes menu photos past their retention, at start and then every hour. It is a privacy rule, so it does not
// depend on the reminder switch. A pass never overlaps the previous one.
export const PURGE_INTERVAL_MS = 60 * 60 * 1000;
let timer = null;
let running = false;

export const tick = async () => {
    if (running) return 0;
    running = true;
    try {
        const removed = await foodIntelligenceService.purgeExpiredImages();
        if (removed > 0) console.log(`[food] ${removed} expired menu photo(s) deleted`);
        return removed;
    } catch (err) {
        console.error(`[food] ${err?.message ?? err}`);
        return 0;
    } finally {
        running = false;
    }
};

export const startMenuImageRetentionScheduler = () => {
    if (timer) return false;
    timer = setInterval(tick, PURGE_INTERVAL_MS);
    timer.unref?.();
    return true;
};

export const stopMenuImageRetentionScheduler = () => {
    clearInterval(timer);
    timer = null;
};
