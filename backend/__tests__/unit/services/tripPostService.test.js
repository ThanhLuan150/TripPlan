import { beforeEach, describe, expect, it, vi } from "vitest";
import tripPostService from "../../../src/services/tripPostService.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import tripDayRepository from "../../../src/repositories/tripDayRepository.js";
import imageRepository from "../../../src/repositories/imageRepository.js";
import tripVisibilityService from "../../../src/services/tripVisibilityService.js";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { setPost: vi.fn(), setPostAudience: vi.fn() } }));
vi.mock("../../../src/repositories/imageRepository.js", () => ({ default: { findById: vi.fn() } }));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { findByTripId: vi.fn() } }));
vi.mock("../../../src/services/tripVisibilityService.js", () => ({
    default: { setVisibility: vi.fn() },
    visibilityOf: (trip) => (trip?.visibility === "public" ? "public" : "private"),
    publicUrlOf: (id, visibility) => (visibility === "public" ? `https://web/trip/${id}` : null),
}));

const TRIP = "64b0000000000000000000a1";
const OWNER = "64b000000000000000000001";
const trip = (extra = {}) => ({ _id: TRIP, userId: OWNER, nameTrip: "Da Lat", ...extra });
const PHOTO = "64b0000000000000000000f1";
const BASE = "https://api.test";

beforeEach(() => {
    vi.resetAllMocks();
    tripDayRepository.findByTripId.mockResolvedValue([{ _id: "d1" }]);
    tripPlanRepository.setPost.mockImplementation(async (id, postContent, postedAt, postImages) => trip({ visibility: "public", postContent, postedAt, postImages }));
    tripVisibilityService.setVisibility.mockResolvedValue({});
});

describe("getPost", () => {
    it("a private trip is not a post", async () => {
        expect(await tripPostService.getPost(trip())).toMatchObject({ isPosted: false, visibility: "private", content: "", postedAt: null, publicUrl: null });
    });

    it("a public trip is a post with its introduction", async () => {
        const postedAt = new Date();
        const result = await tripPostService.getPost(trip({ visibility: "public", postContent: "Hi", postedAt }));

        expect(result).toMatchObject({ isPosted: true, content: "Hi", postedAt, publicUrl: `https://web/trip/${TRIP}` });
    });
});

describe("audience of a post", () => {
    it("a post without an audience is public; the status shows the audience of a post and none for a private trip", async () => {
        expect(await tripPostService.getPost(trip({ visibility: "public" }))).toMatchObject({ audience: "public" });
        expect(await tripPostService.getPost(trip({ visibility: "public", postAudience: "followers" }))).toMatchObject({ audience: "followers" });
        expect(await tripPostService.getPost(trip())).toMatchObject({ audience: null });
    });

    it("sharing can choose the audience; leaving it out keeps the current one", async () => {
        await tripPostService.sharePost(trip(), { content: "x", audience: "only_me" });
        await tripPostService.sharePost(trip(), { content: "x" });

        expect(tripPlanRepository.setPost.mock.calls[0][4]).toBe("only_me");
        expect(tripPlanRepository.setPost.mock.calls[1][4]).toBeUndefined();
    });

    it("rejects an audience that does not exist", async () => {
        await expect(tripPostService.sharePost(trip(), { audience: "friends" })).rejects.toMatchObject({ status: 400 });
        await expect(tripPostService.setAudience(trip({ visibility: "public" }), { audience: 3 })).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.setPost).not.toHaveBeenCalled();
    });

    it("changes only the audience of a post, and a trip that is not a post cannot have one", async () => {
        tripPlanRepository.setPostAudience.mockResolvedValue(trip({ visibility: "public", postAudience: "followers" }));

        const result = await tripPostService.setAudience(trip({ visibility: "public" }), { audience: "followers" });

        expect(tripPlanRepository.setPostAudience).toHaveBeenCalledWith(TRIP, "followers");
        expect(result).toMatchObject({ message: "Post audience updated", audience: "followers" });
        await expect(tripPostService.setAudience(trip(), { audience: "followers" })).rejects.toMatchObject({ status: 400 });
    });

    it("answers with the new audience even when the update returns nothing", async () => {
        tripPlanRepository.setPostAudience.mockResolvedValue(null);

        expect(await tripPostService.setAudience(trip({ visibility: "public" }), { audience: "only_me" })).toMatchObject({ audience: "only_me" });
    });
});

