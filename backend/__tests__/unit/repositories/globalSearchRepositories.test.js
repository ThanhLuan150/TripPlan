import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/models/TripPlan.js", () => ({ default: { find: vi.fn(), countDocuments: vi.fn(), collection: { name: "tripplans" } } }));
vi.mock("../../../src/models/User.js", () => ({ default: { find: vi.fn(), countDocuments: vi.fn() } }));
vi.mock("../../../src/models/Challenge.js", () => ({ default: { aggregate: vi.fn() } }));
vi.mock("../../../src/models/TripDay.js", () => ({ default: { find: vi.fn(), collection: { name: "tripdays" } } }));
vi.mock("../../../src/models/SearchHistory.js", () => ({ default: { aggregate: vi.fn() } }));

const { default: TripPlan } = await import("../../../src/models/TripPlan.js");
const { default: User } = await import("../../../src/models/User.js");
const { default: TripDay } = await import("../../../src/models/TripDay.js");
const { default: Challenge } = await import("../../../src/models/Challenge.js");
const { default: SearchHistory } = await import("../../../src/models/SearchHistory.js");
const { default: tripRepo } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: userRepo } = await import("../../../src/repositories/userRepository.js");
const { default: placeRepo } = await import("../../../src/repositories/placeSearchRepository.js");
const { default: historyRepo } = await import("../../../src/repositories/searchHistoryRepository.js");

// find().sort().skip().limit().select().lean() and find().limit().select().lean()
const chain = (rows) => {
    const q = { sort: vi.fn(() => q), skip: vi.fn(() => q), limit: vi.fn(() => q), select: vi.fn(() => q), lean: vi.fn(async () => rows) };
    return q;
};

beforeEach(() => {
    vi.resetAllMocks();
    TripPlan.find.mockReturnValue(chain([])); // no trip with a matching destination unless a test says so
});

describe("tripPlanRepository.searchAccessibleTrips", () => {
    it("is limited to the caller's own and member trips, never deleted, and the keyword only narrows it", async () => {
        TripPlan.find.mockReturnValue(chain([{ _id: "t1" }]));
        TripPlan.countDocuments.mockResolvedValue(1);

        const res = await tripRepo.searchAccessibleTrips({ keyword: "Hà Giang", userId: "me", memberTripIds: ["m1"], skip: 5, limit: 5 });

        const filter = TripPlan.find.mock.calls[0][0];
        expect(res).toEqual({ items: [{ _id: "t1" }], total: 1 });
        expect(filter.status).toEqual({ $ne: "delete" });
        expect(filter.$and[0].$or).toEqual([{ userId: "me" }, { _id: { $in: ["m1"] } }]);
        expect(filter.$and[1].$or.map((c) => Object.keys(c)[0])).toEqual(["nameTrip", "location", "description", "postContent"]);
        expect(filter.$and[1].$or[0].nameTrip.test("chuyen di ha giang")).toBe(true);
        expect(TripPlan.countDocuments).toHaveBeenCalledWith(filter);
    });

    it("without memberships only the owner's trips are in the access list", async () => {
        TripPlan.find.mockReturnValue(chain([]));
        TripPlan.countDocuments.mockResolvedValue(0);

        await tripRepo.searchAccessibleTrips({ keyword: "x.*", userId: "me", memberTripIds: [], skip: 0, limit: 5 });

        const filter = TripPlan.find.mock.calls[0][0];
        expect(filter.$and[0].$or).toEqual([{ userId: "me" }]);
        expect(filter.$and[1].$or[0].nameTrip.test("xyz")).toBe(false); // escaped, not a raw regex
    });
});

