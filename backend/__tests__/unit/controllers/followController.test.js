import { beforeEach, describe, expect, it, vi } from "vitest";
import { callController, mockReq } from "../../helpers/http.js";

vi.mock("../../../src/services/tripVisibilityService.js", () => ({ default: { listUserPosts: vi.fn() } }));
vi.mock("../../../src/services/followService.js", () => ({ default: { getProfile: vi.fn(), follow: vi.fn(), unfollow: vi.fn(), searchUsers: vi.fn(), listFollows: vi.fn() } }));

const { default: followService } = await import("../../../src/services/followService.js");
const { default: tripVisibilityService } = await import("../../../src/services/tripVisibilityService.js");
const { default: followController } = await import("../../../src/controllers/followController.js");

const user = { _id: "me" };
beforeEach(() => vi.resetAllMocks());

describe.each([["getProfile"], ["follow"], ["unfollow"]])("followController.%s", (name) => {
    it("passes the signed-in user and the :id param, and answers 200", async () => {
        followService[name].mockResolvedValue({ ok: true });

        const { res } = await callController(followController[name], mockReq({ user, params: { id: "other" }, body: { followerId: "evil" } }));

        expect(followService[name]).toHaveBeenCalledWith(user, "other");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ ok: true });
    });

    it("hands service errors to next()", async () => {
        const error = new Error("boom");
        followService[name].mockRejectedValue(error);

        const { err } = await callController(followController[name], mockReq({ user, params: { id: "x" } }));

        expect(err).toBe(error);
    });
});

describe("followController.search", () => {
    it("passes the signed-in user and the query string, and answers 200", async () => {
        followService.searchUsers.mockResolvedValue({ items: [] });

        const { res } = await callController(followController.search, mockReq({ user, query: { q: "lan", page: "2" } }));

        expect(followService.searchUsers).toHaveBeenCalledWith(user, { q: "lan", page: "2" });
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ items: [] });
    });

    it("hands service errors to next()", async () => {
        const error = new Error("boom");
        followService.searchUsers.mockRejectedValue(error);

        const { err } = await callController(followController.search, mockReq({ user, query: {} }));

        expect(err).toBe(error);
    });
});

describe.each([["followers"], ["following"]])("followController.%s", (name) => {
    it("passes the caller, the :id, the direction and the query, and answers 200", async () => {
        followService.listFollows.mockResolvedValue({ items: [] });

        const { res } = await callController(followController[name], mockReq({ user, params: { id: "other" }, query: { page: "2" } }));

        expect(followService.listFollows).toHaveBeenCalledWith(user, "other", name, { page: "2" });
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ items: [] });
    });

    it("hands service errors to next()", async () => {
        const error = new Error("boom");
        followService.listFollows.mockRejectedValue(error);

        const { err } = await callController(followController[name], mockReq({ user, params: { id: "x" } }));

        expect(err).toBe(error);
    });
});

describe("followController.posts", () => {
    it("passes the caller, the :id and the query, never caches, and answers 200", async () => {
        tripVisibilityService.listUserPosts.mockResolvedValue({ items: [] });

        const { res } = await callController(followController.posts, mockReq({ user, params: { id: "other" }, query: { page: "2" } }));

        expect(tripVisibilityService.listUserPosts).toHaveBeenCalledWith(user, "other", { page: "2" });
        expect(res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ items: [] });
    });

    it("hands service errors to next()", async () => {
        const error = new Error("boom");
        tripVisibilityService.listUserPosts.mockRejectedValue(error);

        const { err } = await callController(followController.posts, mockReq({ user, params: { id: "x" } }));

        expect(err).toBe(error);
    });
});
