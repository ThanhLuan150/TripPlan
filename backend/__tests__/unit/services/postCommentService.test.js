import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/postCommentRepository.js", () => ({
    default: {
        create: vi.fn(), findById: vi.fn(), listByTrip: vi.fn(), listReplies: vi.fn(), countTopByTrip: vi.fn(), countReplies: vi.fn(), repliesCounts: vi.fn(),
        countByTrip: vi.fn(), countByTrips: vi.fn(), updateContent: vi.fn(), recentWriterIds: vi.fn(), setReaction: vi.fn(), removeLike: vi.fn(), deleteById: vi.fn(), replyIds: vi.fn(),
    },
}));
vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findPublicById: vi.fn() } }));
vi.mock("../../../src/repositories/followRepository.js", () => ({ default: { exists: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({
    default: { findCardsByIds: vi.fn(), findById: vi.fn(), findActiveByUsernames: vi.fn(), findMentionable: vi.fn(), findMentionableByIds: vi.fn() },
}));
vi.mock("../../../src/repositories/contentRepository.js", () => ({ default: { reportExists: vi.fn(), createReport: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: repo } = await import("../../../src/repositories/postCommentRepository.js");
const { default: tripPlanRepository } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: followRepository } = await import("../../../src/repositories/followRepository.js");
const { default: userRepository } = await import("../../../src/repositories/userRepository.js");
const { default: contentRepository } = await import("../../../src/repositories/contentRepository.js");
const { default: activityLogService } = await import("../../../src/services/activityLogService.js");
vi.mock("../../../src/services/activityNotificationService.js", () => ({ default: { commentAdded: vi.fn(), commentEdited: vi.fn(), commentLiked: vi.fn(), commentsRemoved: vi.fn() } }));
const { default: activityNotificationService } = await import("../../../src/services/activityNotificationService.js");
const { default: service } = await import("../../../src/services/postCommentService.js");

const POST = "64b0000000000000000000a1";
const AUTHOR = "64b000000000000000000001"; // owner of the post
const WRITER = "64b000000000000000000002";
const OTHER = "64b000000000000000000003";
const COMMENT = "64b0000000000000000000c1";
const comment = (extra = {}) => ({ _id: COMMENT, tripId: POST, userId: WRITER, content: "Hay quá", createdAt: new Date(0), ...extra });

beforeEach(() => {
    vi.resetAllMocks();
    repo.replyIds.mockResolvedValue([]);
    tripPlanRepository.findPublicById.mockResolvedValue({ _id: POST, userId: AUTHOR, nameTrip: "Da Lat" });
    userRepository.findCardsByIds.mockResolvedValue([{ _id: WRITER, fullname: "Lan Anh", image: "i.png" }]);
    repo.countByTrip.mockResolvedValue(1);
    repo.countTopByTrip.mockResolvedValue(1);
    repo.repliesCounts.mockResolvedValue({});
    userRepository.findActiveByUsernames.mockResolvedValue([]);
});

describe("list", () => {
    it("pages the comments with the writer's public card and never the raw user id", async () => {
        repo.listByTrip.mockResolvedValue([comment()]);

        const result = await service.list(null, POST, { page: "2", limit: "500" });

        expect(repo.listByTrip).toHaveBeenCalledWith(POST, 50, 50, "oldest");
        expect(result).toMatchObject({ page: 2, limit: 50, total: 1 });
        expect(result).toMatchObject({ commentsCount: 1 });
        expect(result.items[0]).toEqual({
            _id: COMMENT, parentId: null, content: "Hay quá", createdAt: new Date(0), editedAt: null, author: { id: WRITER, fullname: "Lan Anh", image: "i.png" },
            likesCount: 0, liked: false, reaction: null, reactions: {}, repliesCount: 0, canEdit: false, canReport: false, canDelete: false, hidden: false, mentions: [],
        });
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

        expect(repo.create).toHaveBeenCalledWith(POST, WRITER, "Hay quá", null, []);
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

describe("Facebook-style comments", () => {
    const writer = { _id: WRITER, role: "user" };

    it("sorts by the chosen order and ignores an unknown one", async () => {
        repo.listByTrip.mockResolvedValue([]);

        await service.list(null, POST, { sort: "relevant" });
        await service.list(null, POST, { sort: "newest" });
        await service.list(null, POST, { sort: "random" });

        expect(repo.listByTrip.mock.calls.map((call) => call[3])).toEqual(["relevant", "newest", "oldest"]);
    });

    it("shows likes, the replies count, the edited time and what the viewer may do", async () => {
        const editedAt = new Date(5);
        repo.listByTrip.mockResolvedValue([comment({ likedBy: [OTHER], likesCount: 2, editedAt })]);
        repo.repliesCounts.mockResolvedValue({ [COMMENT]: 3 });

        const [item] = (await service.list({ _id: OTHER, role: "user" }, POST)).items;

        expect(item).toMatchObject({ likesCount: 2, liked: true, repliesCount: 3, editedAt, canEdit: false, canDelete: false });
        expect((await service.list(writer, POST)).items[0]).toMatchObject({ liked: false, canEdit: true, canDelete: true });
    });

    it("lists the replies of a comment of this post, oldest first", async () => {
        repo.findById.mockResolvedValue(comment());
        repo.listReplies.mockResolvedValue([comment({ _id: "64b0000000000000000000c2", parentId: COMMENT })]);
        repo.countReplies.mockResolvedValue(1);

        const result = await service.listReplies(null, POST, COMMENT, { page: "1", limit: "5" });

        expect(repo.listReplies).toHaveBeenCalledWith(COMMENT, 0, 5);
        expect(result).toMatchObject({ total: 1, items: [{ parentId: COMMENT }] });
    });

    it("replies to a comment, and a reply to a reply goes under the same comment", async () => {
        repo.findById.mockResolvedValueOnce(comment()).mockResolvedValueOnce(comment({ _id: "64b0000000000000000000c2", parentId: COMMENT }));
        repo.create.mockResolvedValue(comment({ userId: WRITER, parentId: COMMENT }));

        const first = await service.add(writer, POST, { content: "Đồng ý", parentId: COMMENT });
        await service.add(writer, POST, { content: "Ok", parentId: "64b0000000000000000000c2" });

        expect(repo.create).toHaveBeenNthCalledWith(1, POST, WRITER, "Đồng ý", COMMENT, []);
        expect(repo.create).toHaveBeenNthCalledWith(2, POST, WRITER, "Ok", COMMENT, []);
        expect(first.message).toBe("Reply added");
    });

    it("cannot reply to a comment that is missing or of another post", async () => {
        repo.findById.mockResolvedValue(comment({ tripId: "64b0000000000000000000b2" }));

        await expect(service.add(writer, POST, { content: "x", parentId: COMMENT })).rejects.toMatchObject({ status: 404 });
        expect(repo.create).not.toHaveBeenCalled();
    });

    it("only the writer edits a comment, with the same rules as a new one", async () => {
        repo.findById.mockResolvedValue(comment());
        repo.updateContent.mockResolvedValue(comment({ content: "Mới", editedAt: new Date(9) }));

        const result = await service.edit(writer, POST, COMMENT, { content: "  Mới " });

        expect(repo.updateContent).toHaveBeenCalledWith(COMMENT, "Mới", []);
        expect(result).toMatchObject({ message: "Comment updated", item: { content: "Mới", canEdit: true } });
        await expect(service.edit({ _id: AUTHOR, role: "user" }, POST, COMMENT, { content: "x" })).rejects.toMatchObject({ status: 403 });
        await expect(service.edit({ _id: OTHER, role: "admin" }, POST, COMMENT, { content: "x" })).rejects.toMatchObject({ status: 403 });
        await expect(service.edit(writer, POST, COMMENT, { content: " " })).rejects.toMatchObject({ status: 400 });
        expect(repo.updateContent).toHaveBeenCalledTimes(1);
    });

    it("answers an edit even when the store returns nothing", async () => {
        repo.findById.mockResolvedValue(comment());
        repo.updateContent.mockResolvedValue(null);

        expect((await service.edit(writer, POST, COMMENT, { content: "Mới" })).item).toMatchObject({ content: "Mới" });
    });

    it("likes and unlikes a comment (idempotent) and answers the count", async () => {
        repo.findById.mockResolvedValueOnce(comment()).mockResolvedValueOnce(comment({ likesCount: 1 })).mockResolvedValueOnce(comment()).mockResolvedValueOnce(comment({ likesCount: 0 }));

        expect(await service.like({ _id: OTHER }, POST, COMMENT)).toMatchObject({ message: "Liked", liked: true, likesCount: 1 });
        expect(await service.unlike({ _id: OTHER }, POST, COMMENT)).toMatchObject({ message: "Unliked", liked: false, likesCount: 0, reaction: null });
        expect(repo.setReaction).toHaveBeenCalledWith(COMMENT, OTHER, "like");
        expect(repo.removeLike).toHaveBeenCalledWith(COMMENT, OTHER);
    });

    it("reacts with a type, counts every type and shows the viewer's own; a type that does not exist is a 400", async () => {
        repo.findById.mockResolvedValue(comment({ likesCount: 3, likedBy: [OTHER, AUTHOR, "64b0000000000000000000ff"], reactions: [{ userId: OTHER, type: "love" }, { userId: AUTHOR, type: "love" }] }));

        const answer = await service.like({ _id: OTHER }, POST, COMMENT, { type: "love" });

        expect(repo.setReaction).toHaveBeenCalledWith(COMMENT, OTHER, "love");
        expect(answer).toMatchObject({ liked: true, reaction: "love", reactions: { love: 2, like: 1 } });
        await expect(service.like({ _id: OTHER }, POST, COMMENT, { type: "boo" })).rejects.toMatchObject({ status: 400 });
        await expect(service.like({ _id: OTHER }, POST, COMMENT, { type: 5 })).rejects.toMatchObject({ status: 400 });
        await service.like({ _id: OTHER }, POST, COMMENT, { type: null });
        expect(repo.setReaction).toHaveBeenLastCalledWith(COMMENT, OTHER, "like");
    });

    it("a like made before reactions existed is a plain like of its owner", async () => {
        repo.findById.mockResolvedValue(comment({ likesCount: 1, likedBy: [OTHER] }));

        expect(await service.like({ _id: OTHER }, POST, COMMENT)).toMatchObject({ reaction: "like", reactions: { like: 1 } });
    });

    it("a comment cannot be liked on a post the viewer may not read, nor a missing comment", async () => {
        repo.findById.mockResolvedValue(null);
        await expect(service.like({ _id: OTHER }, POST, COMMENT)).rejects.toMatchObject({ status: 404 });

        tripPlanRepository.findPublicById.mockResolvedValue({ _id: POST, userId: AUTHOR, postAudience: "followers" });
        followRepository.exists.mockResolvedValue(false);
        await expect(service.like({ _id: OTHER }, POST, COMMENT)).rejects.toMatchObject({ status: 404 });
        await expect(service.list(null, POST)).rejects.toMatchObject({ status: 404 });
        expect(repo.setReaction).not.toHaveBeenCalled();
    });

    it("a follower reads and comments on a followers-only post", async () => {
        tripPlanRepository.findPublicById.mockResolvedValue({ _id: POST, userId: AUTHOR, postAudience: "followers" });
        followRepository.exists.mockResolvedValue(true);
        repo.listByTrip.mockResolvedValue([]);

        await expect(service.list({ _id: OTHER, role: "user" }, POST)).resolves.toMatchObject({ total: 1 });
    });

    it("removing a comment removes its replies too (the repository does it)", async () => {
        repo.findById.mockResolvedValue(comment());

        await service.remove(writer, POST, COMMENT);

        expect(repo.deleteById).toHaveBeenCalledWith(COMMENT);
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

describe("activity notification (COMMUNITY-010)", () => {
    it("a new comment is announced with the comment it answers (none for a comment of the post)", async () => {
        repo.create.mockResolvedValue(comment({ userId: WRITER }));
        repo.countByTrip.mockResolvedValue(1);
        await service.add({ _id: WRITER, role: "user" }, POST, { content: "Hay" });
        expect(activityNotificationService.commentAdded).toHaveBeenLastCalledWith({ _id: WRITER, role: "user" }, expect.objectContaining({ _id: POST }), expect.objectContaining({ _id: COMMENT }), null);

        repo.findById.mockResolvedValue(comment({ _id: "64b0000000000000000000c2", parentId: "64b0000000000000000000c0" }));
        await service.add({ _id: WRITER, role: "user" }, POST, { content: "Hay", parentId: "64b0000000000000000000c2" });
        const [, , , replied] = activityNotificationService.commentAdded.mock.calls.at(-1);
        expect(replied).toMatchObject({ _id: "64b0000000000000000000c2" });
    });

    it("a rejected comment announces nothing", async () => {
        await expect(service.add({ _id: WRITER }, POST, { content: " " })).rejects.toMatchObject({ status: 400 });
        expect(activityNotificationService.commentAdded).not.toHaveBeenCalled();
    });

    it("a reaction to a comment is announced, removing it is not", async () => {
        repo.findById.mockResolvedValue(comment());
        await service.like({ _id: OTHER }, POST, COMMENT, { type: "love" });
        expect(activityNotificationService.commentLiked).toHaveBeenCalledWith({ _id: OTHER }, expect.objectContaining({ _id: POST }), expect.objectContaining({ _id: COMMENT }), "love");
        activityNotificationService.commentLiked.mockClear();
        await service.unlike({ _id: OTHER }, POST, COMMENT);
        expect(activityNotificationService.commentLiked).not.toHaveBeenCalled();
    });

    it("removing a comment removes the notifications of it and of its replies", async () => {
        repo.findById.mockResolvedValue(comment());
        repo.replyIds.mockResolvedValue(["r1", "r2"]);
        await service.remove({ _id: WRITER, role: "user" }, POST, COMMENT);
        expect(activityNotificationService.commentsRemoved).toHaveBeenCalledWith([COMMENT, "r1", "r2"]);

        activityNotificationService.commentsRemoved.mockClear();
        repo.findById.mockResolvedValue(comment({ parentId: "64b0000000000000000000c0" }));
        await service.remove({ _id: WRITER, role: "user" }, POST, COMMENT);
        expect(repo.replyIds).toHaveBeenCalledTimes(1);
        expect(activityNotificationService.commentsRemoved).toHaveBeenCalledWith([COMMENT]);
    });
});

describe("activity notification of an edit (COMMUNITY-010)", () => {
    it("announces the new text of an edited comment, and nothing when the edit is refused", async () => {
        repo.findById.mockResolvedValue(comment());
        repo.updateContent.mockResolvedValue(comment({ content: "Hỏi @minh_tran" }));
        await service.edit({ _id: WRITER }, POST, COMMENT, { content: "Hỏi @minh_tran" });
        expect(activityNotificationService.commentEdited).toHaveBeenCalledWith({ _id: WRITER }, expect.objectContaining({ _id: POST }), expect.objectContaining({ content: "Hỏi @minh_tran" }));

        activityNotificationService.commentEdited.mockClear();
        await expect(service.edit({ _id: OTHER }, POST, COMMENT, { content: "x" })).rejects.toMatchObject({ status: 403 });
        await expect(service.edit({ _id: WRITER }, POST, COMMENT, { content: " " })).rejects.toMatchObject({ status: 400 });
        expect(activityNotificationService.commentEdited).not.toHaveBeenCalled();
    });
});

describe("mentions, hidden comments and reports (COMMUNITY-009)", () => {
    const writer = { _id: WRITER, role: "user", username: "lan" };
    const stranger = { _id: OTHER, role: "user", username: "minh" };
    const admin = { _id: "64b000000000000000000009", role: "admin" };

    it("stores only the valid mentions of a new comment and shows them to the clients", async () => {
        userRepository.findActiveByUsernames.mockResolvedValue([{ _id: OTHER, username: "minh_tran", isActive: "active" }]);
        repo.create.mockResolvedValue(comment({ content: "Hi @minh_tran @ghost", mentions: [{ userId: OTHER, username: "minh_tran" }] }));

        const { item } = await service.add(writer, POST, { content: "Hi @minh_tran @ghost" });

        expect(repo.create).toHaveBeenCalledWith(POST, WRITER, "Hi @minh_tran @ghost", null, [{ userId: OTHER, username: "minh_tran" }]);
        expect(item.mentions).toEqual([{ id: OTHER, username: "minh_tran" }]);
    });

    it("keeps the mentions up to date when the writer edits the comment", async () => {
        repo.findById.mockResolvedValue(comment());
        userRepository.findActiveByUsernames.mockResolvedValue([{ _id: OTHER, username: "minh_tran", isActive: "active" }]);
        repo.updateContent.mockResolvedValue(comment({ content: "@minh_tran" }));

        await service.edit(writer, POST, COMMENT, { content: "@minh_tran" });

        expect(repo.updateContent).toHaveBeenCalledWith(COMMENT, "@minh_tran", [{ userId: OTHER, username: "minh_tran" }]);
    });

    it("hides the text of a hidden comment from everybody but admins, and offers no edit / report", async () => {
        repo.listByTrip.mockResolvedValue([comment({ hidden: true, content: "bad", mentions: [{ userId: OTHER, username: "minh" }] })]);

        const [asWriter] = (await service.list(writer, POST)).items;
        const [asAdmin] = (await service.list(admin, POST)).items;

        expect(asWriter).toMatchObject({ hidden: true, content: "", mentions: [], canEdit: false, canReport: false });
        expect(asAdmin).toMatchObject({ hidden: true, content: "bad" });
    });

    it("cannot reply to or edit a hidden comment", async () => {
        repo.findById.mockResolvedValue(comment({ hidden: true }));

        await expect(service.add(stranger, POST, { content: "x", parentId: COMMENT })).rejects.toMatchObject({ status: 400 });
        await expect(service.edit(writer, POST, COMMENT, { content: "x" })).rejects.toMatchObject({ status: 403 });
        expect(repo.create).not.toHaveBeenCalled();
        expect(repo.updateContent).not.toHaveBeenCalled();
    });

    it("canReport is true for another signed-in user, false for the writer and for visitors", async () => {
        repo.listByTrip.mockResolvedValue([comment()]);
        const can = async (viewer) => (await service.list(viewer, POST)).items[0].canReport;

        expect(await can(stranger)).toBe(true);
        expect(await can(writer)).toBe(false);
        expect(await can(null)).toBe(false);
    });

    describe("report", () => {
        beforeEach(() => {
            repo.findById.mockResolvedValue(comment());
            contentRepository.reportExists.mockResolvedValue(false);
            userRepository.findById.mockResolvedValue({ _id: WRITER, username: "lan" });
        });

        it("files a report of type comment with the reason and the reporter, and answers nothing about them", async () => {
            const result = await service.report(stranger, POST, COMMENT, { reason: "spam" });

            expect(contentRepository.createReport).toHaveBeenCalledWith({
                type: "comment", reason: "spam", content: "Da Lat: Hay quá", authorName: "lan", reporterId: OTHER, targetId: COMMENT,
            });
            expect(result).toEqual({ message: "Report sent successfully" });
        });

        it("needs a known reason, and a description for \"other\"", async () => {
            await expect(service.report(stranger, POST, COMMENT, { reason: "boring" })).rejects.toMatchObject({ status: 400 });
            await expect(service.report(stranger, POST, COMMENT, { reason: "other" })).rejects.toMatchObject({ status: 400 });
            await service.report(stranger, POST, COMMENT, { reason: "other", description: " rude " });

            expect(contentRepository.createReport).toHaveBeenCalledWith(expect.objectContaining({ details: "rude" }));
        });

        it("refuses your own comment (400), a hidden one (400) and a second report (409, also on the unique index)", async () => {
            await expect(service.report(writer, POST, COMMENT, { reason: "spam" })).rejects.toMatchObject({ status: 400 });

            repo.findById.mockResolvedValueOnce(comment({ hidden: true }));
            await expect(service.report(stranger, POST, COMMENT, { reason: "spam" })).rejects.toMatchObject({ status: 400 });

            contentRepository.reportExists.mockResolvedValue(true);
            await expect(service.report(stranger, POST, COMMENT, { reason: "spam" })).rejects.toMatchObject({ status: 409 });

            contentRepository.reportExists.mockResolvedValue(false);
            contentRepository.createReport.mockRejectedValue({ code: 11000 });
            await expect(service.report(stranger, POST, COMMENT, { reason: "spam" })).rejects.toMatchObject({ status: 409 });
        });

        it("404 for a comment of another post", async () => {
            repo.findById.mockResolvedValue(comment({ tripId: "64b0000000000000000000b2" }));

            await expect(service.report(stranger, POST, COMMENT, { reason: "spam" })).rejects.toMatchObject({ status: 404 });
            expect(contentRepository.createReport).not.toHaveBeenCalled();
        });
    });

    it("mentionSuggestions asks the mention service for the post the caller may read", async () => {
        userRepository.findMentionable.mockResolvedValue([{ _id: OTHER, username: "minh_tran", fullname: "Minh", image: "m.png" }]);

        const result = await service.mentionSuggestions(writer, POST, { q: "@min" });

        expect(userRepository.findMentionable).toHaveBeenCalledWith("min", 9);
        expect(result.items).toEqual([{ id: OTHER, username: "minh_tran", fullname: "Minh", image: "m.png" }]);
    });
});