describe("tripPlanRepository.searchPosts", () => {
    it("keeps the public + audience rule and adds name / destination / content / author matches", async () => {
        TripPlan.find.mockReturnValue(chain([]));
        TripPlan.countDocuments.mockResolvedValue(0);
        const access = { viewerId: "me", followingIds: ["f1"] };

        await tripRepo.searchPosts({ keyword: "Lan", authorIds: ["a1"], access, skip: 0, limit: 5 });

        const filter = TripPlan.find.mock.calls[0][0];
        expect(filter).toMatchObject({ visibility: "public", status: { $ne: "delete" } });
        expect(filter.$and[0].$or).toContainEqual({ postAudience: "followers", userId: { $in: ["f1"] } });
        expect(filter.$or.map((c) => Object.keys(c)[0])).toEqual(["nameTrip", "location", "postContent", "userId"]);
        expect(filter.$or[3]).toEqual({ userId: { $in: ["a1"] } });
    });

    it("has no author clause when no account matches the name", async () => {
        TripPlan.find.mockReturnValue(chain([]));
        TripPlan.countDocuments.mockResolvedValue(0);

        await tripRepo.searchPosts({ keyword: "Lan", authorIds: [], access: { viewerId: "me", followingIds: [] }, skip: 0, limit: 5 });

        expect(TripPlan.find.mock.calls[0][0].$or).toHaveLength(3);
    });
});

describe("userRepository.searchProfiles / findIdsByName", () => {
    it("matches usable non-admin accounts by name or username and selects public fields only", async () => {
        const q = chain([{ _id: "u2" }]);
        User.find.mockReturnValue(q);
        User.countDocuments.mockResolvedValue(1);

        const res = await userRepo.searchProfiles({ keyword: "lan", excludeId: "me", skip: 0, limit: 5 });

        const filter = User.find.mock.calls[0][0];
        expect(res.total).toBe(1);
        expect(filter).toMatchObject({ isActive: "active", role: { $ne: "admin" }, _id: { $ne: "me" } });
        expect(filter.$or.map((c) => Object.keys(c)[0])).toEqual(["fullname", "username"]);
        expect(q.select).toHaveBeenCalledWith("fullname username image experience");
        expect(q.select.mock.calls[0][0]).not.toMatch(/email|phone|address|password/);
    });

    it("finds ids of matching accounts", async () => {
        User.find.mockReturnValue(chain([{ _id: "a" }, { _id: "b" }]));

        expect(await userRepo.findIdsByName("lan")).toEqual(["a", "b"]);
        expect(User.find.mock.calls[0][0]).toMatchObject({ isActive: "active", role: { $ne: "admin" } });
    });
});

describe("placeSearchRepository", () => {
    const access = { viewerId: "me", memberTripIds: ["m1"], followingIds: ["f1"] };

    it("matches the keyword first, then checks the trip access in the same pipeline", async () => {
        Challenge.aggregate.mockResolvedValue([{ items: [{ _id: "x", id: "c1", name: "Bãi Sao", trips: ["t1"], tripCount: 1 }], total: [{ n: 7 }] }]);

        const res = await placeRepo.searchPlaces({ keyword: "bai sao", access, skip: 2, limit: 3 });

        const pipeline = Challenge.aggregate.mock.calls[0][0];
        expect(res.total).toBe(7);
        expect(res.items[0]).toEqual({ _id: "x", id: "c1", name: "Bãi Sao", tripCount: 1 });
        expect(pipeline[0].$match.$or[0].nameLocation.test("Bãi Sao")).toBe(true);
        const lookups = pipeline.filter((s) => s.$lookup).map((s) => s.$lookup.from);
        expect(lookups).toEqual(["tripdays", "tripplans"]);
        const accessStage = pipeline.find((s) => s.$match && s.$match["trip.status"]).$match;
        expect(accessStage["trip.status"]).toEqual({ $ne: "delete" });
        expect(accessStage.$or[0]).toEqual({ "trip.userId": "me" });
        expect(accessStage.$or[1]).toEqual({ "trip._id": { $in: ["m1"] } });
        expect(accessStage.$or[2]).toMatchObject({ "trip.visibility": "public" });
        expect(accessStage.$or[2].$or).toContainEqual({ "trip.postAudience": "followers", "trip.userId": { $in: ["f1"] } });
        expect(pipeline.at(-1).$facet.items).toEqual([{ $skip: 2 }, { $limit: 3 }]);
    });

    it("searches the words of a place kind too and copes with no member / following ids and no result", async () => {
        Challenge.aggregate.mockResolvedValue([]);

        const res = await placeRepo.searchPlaces({ keyword: "beach", kindIds: ["beach"], access: { viewerId: "me", memberTripIds: [], followingIds: [] }, skip: 0, limit: 0 });

        const pipeline = Challenge.aggregate.mock.calls[0][0];
        expect(res).toEqual({ items: [], total: 0 });
        expect(pipeline[0].$match.$or).toHaveLength(4);
        expect(pipeline[0].$match.$or[3].challengeSummary.test("a quiet Bãi biển")).toBe(true);
        expect(pipeline.at(-1).$facet.items[1]).toEqual({ $limit: 1 });
        const accessStage = pipeline.find((s) => s.$match && s.$match["trip.status"]).$match;
        expect(accessStage.$or).toHaveLength(2);
        expect(accessStage.$or[1].$or).toEqual([{ "trip.postAudience": { $in: [null, "public"] } }]);
    });
});

