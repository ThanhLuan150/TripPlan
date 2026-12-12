import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/notificationRepository.js", () => ({ default: { createOnce: vi.fn(), removeByComments: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), findActiveByUsernames: vi.fn() } }));
vi.mock("../../../src/services/postAccessService.js", () => ({ default: { canView: vi.fn() } }));

const { default: notificationRepository } = await import("../../../src/repositories/notificationRepository.js");
const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: postAccessService } = await import("../../../src/services/postAccessService.js");
const { default: service, extractMentions, PREFERENCE_OF } = await import("../../../src/services/activityNotificationService.js");

const ACTOR = { _id: "64b000000000000000000001", username: "actor" };
const OWNER = "64b000000000000000000002";
const OTHER = "64b000000000000000000003";
const POST = { _id: "64b0000000000000000000a1", userId: OWNER, nameTrip: "Da Lat" };
const COMMENT = { _id: "64b0000000000000000000c1", userId: ACTOR._id, content: "Hay quá @minh_tran ơi" };
const account = (id, extra = {}) => ({ _id: id, username: `u${id.slice(-2)}`, isActive: "active", ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    notificationRepository.createOnce.mockResolvedValue(true);
    userRepository.findById.mockImplementation(async (id) => account(String(id)));
    userRepository.findActiveByUsernames.mockResolvedValue([]);
    postAccessService.canView.mockResolvedValue(true);
});

describe("extractMentions", () => {
    it("finds lowercase usernames written as @name, without repeats", () => {
        expect(extractMentions("hi @Minh_Tran and @minh_tran, also (@lan.anh) @a-b-c")).toEqual(["minh_tran", "lan.anh", "a-b-c"]);
    });

    it("ignores emails, too short names, an empty text and non text", () => {
        expect(extractMentions("mail me at a@example.com or @ab or @")).toEqual([]);
        expect(extractMentions("")).toEqual([]);
        expect(extractMentions(undefined)).toEqual([]);
        expect(extractMentions(42)).toEqual([]);
    });

    it("drops the trailing punctuation of a name and caps the number of mentions", () => {
        expect(extractMentions("thanks @lan_anh.")).toEqual(["lan_anh"]);
        const many = Array.from({ length: 25 }, (_, i) => `@user${i}x`).join(" ");
        expect(extractMentions(many)).toHaveLength(10);
    });
});

describe("notify", () => {
    it("never notifies the person who did the action", async () => {
        expect(await service.postLiked(ACTOR, { ...POST, userId: ACTOR._id })).toBe(false);
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });

    it("skips a recipient that is missing or not active", async () => {
        userRepository.findById.mockResolvedValueOnce(null);
        expect(await service.postLiked(ACTOR, POST)).toBe(false);
        userRepository.findById.mockResolvedValueOnce(account(OWNER, { isActive: "suspended" }));
        expect(await service.postLiked(ACTOR, POST)).toBe(false);
        expect(await service.notify({ type: "post_like", actor: ACTOR, recipient: undefined })).toBe(false);
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();
    });

    it("skips a kind of notification the recipient turned off, and only that one", async () => {
        userRepository.findById.mockResolvedValue(account(OWNER, { notificationPreferences: { likes: false } }));
        expect(await service.postLiked(ACTOR, POST)).toBe(false);
        expect(await service.postSaved(ACTOR, POST)).toBe(true);
        expect(notificationRepository.createOnce).toHaveBeenCalledTimes(1);
    });

    it("maps every notification type to a preference", () => {
        expect(PREFERENCE_OF).toEqual({
            post_like: "likes",
            post_comment: "comments",
            comment_reply: "replies",
            new_follower: "follows",
            mention: "mentions",
            comment_like: "interactions",
            post_save: "interactions",
        });
    });

    it("does not let a storage failure escape", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        notificationRepository.createOnce.mockRejectedValue(new Error("db down"));
        expect(await service.postLiked(ACTOR, POST)).toBe(false);
        expect(spy).toHaveBeenCalledWith(expect.stringContaining("db down"));
        spy.mockRestore();
    });

    it("returns false when the same notification already exists", async () => {
        notificationRepository.createOnce.mockResolvedValue(false);
        expect(await service.postLiked(ACTOR, POST)).toBe(false);
    });
});

describe("one function per event", () => {
    it("post like: one per actor and post, with the reaction", async () => {
        expect(await service.postLiked(ACTOR, POST, "love")).toBe(true);
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: OWNER,
                type: "post_like",
                actorId: ACTOR._id,
                tripId: POST._id,
                dedupeKey: `post_like:${POST._id}:${ACTOR._id}`,
                data: { postTitle: "Da Lat", reaction: "love" },
            }),
        );
    });

    it("post save", async () => {
        await service.postSaved(ACTOR, POST);
        expect(notificationRepository.createOnce).toHaveBeenCalledWith(expect.objectContaining({ type: "post_save", dedupeKey: `post_save:${POST._id}:${ACTOR._id}` }));
    });

    it("follow: the followed account is the recipient and there is no post", async () => {
        const target = account(OTHER);
        await service.followed(ACTOR, target);
        const call = notificationRepository.createOnce.mock.calls[0][0];
        expect(call).toMatchObject({ userId: OTHER, type: "new_follower", actorId: ACTOR._id, dedupeKey: `new_follower:${OTHER}:${ACTOR._id}` });
        expect(call.tripId).toBeUndefined();
        expect(userRepository.findById).not.toHaveBeenCalled();
    });

    it("comment like: the writer of the comment is told, with the start of the comment", async () => {
        const comment = { _id: COMMENT._id, userId: OTHER, content: "x".repeat(300) };
        await service.commentLiked(ACTOR, POST, comment, "haha");
        const call = notificationRepository.createOnce.mock.calls[0][0];
        expect(call).toMatchObject({ userId: OTHER, type: "comment_like", commentId: COMMENT._id, dedupeKey: `comment_like:${COMMENT._id}:${ACTOR._id}` });
        expect(call.data.reaction).toBe("haha");
        expect(call.data.snippet).toHaveLength(100);
        expect(call.data.snippet.endsWith("…")).toBe(true);
    });
});