describe("sharePost", () => {
    it("publishes the trip with the trimmed introduction and the date", async () => {
        const result = await tripPostService.sharePost(trip(), { content: "  Chuyến đi tuyệt vời  " });

        const [id, content, date] = tripPlanRepository.setPost.mock.calls[0];
        expect(id).toBe(TRIP);
        expect(content).toBe("Chuyến đi tuyệt vời");
        expect(date).toBeInstanceOf(Date);
        expect(result).toMatchObject({ message: "Trip shared as a post", isPosted: true, visibility: "public", content: "Chuyến đi tuyệt vời" });
    });

    it("the introduction is optional", async () => {
        await tripPostService.sharePost(trip(), {});
        await tripPostService.sharePost(trip(), undefined);
        await tripPostService.sharePost(trip(), { content: null });

        expect(tripPlanRepository.setPost.mock.calls.map((call) => call[1])).toEqual(["", "", ""]);
    });

    it("sharing again changes the introduction and keeps the date of the first share", async () => {
        const first = new Date("2026-01-01");
        const result = await tripPostService.sharePost(trip({ visibility: "public", postedAt: first, postContent: "old" }), { content: "new" });

        expect(tripPlanRepository.setPost).toHaveBeenCalledWith(TRIP, "new", first, undefined, undefined);
        expect(result.message).toBe("Post updated");
    });

    it.each([[5], [{}], [["a"]], [true]])("rejects an introduction that is not text (%j)", async (content) => {
        await expect(tripPostService.sharePost(trip(), { content })).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.setPost).not.toHaveBeenCalled();
    });

    it("accepts the longest introduction and rejects one more character", async () => {
        await expect(tripPostService.sharePost(trip(), { content: "a".repeat(1000) })).resolves.toBeDefined();
        await expect(tripPostService.sharePost(trip(), { content: "a".repeat(1001) })).rejects.toMatchObject({ status: 400 });
    });

    it("refuses a trip without any day: there is nothing to show", async () => {
        tripDayRepository.findByTripId.mockResolvedValue([]);

        await expect(tripPostService.sharePost(trip(), { content: "x" })).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.setPost).not.toHaveBeenCalled();
    });

    it("does not copy the plan: only the id of the trip and the text are written", async () => {
        await tripPostService.sharePost(trip({ nameTrip: "secret" }), { content: "x" });

        expect(tripPlanRepository.setPost.mock.calls[0]).toHaveLength(5);
    });
});

describe("removePost", () => {
    it("takes the trip back to private through the visibility rule (also revokes the share link)", async () => {
        const current = trip({ visibility: "public", postContent: "x" });

        const result = await tripPostService.removePost(current);

        expect(tripVisibilityService.setVisibility).toHaveBeenCalledWith(current, "private");
        expect(result).toMatchObject({ message: "Post removed", isPosted: false, visibility: "private", content: "", publicUrl: null });
    });

    it("is idempotent for a trip that is not a post", async () => {
        await expect(tripPostService.removePost(trip())).resolves.toMatchObject({ isPosted: false });
    });
});

describe("sharePost photos", () => {
    beforeEach(() => imageRepository.findById.mockResolvedValue({ _id: PHOTO, metadata: { userId: OWNER } }));

    it("keeps the owner's own uploads, as urls of this server, and answers them", async () => {
        const result = await tripPostService.sharePost(trip(), { content: "x", images: [`https://old.host/files/${PHOTO}`, `${BASE}/files/${PHOTO}`] }, BASE);

        expect(tripPlanRepository.setPost.mock.calls[0][3]).toEqual([`${BASE}/files/${PHOTO}`]);
        expect(result.images).toEqual([`${BASE}/files/${PHOTO}`]);
    });

    it("an empty list removes the photos, no list keeps them", async () => {
        await tripPostService.sharePost(trip(), { images: [] }, BASE);
        expect(tripPlanRepository.setPost.mock.calls[0][3]).toEqual([]);

        const kept = await tripPostService.getPost(trip({ visibility: "public", postImages: ["u"] }));
        expect(kept.images).toEqual(["u"]);
    });

    it.each([
        ["not a list", "nope"],
        ["not text", [5]],
        ["another site", ["https://evil.test/a.png"]],
        ["six photos", Array(6).fill(`${BASE}/files/${PHOTO}`)],
    ])("rejects %s with 400 and writes nothing", async (_name, images) => {
        await expect(tripPostService.sharePost(trip(), { images }, BASE)).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.setPost).not.toHaveBeenCalled();
    });

    it("rejects a file that is missing or uploaded by somebody else", async () => {
        imageRepository.findById.mockResolvedValueOnce(null);
        await expect(tripPostService.sharePost(trip(), { images: [`${BASE}/files/${PHOTO}`] }, BASE)).rejects.toMatchObject({ status: 400 });

        imageRepository.findById.mockResolvedValueOnce({ _id: PHOTO, metadata: { userId: "64b000000000000000000002" } });
        await expect(tripPostService.sharePost(trip(), { images: [`${BASE}/files/${PHOTO}`] }, BASE)).rejects.toMatchObject({ status: 400 });
        expect(tripPlanRepository.setPost).not.toHaveBeenCalled();
    });
});
