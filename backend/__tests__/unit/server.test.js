// src/server.js: starts listening, connects to MongoDB (with retries) and starts the reminder job.
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    listen: vi.fn((port, callback) => callback()),
    connectDatabaseWithRetry: vi.fn(),
    startReminderScheduler: vi.fn(),
    startMenuImageRetentionScheduler: vi.fn(),
}));

vi.mock("../../src/app.js", () => ({ default: { listen: mocks.listen } }));
vi.mock("../../src/config/db.js", () => ({ connectDatabaseWithRetry: mocks.connectDatabaseWithRetry }));
vi.mock("../../src/services/reminderScheduler.js", () => ({ startReminderScheduler: mocks.startReminderScheduler }));

vi.mock("../../src/services/landmarkImageRetentionScheduler.js", () => ({ startLandmarkImageRetentionScheduler: vi.fn() }));
vi.mock("../../src/services/menuImageRetentionScheduler.js", () => ({ startMenuImageRetentionScheduler: mocks.startMenuImageRetentionScheduler }));

describe("server", () => {
    it("listens on PORT, connects to the database and starts the reminder scheduler", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});

        await import("../../src/server.js");

        // PORT=0 in the test settings -> default 8080
        expect(mocks.listen).toHaveBeenCalledWith(8080, expect.any(Function));
        expect(log).toHaveBeenCalledWith("Listening at 8080");
        expect(mocks.connectDatabaseWithRetry).toHaveBeenCalledOnce();
        expect(mocks.startReminderScheduler).toHaveBeenCalledOnce();
        expect(mocks.startMenuImageRetentionScheduler).toHaveBeenCalledOnce();
    });
});