describe("commentAdded", () => {
    const types = () => notificationRepository.createOnce.mock.calls.map(([row]) => `${row.type}:${row.userId}`);

    it("a comment on a post tells the owner", async () => {
        expect(await service.commentAdded(ACTOR, POST, { ...COMMENT, content: "đẹp quá" })).toBe(1);
        expect(types()).toEqual([`post_comment:${OWNER}`]);
        expect(notificationRepository.createOnce.mock.calls[0][0].dedupeKey).toBe(`post_comment:${COMMENT._id}:${OWNER}`);
    });

    it("a reply tells the writer of the answered comment and the owner", async () => {
        await service.commentAdded(ACTOR, POST, { ...COMMENT, content: "ok" }, { _id: "p1", userId: OTHER });
        expect(types().sort()).toEqual([`comment_reply:${OTHER}`, `post_comment:${OWNER}`].sort());
    });

    it("a mention tells the mentioned person, once, with the most specific type", async () => {
        // the mentioned account is also the writer of the answered comment AND the owner of the post
        userRepository.findActiveByUsernames.mockResolvedValue([account(OWNER, { username: "minh_tran" })]);
        await service.commentAdded(ACTOR, POST, COMMENT, { _id: "p1", userId: OWNER });
        expect(types()).toEqual([`mention:${OWNER}`]);
        expect(userRepository.findActiveByUsernames).toHaveBeenCalledWith(["minh_tran"]);
    });

    it("does not tell yourself, and a mentioned account that cannot read the post is not told", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([account(ACTOR._id), account(OTHER)]);
        postAccessService.canView.mockImplementation(async (post, viewer) => String(viewer._id) !== OTHER);
        await service.commentAdded(ACTOR, POST, COMMENT, { _id: "p1", userId: ACTOR._id });
        expect(types()).toEqual([`post_comment:${OWNER}`]);
    });

    it("a mention of an account with mentions turned off creates nothing for it", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([account(OTHER, { notificationPreferences: { mentions: false } })]);
        await service.commentAdded(ACTOR, POST, COMMENT);
        expect(types()).toEqual([`post_comment:${OWNER}`]);
    });

    it("never throws", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        userRepository.findActiveByUsernames.mockRejectedValue(new Error("boom"));
        expect(await service.commentAdded(ACTOR, POST, COMMENT)).toBe(0);
        spy.mockRestore();
    });
});

describe("commentsRemoved", () => {
    it("removes the notifications of the comments, and never throws", async () => {
        await service.commentsRemoved(["c1", "c2"]);
        expect(notificationRepository.removeByComments).toHaveBeenCalledWith(["c1", "c2"]);
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        notificationRepository.removeByComments.mockRejectedValue(new Error("x"));
        await expect(service.commentsRemoved(["c1"])).resolves.toBeUndefined();
        spy.mockRestore();
    });
});

describe("commentEdited", () => {
    const types = () => notificationRepository.createOnce.mock.calls.map(([row]) => `${row.type}:${row.userId}:${row.dedupeKey}`);

    it("notifies a mention added by the edit, with the same key the first notification would have, and nothing else", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([account(OTHER)]);
        expect(await service.commentEdited(ACTOR, POST, COMMENT)).toBe(1);
        expect(types()).toEqual([`mention:${OTHER}:mention:${COMMENT._id}:${OTHER}`]);
    });

    it("does not repeat a mention that was already notified (the key already exists)", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([account(OTHER)]);
        notificationRepository.createOnce.mockResolvedValue(false);
        expect(await service.commentEdited(ACTOR, POST, COMMENT)).toBe(0);
    });

    it("skips yourself, readers who cannot see the post and an edit without mentions; never throws", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([account(ACTOR._id), account(OTHER)]);
        postAccessService.canView.mockImplementation(async (_post, viewer) => String(viewer._id) !== OTHER);
        expect(await service.commentEdited(ACTOR, POST, COMMENT)).toBe(0);
        expect(notificationRepository.createOnce).not.toHaveBeenCalled();

        expect(await service.commentEdited(ACTOR, POST, { ...COMMENT, content: "không nhắc ai" })).toBe(0);
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        userRepository.findActiveByUsernames.mockRejectedValue(new Error("boom"));
        expect(await service.commentEdited(ACTOR, POST, COMMENT)).toBe(0);
        spy.mockRestore();
    });
});

describe("extractMentions on hostile input", () => {
    it("is fast on a very long run of '-' or '.' and strips only the end of a name", () => {
        const started = Date.now();
        expect(extractMentions(`@abc${"-".repeat(100000)}`)).toEqual(["abc"]);
        expect(extractMentions(`@abc${".-".repeat(50000)}x`)).toHaveLength(1);
        expect(Date.now() - started).toBeLessThan(500);
        expect(extractMentions("@a-b.c-.-")).toEqual(["a-b.c"]);
    });
});
