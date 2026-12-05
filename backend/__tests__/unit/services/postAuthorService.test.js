import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findCardsByIds: vi.fn() } }));

const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: postAuthorService } = await import("../../../src/services/postAuthorService.js");

beforeEach(() => vi.resetAllMocks());

describe("postAuthorService.decorate", () => {
    it("gives each post the name and photo of its author, and drops the owner id", async () => {
        userRepository.findCardsByIds.mockResolvedValue([
            { _id: "u1", fullname: "Lan Anh", username: "lanh", image: "https://img/1.png" },
            { _id: "u2", fullname: "", username: "minh", image: undefined },
        ]);

        const items = await postAuthorService.decorate([
            { _id: "t1", userId: "u1", nameTrip: "A" },
            { _id: "t2", userId: "u2", nameTrip: "B" },
            { _id: "t3", userId: "u1", nameTrip: "C" },
        ]);

        expect(userRepository.findCardsByIds).toHaveBeenCalledWith(["u1", "u2"]);
        expect(items[0]).toEqual({ _id: "t1", nameTrip: "A", author: { id: "u1", fullname: "Lan Anh", image: "https://img/1.png" } });
        expect(items[1].author).toEqual({ id: "u2", fullname: "minh", image: "" });
        expect(items[2].author.id).toBe("u1");
        expect(items.every((item) => !("userId" in item))).toBe(true);
    });

    it("has no author when the account is gone or the post has no owner, and asks nothing for no posts", async () => {
        userRepository.findCardsByIds.mockResolvedValue([]);
        const items = await postAuthorService.decorate([{ _id: "t1", userId: "gone" }, { _id: "t2" }]);
        expect(items.map((item) => item.author)).toEqual([null, null]);

        userRepository.findCardsByIds.mockClear();
        expect(await postAuthorService.decorate([])).toEqual([]);
        expect(userRepository.findCardsByIds).not.toHaveBeenCalled();
    });
});

describe("postAuthorService.markMine", () => {
    const items = [{ _id: "p1", author: { id: "u1" } }, { _id: "p2", author: { id: "u2" } }, { _id: "p3", author: null }];

    it("marks the posts the viewer wrote, and no post for a visitor or a post without an author", () => {
        expect(postAuthorService.markMine({ _id: "u1" }, items).map((item) => item.mine)).toEqual([true, false, false]);
        expect(postAuthorService.markMine(null, items).map((item) => item.mine)).toEqual([false, false, false]);
    });
});
