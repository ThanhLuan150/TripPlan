import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/postCommentRepository.js", () => ({
    default: { create: vi.fn(), findById: vi.fn(), listByTrip: vi.fn(), countByTrip: vi.fn(), countByTrips: vi.fn(), deleteById: vi.fn() },
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findPublicById: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: repo } = await import("../../../src/repositories/postCommentRepository.js");
const { default: tripPlanRepository } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: activityLogService } = await import("../../../src/services/activityLogService.js");
const { default: service } = await import("../../../src/services/postCommentService.js");

const POST = "64b0000000000000000000a1";
const AUTHOR = "64b000000000000000000001"; // owner of the post
const WRITER = "64b000000000000000000002";
const OTHER = "64b000000000000000000003";
const COMMENT = "64b0000000000000000000c1";
const comment = (extra = {}) => ({ _id: COMMENT, tripId: POST, userId: WRITER, content: "Hay quá", createdAt: new Date(0), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    tripPlanRepository.findPublicById.mockResolvedValue({ _id: POST, userId: AUTHOR, nameTrip: "Da Lat" });
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", image: "i.png" }]);
    repo.countByTrip.mockResolvedValue(1);
});

describe("list", () => {
    it("pages the comments with the writer's public card and never the raw user id", async () => {
        repo.listByTrip.mockResolvedValue([comment()]);

        const result = await service.list(null, POST, { page: "2", limit: "500" });

        expect(repo.listByTrip).toHaveBeenCalledWith(POST, 50, 50);
        expect(result).toMatchObject({ page: 2, limit: 50, total: 1 });
        expect(result.items[0]).toEqual({ _id: COMMENT, content: "Hay quá", createdAt: new Date(0), author: { id: WRITER, fullname: "Lan Anh", image: "i.png" }, canDelete: false });
        expect(JSON.stringify(result)).not.toContain("userId");
    });

    it("tells the writer, the owner of the post and an admin that they can delete", async () => {
        repo.listByTrip.mockResolvedValue([comment()]);
        const can = async (viewer) => (await service.list(viewer, POST)).items[0].canDelete;

        expect(await can({ _id: WRITER, role: "user" })).toBe(true);
        expect(await can({ _id: AUTHOR, role: "user" })).toBe(true);
        expect(await can({ _id: OTHER, role: "admin" })).toBe(true);
        expect(await can({ _id: OTHER, role: "user" })).toBe(false);
    });

    it("404 for a private, deleted or malformed post", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);
        await expect(service.list(null, POST)).rejects.toMatchObject({ status: 404 });
        await expect(service.list(null, "nope")).rejects.toMatchObject({ status: 404 });
    });
});

describe("add", () => {
    it("stores the trimmed text for the caller and answers the new count", async () => {
        repo.create.mockResolvedValue(comment({ userId: WRITER }));
        repo.countByTrip.mockResolvedValue(4);

        const result = await service.add({ _id: WRITER, role: "user" }, POST, { content: "  Hay quá  " });

        expect(repo.create).toHaveBeenCalledWith(POST, WRITER, "Hay quá");
        expect(result).toMatchObject({ message: "Comment added", commentsCount: 4, item: { content: "Hay quá", canDelete: true } });
    });

    it.each([[undefined], [5], [""], ["   "], ["a".repeat(501)]])("rejects %j with 400 and stores nothing", async (content) => {
        await expect(service.add({ _id: WRITER }, POST, { content })).rejects.toMatchObject({ status: 400 });
        expect(repo.create).not.toHaveBeenCalled();
    });

    it("cannot comment on a post that is not public", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue(null);
        await expect(service.add({ _id: WRITER }, POST, { content: "x" })).rejects.toMatchObject({ status: 404 });
    });
});

describe("remove", () => {
    it("the writer and the owner of the post can remove it, nobody logged", async () => {
        repo.findById.mockResolvedValue(comment());
        await service.remove({ _id: WRITER, role: "user" }, POST, COMMENT);
        await service.remove({ _id: AUTHOR, role: "user" }, POST, COMMENT);

        expect(repo.deleteById).toHaveBeenCalledTimes(2);
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it("an admin can remove it and it goes to the activity log", async () => {
        repo.findById.mockResolvedValue(comment());

        await service.remove({ _id: OTHER, role: "admin" }, POST, COMMENT);

        expect(repo.deleteById).toHaveBeenCalled();
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "removeComment", level: "warning" }));
    });

    it("anybody else gets 403 and nothing is deleted", async () => {
        repo.findById.mockResolvedValue(comment());
        await expect(service.remove({ _id: OTHER, role: "user" }, POST, COMMENT)).rejects.toMatchObject({ status: 403 });
        expect(repo.deleteById).not.toHaveBeenCalled();
    });

    it("404 for a comment that does not exist, belongs to another post or has a bad id", async () => {
        repo.findById.mockResolvedValueOnce(null).mockResolvedValueOnce(comment({ tripId: "64b0000000000000000000b2" }));
        await expect(service.remove({ _id: WRITER }, POST, COMMENT)).rejects.toMatchObject({ status: 404 });
        await expect(service.remove({ _id: WRITER }, POST, COMMENT)).rejects.toMatchObject({ status: 404 });
        await expect(service.remove({ _id: WRITER }, POST, "nope")).rejects.toMatchObject({ status: 404 });
    });
});

describe("decorate", () => {
    it("adds commentsCount to a page of cards", async () => {
        repo.countByTrips.mockResolvedValue({ [POST]: 3 });
        expect(await service.decorate([{ _id: POST }, { _id: "64b0000000000000000000b2" }])).toEqual([
            { _id: POST, commentsCount: 3 },
            { _id: "64b0000000000000000000b2", commentsCount: 0 },
        ]);
    });
});
