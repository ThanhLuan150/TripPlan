import { beforeEach, describe, expect, it, vi } from "vitest";
import postAccessService, { audienceOf } from "../../../src/services/postAccessService.js";
import followRepository from "../../../src/repositories/followRepository.js";

vi.mock("../../../src/repositories/followRepository.js", () => ({ default: { exists: vi.fn(), followingIds: vi.fn() } }));

const OWNER = "64b000000000000000000001";
const FAN = "64b000000000000000000002";
const post = (postAudience) => ({ _id: "p1", userId: OWNER, postAudience });

beforeEach(() => vi.resetAllMocks());

describe("audienceOf", () => {
    it("is public when the post has no (or an unknown) audience", () => {
        expect(audienceOf(post(undefined))).toBe("public");
        expect(audienceOf(post("friends"))).toBe("public");
        expect(audienceOf(null)).toBe("public");
        expect(audienceOf(post("followers"))).toBe("followers");
    });
});

describe("canView", () => {
    it("everybody reads a public post, signed in or not", async () => {
        expect(await postAccessService.canView(post("public"), null)).toBe(true);
        expect(await postAccessService.canView(post(undefined), { _id: FAN })).toBe(true);
        expect(followRepository.exists).not.toHaveBeenCalled();
    });

    it("a visitor cannot read a followers-only or a only-me post", async () => {
        expect(await postAccessService.canView(post("followers"), null)).toBe(false);
        expect(await postAccessService.canView(post("only_me"), null)).toBe(false);
    });

    it("the owner reads every post of theirs", async () => {
        expect(await postAccessService.canView(post("only_me"), { _id: OWNER })).toBe(true);
        expect(await postAccessService.canView(post("followers"), { _id: OWNER })).toBe(true);
    });

    it("a follower reads a followers-only post, anybody else does not; nobody but the owner reads only-me", async () => {
        followRepository.exists.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

        expect(await postAccessService.canView(post("followers"), { _id: FAN })).toBe(true);
        expect(await postAccessService.canView(post("followers"), { _id: FAN })).toBe(false);
        expect(followRepository.exists).toHaveBeenCalledWith(FAN, OWNER);
        expect(await postAccessService.canView(post("only_me"), { _id: FAN })).toBe(false);
    });
});

describe("assertCanView", () => {
    it("returns the post, or the same 404 a missing post gives", async () => {
        expect(await postAccessService.assertCanView(post("public"), null)).toEqual(post("public"));
        await expect(postAccessService.assertCanView(post("only_me"), { _id: FAN })).rejects.toMatchObject({ status: 404, message: "Post not found" });
        await expect(postAccessService.assertCanView(post("only_me"), null, "Data Trip not found!")).rejects.toMatchObject({ message: "Data Trip not found!" });
    });
});

describe("accessFor / cleanAudience", () => {
    it("a visitor has no id and follows nobody; a user brings the accounts they follow", async () => {
        followRepository.followingIds.mockResolvedValue(["x"]);

        expect(await postAccessService.accessFor(null)).toEqual({ viewerId: null, followingIds: [] });
        expect(await postAccessService.accessFor({ _id: FAN })).toEqual({ viewerId: FAN, followingIds: ["x"] });
    });

    it("only the three audiences are accepted", () => {
        expect(postAccessService.cleanAudience("followers")).toBe("followers");
        expect(() => postAccessService.cleanAudience("friends")).toThrow(/audience must be one of/);
        expect(() => postAccessService.cleanAudience(undefined)).toThrow();
    });
});
