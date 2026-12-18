import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findActiveByUsernames: vi.fn(), findMentionable: vi.fn(), findMentionableByIds: vi.fn() } }));
vi.mock("../../../src/repositories/postCommentRepository.js", () => ({ default: { recentWriterIds: vi.fn() } }));
vi.mock("../../../src/repositories/followRepository.js", () => ({ default: { exists: vi.fn() } }));

const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: commentRepository } = await import("../../../src/repositories/postCommentRepository.js");
const { default: followRepository } = await import("../../../src/repositories/followRepository.js");
const { default: service } = await import("../../../src/services/commentMentionService.js");

const POST = { _id: "64b0000000000000000000a1", userId: "64b000000000000000000001" };
const ME = { _id: "64b000000000000000000002" };
const user = (id, username) => ({ _id: id, username, fullname: `Name ${username}`, image: "", isActive: "active" });

beforeEach(() => {
    vi.resetAllMocks();
});

describe("resolve", () => {
    it("keeps the active accounts that were mentioned, in the order written, and drops unknown names", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([user("u2", "minh_tran"), user("u1", "lan_anh")]);

        const result = await service.resolve(POST, "hi @lan_anh and @minh_tran and @ghost_user");

        expect(userRepository.findActiveByUsernames).toHaveBeenCalledWith(["lan_anh", "minh_tran", "ghost_user"]);
        expect(result).toEqual([{ userId: "u1", username: "lan_anh" }, { userId: "u2", username: "minh_tran" }]);
    });

    it("does not look anything up when the text has no mention", async () => {
        expect(await service.resolve(POST, "no one here, mail a@b.com")).toEqual([]);
        expect(userRepository.findActiveByUsernames).not.toHaveBeenCalled();
    });

    it("drops an account that may not read a followers-only post", async () => {
        followRepository.exists.mockResolvedValue(false);
        userRepository.findActiveByUsernames.mockResolvedValue([user("u1", "lan_anh")]);

        expect(await service.resolve({ ...POST, postAudience: "followers" }, "@lan_anh")).toEqual([]);
    });
});

describe("suggest", () => {
    it("suggests accounts whose username starts with what was typed, never the writer", async () => {
        userRepository.findMentionable.mockResolvedValue([user(ME._id, "minh_me"), user("u2", "minh_tran")]);

        const result = await service.suggest(ME, POST, "@min");

        expect(userRepository.findMentionable).toHaveBeenCalledWith("min", 9);
        expect(result).toEqual([{ id: "u2", username: "minh_tran", fullname: "Name minh_tran", image: "" }]);
    });

    it("gives at most 8 suggestions", async () => {
        userRepository.findMentionable.mockResolvedValue(Array.from({ length: 9 }, (_, i) => user(`u${i}`, `user${i}`)));

        expect(await service.suggest(ME, POST, "user")).toHaveLength(8);
    });

    it("suggests the people of the conversation when nothing is typed yet", async () => {
        commentRepository.recentWriterIds.mockResolvedValue(["u5", "64b000000000000000000001"]);
        userRepository.findMentionableByIds.mockResolvedValue([user("u5", "writer5")]);

        const result = await service.suggest(ME, POST, "");

        expect(commentRepository.recentWriterIds).toHaveBeenCalledWith(POST._id, 8);
        expect(userRepository.findMentionableByIds).toHaveBeenCalledWith(["64b000000000000000000001", "u5"].filter((id) => id.startsWith("64b")));
        expect(result.map((r) => r.username)).toEqual(["writer5"]);
    });

    it("gives nothing for a prefix that cannot be a username (no regex injection)", async () => {
        expect(await service.suggest(ME, POST, ".*")).toEqual([]);
        expect(await service.suggest(ME, POST, "a b")).toEqual([]);
        expect(await service.suggest(ME, POST, "x".repeat(31))).toEqual([]);
        expect(userRepository.findMentionable).not.toHaveBeenCalled();
    });
});
