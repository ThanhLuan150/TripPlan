import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/postCommentRepository.js", () => ({ default: { findById: vi.fn(), listByIds: vi.fn(), setHidden: vi.fn() } }));
vi.mock("../../../src/repositories/contentRepository.js", () => ({ default: { listReportsByType: vi.fn(), settleReportsOfTarget: vi.fn() } }));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findActiveByIds: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../../src/services/activityNotificationService.js", () => ({ default: { commentsRemoved: vi.fn() } }));

const { default: commentRepository } = await import("../../../src/repositories/postCommentRepository.js");
const { default: contentRepository } = await import("../../../src/repositories/contentRepository.js");
const { default: tripPlanRepository } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: activityLogService } = await import("../../../src/services/activityLogService.js");
const { default: activityNotificationService } = await import("../../../src/services/activityNotificationService.js");
const { default: service } = await import("../../../src/services/commentModerationService.js");

const ADMIN = { _id: "64b000000000000000000009", role: "admin", fullname: "Admin An" };
const COMMENT = "64b0000000000000000000c1";
const POST = "64b0000000000000000000a1";
const WRITER = "64b000000000000000000002";
const stored = (extra = {}) => ({ _id: COMMENT, tripId: POST, userId: WRITER, content: "Bad words", createdAt: new Date(1), hidden: false, moderation: [], ...extra });
const report = (extra = {}) => ({ _id: "r1", type: "comment", targetId: COMMENT, reason: "spam", status: "pending", createdAt: new Date(5), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    tripPlanRepository.findActiveByIds.mockResolvedValue([{ _id: POST, nameTrip: "Da Lat" }]);
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", username: "lan_anh" }]);
});

describe("listReported", () => {
    it("groups the reports of a comment, counts the reasons and never says who reported", async () => {
        contentRepository.listReportsByType.mockResolvedValue([
            report({ reporterId: "SECRET", details: "rude", reason: "other" }),
            report({ _id: "r2", reporterId: "SECRET2", status: "approved" }),
        ]);
        commentRepository.listByIds.mockResolvedValue([stored({ moderation: [{ action: "hide", byName: "Admin An", at: new Date(7) }] })]);

        const { items, total } = await service.listReported();

        expect(total).toBe(1);
        expect(items[0]).toMatchObject({
            id: COMMENT, postTitle: "Da Lat", content: "Bad words", author: "Lan Anh", hidden: false, reportsCount: 2, pendingReports: 1,
            reasons: { other: 1, spam: 1 }, details: [{ reason: "other", details: "rude", at: new Date(5) }],
        });
        expect(items[0].history).toEqual([{ action: "hide", by: "Admin An", note: "", at: new Date(7) }]);
        expect(JSON.stringify(items)).not.toContain("SECRET");
    });

    it("filters pending (not hidden yet) and hidden, and rejects an unknown filter", async () => {
        contentRepository.listReportsByType.mockResolvedValue([report()]);
        commentRepository.listByIds.mockResolvedValue([stored({ hidden: true })]);

        expect((await service.listReported({ filter: "hidden" })).items).toHaveLength(1);
        expect((await service.listReported({ filter: "pending" })).items).toHaveLength(0);
        await expect(service.listReported({ filter: "x" })).rejects.toMatchObject({ status: 400 });
    });

    it("skips the reports of a comment that was deleted", async () => {
        contentRepository.listReportsByType.mockResolvedValue([report()]);
        commentRepository.listByIds.mockResolvedValue([]);

        expect((await service.listReported()).items).toEqual([]);
    });
});

describe("hide / restore", () => {
    it("hides a comment: history entry, reports settled, notifications removed, activity log", async () => {
        commentRepository.findById.mockResolvedValue(stored());
        commentRepository.setHidden.mockResolvedValue(stored({ hidden: true, moderation: [{ action: "hide", byName: "Admin An", note: "abuse", at: new Date(9) }] }));

        const result = await service.hide(ADMIN, COMMENT, { note: " abuse " });

        expect(commentRepository.setHidden).toHaveBeenCalledWith(COMMENT, true, { action: "hide", by: ADMIN._id, byName: "Admin An", note: "abuse" });
        expect(contentRepository.settleReportsOfTarget).toHaveBeenCalledWith("comment", expect.anything(), "rejected", ADMIN._id);
        expect(activityNotificationService.commentsRemoved).toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "hideComment", level: "warning" }));
        expect(result).toMatchObject({ message: "Comment hidden", hidden: true, history: [{ action: "hide", by: "Admin An", note: "abuse" }] });
    });

    it("restores a hidden comment and logs it", async () => {
        commentRepository.findById.mockResolvedValue(stored({ hidden: true }));
        commentRepository.setHidden.mockResolvedValue(stored({ hidden: false }));

        const result = await service.restore(ADMIN, COMMENT, {});

        expect(commentRepository.setHidden).toHaveBeenCalledWith(COMMENT, false, { action: "restore", by: ADMIN._id, byName: "Admin An" });
        expect(contentRepository.settleReportsOfTarget).not.toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "restoreComment" }));
        expect(result).toMatchObject({ message: "Comment restored", hidden: false });
    });

    it("409 when it is already in that state, 404 for a bad or missing id, 400 for a bad note", async () => {
        commentRepository.findById.mockResolvedValue(stored({ hidden: true }));
        await expect(service.hide(ADMIN, COMMENT)).rejects.toMatchObject({ status: 409 });
        commentRepository.findById.mockResolvedValue(stored());
        await expect(service.restore(ADMIN, COMMENT)).rejects.toMatchObject({ status: 409 });
        await expect(service.hide(ADMIN, "nope")).rejects.toMatchObject({ status: 404 });
        commentRepository.findById.mockResolvedValue(null);
        await expect(service.hide(ADMIN, COMMENT)).rejects.toMatchObject({ status: 404 });
        await expect(service.hide(ADMIN, COMMENT, { note: 5 })).rejects.toMatchObject({ status: 400 });
        await expect(service.hide(ADMIN, COMMENT, { note: "x".repeat(301) })).rejects.toMatchObject({ status: 400 });
        expect(commentRepository.setHidden).not.toHaveBeenCalled();
    });
});

describe("hideFromReport", () => {
    it("hides the comment of a rejected report, once", async () => {
        commentRepository.findById.mockResolvedValueOnce(stored()).mockResolvedValueOnce(stored({ hidden: true }));

        expect(await service.hideFromReport(ADMIN, COMMENT)).toBe(true);
        expect(await service.hideFromReport(ADMIN, COMMENT)).toBe(false);
        expect(commentRepository.setHidden).toHaveBeenCalledTimes(1);
    });
});

describe("activity log (COMMUNITY-009)", () => {
    it("accepts the actions the moderation writes, so the entries are really stored", async () => {
        const { LOG_ACTIONS } = await import("../../../src/models/ActivityLog.js");

        expect(LOG_ACTIONS).toEqual(expect.arrayContaining(["hideComment", "restoreComment"]));
    });
});