describe("placeSearchRepository: trips by destination", () => {
    const access = { viewerId: "me", memberTripIds: [], followingIds: [] };

    it("also reaches the places of the trips whose city / province matches the keyword", async () => {
        TripPlan.find.mockReturnValue(chain([{ _id: "t1" }]));
        TripDay.find.mockReturnValue(chain([{ _id: "d1" }, { _id: "d2" }]));
        Challenge.aggregate.mockResolvedValue([]);

        await placeRepo.searchPlaces({ keyword: "đà nẵng", access, skip: 0, limit: 5 });

        const tripFilter = TripPlan.find.mock.calls[0][0];
        expect(tripFilter.status).toEqual({ $ne: "delete" });
        expect(tripFilter.$or).toHaveLength(1);
        expect(tripFilter.$or[0].location.test("Da Nang")).toBe(true);
        expect(TripDay.find).toHaveBeenCalledWith({ tripId: { $in: ["t1"] } });
        const or = Challenge.aggregate.mock.calls[0][0][0].$match.$or;
        expect(or.at(-1)).toEqual({ tripDayId: { $in: ["d1", "d2"] } });
    });

    it("the country matches every trip in the provinces of the app", async () => {
        TripPlan.find.mockReturnValue(chain([{ _id: "t1" }]));
        TripDay.find.mockReturnValue(chain([{ _id: "d1" }]));
        Challenge.aggregate.mockResolvedValue([]);

        await placeRepo.searchPlaces({ keyword: "viet nam", access, skip: 0, limit: 5 });

        const tripFilter = TripPlan.find.mock.calls[0][0];
        expect(tripFilter.$or).toHaveLength(2);
        expect(tripFilter.$or[1].location.$in).toContain("Đà Nẵng");
    });

    it("does not look for days when no trip matches", async () => {
        Challenge.aggregate.mockResolvedValue([]);

        await placeRepo.searchPlaces({ keyword: "zzzz", access, skip: 0, limit: 5 });

        expect(TripDay.find).not.toHaveBeenCalled();
        expect(Challenge.aggregate.mock.calls[0][0][0].$match.$or.some((c) => c.tripDayId)).toBe(false);
    });
});

describe("searchHistoryRepository.popular", () => {
    it("counts distinct accounts per keyword and returns only the keyword and its count", async () => {
        SearchHistory.aggregate.mockResolvedValue([{ keyword: "Huế", users: 3 }]);
        const since = new Date("2026-01-01");

        expect(await historyRepo.popular(since, 2, 8)).toEqual([{ keyword: "Huế", users: 3 }]);

        const pipeline = SearchHistory.aggregate.mock.calls[0][0];
        expect(pipeline[0]).toEqual({ $match: { searchedAt: { $gte: since } } });
        expect(pipeline[2]).toEqual({ $match: { users: { $gte: 2 } } });
        expect(pipeline.at(-1)).toEqual({ $project: { _id: 0, keyword: 1, users: 1 } });
    });
});

describe("tripPlanRepository.setDescription", () => {
  it("sets the text, or removes the field when blank", async () => {
    TripPlan.findByIdAndUpdate = vi.fn();

    await tripRepo.setDescription("t1", "hello");
    await tripRepo.setDescription("t1", "");

    expect(TripPlan.findByIdAndUpdate).toHaveBeenNthCalledWith(1, "t1", { $set: { description: "hello" } }, { new: true });
    expect(TripPlan.findByIdAndUpdate).toHaveBeenNthCalledWith(2, "t1", { $unset: { description: "" } }, { new: true });
  });
});
