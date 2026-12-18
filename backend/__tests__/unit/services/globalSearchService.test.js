import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { searchAccessibleTrips: vi.fn(), searchPosts: vi.fn() } }));
vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({ default: { findByUser: vi.fn() } }));
vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { searchProfiles: vi.fn(), findIdsByName: vi.fn(), findCardsByIds: vi.fn() } }));
vi.mock("../../../src/repositories/followRepository.js", () => ({ default: { followedAmong: vi.fn(), followingIds: vi.fn(), exists: vi.fn() } }));
vi.mock("../../../src/repositories/placeSearchRepository.js", () => ({ default: { searchPlaces: vi.fn() } }));
vi.mock("../../../src/repositories/searchHistoryRepository.js", () => ({ default: { popular: vi.fn() } }));

const { default: tripRepo } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: memberRepo } = await import("../../../src/repositories/tripMemberRepository.js");
const { default: userRepo } = await import("../../../src/repositories/userRepository.js");
const { default: followRepo } = await import("../../../src/repositories/followRepository.js");
const { default: placeRepo } = await import("../../../src/repositories/placeSearchRepository.js");
const { default: historyRepo } = await import("../../../src/repositories/searchHistoryRepository.js");
const { default: service, CURATED_KEYWORDS } = await import("../../../src/services/globalSearchService.js");

const me = { _id: "me" };

beforeEach(() => {
    vi.resetAllMocks();
    memberRepo.findByUser.mockResolvedValue([{ tripId: "t2", role: "edit" }]);
    tripRepo.searchAccessibleTrips.mockResolvedValue({ items: [], total: 0 });
    tripRepo.searchPosts.mockResolvedValue({ items: [], total: 0 });
    userRepo.searchProfiles.mockResolvedValue({ items: [], total: 0 });
    userRepo.findIdsByName.mockResolvedValue([]);
    userRepo.findCardsByIds.mockResolvedValue([]);
    followRepo.followedAmong.mockResolvedValue(new Set());
    followRepo.followingIds.mockResolvedValue([]);
    placeRepo.searchPlaces.mockResolvedValue({ items: [], total: 0 });
});

describe("validation", () => {
    it("refuses a missing, short, too long or non-text keyword and an unknown type", async () => {
        await expect(service.search(me, {})).rejects.toMatchObject({ status: 400 });
        await expect(service.search(me, { q: "a" })).rejects.toMatchObject({ status: 400 });
        await expect(service.search(me, { q: "x".repeat(101) })).rejects.toMatchObject({ status: 400 });
        await expect(service.search(me, { q: ["a", "b"] })).rejects.toMatchObject({ status: 400 });
        await expect(service.search(me, { q: "hue", type: "admins" })).rejects.toMatchObject({ status: 400 });
        await expect(service.search(me, { q: "hue", type: ["trips"] })).rejects.toMatchObject({ status: 400 });
        expect(tripRepo.searchAccessibleTrips).not.toHaveBeenCalled();
    });
});

describe("search", () => {
    it("type all: the first 5 of every group, with counts, scoped to the caller", async () => {
        tripRepo.searchAccessibleTrips.mockResolvedValue({
            items: [
                { _id: "t1", nameTrip: "Huế", userId: "me", location: "Huế", visibility: "private", postContent: "x".repeat(300) },
                { _id: "t2", nameTrip: "Huế 2", userId: "other", location: "Huế" },
            ],
            total: 2,
        });

        const res = await service.search(me, { q: "  huế ", type: "all", page: "9", limit: "30" });

        expect(res).toMatchObject({ q: "huế", type: "all", page: 1, limit: 5, counts: { trips: 2, posts: 0, users: 0 } });
        expect(tripRepo.searchAccessibleTrips).toHaveBeenCalledWith({ keyword: "huế", userId: "me", memberTripIds: ["t2"], skip: 0, limit: 5 });
        const [own, shared] = res.groups.trips.items;
        expect(own).toMatchObject({ id: "t1", role: "owner", visibility: "private" });
        expect(own.description).toHaveLength(160);
        expect(shared).toMatchObject({ id: "t2", role: "edit", visibility: "private" });
        expect(Object.keys(res.groups)).toEqual(["trips", "posts", "users", "places"]);
    });

    it("one type: only that group runs, paginated and clamped", async () => {
        const res = await service.search(me, { q: "huế", type: "trips", page: "3", limit: "500" });

        expect(res).toMatchObject({ type: "trips", page: 3, limit: 30 });
        expect(tripRepo.searchAccessibleTrips).toHaveBeenCalledWith(expect.objectContaining({ skip: 60, limit: 30 }));
        expect(Object.keys(res.groups)).toEqual(["trips"]);
        expect(userRepo.searchProfiles).not.toHaveBeenCalled();
        expect(placeRepo.searchPlaces).not.toHaveBeenCalled();
        expect((await service.search(me, { q: "huế", type: "trips", page: "-4", limit: "x" })).page).toBe(1);
    });

    it("posts: reads with the caller's audience access and matches authors by name", async () => {
        followRepo.followingIds.mockResolvedValue(["f1"]);
        userRepo.findIdsByName.mockResolvedValue(["a1"]);
        tripRepo.searchPosts.mockResolvedValue({ items: [{ _id: "p1", nameTrip: "Đà Lạt", location: "Đà Lạt", postContent: "hay", postImages: ["i.jpg"], userId: "a1", postAudience: "followers" }], total: 1 });
        userRepo.findCardsByIds.mockResolvedValue([{ _id: "a1", fullname: "Lan", image: "l.jpg" }]);

        const res = await service.search(me, { q: "lan", type: "posts" });

        expect(tripRepo.searchPosts).toHaveBeenCalledWith({ keyword: "lan", authorIds: ["a1"], access: { viewerId: "me", followingIds: ["f1"] }, skip: 0, limit: 10 });
        expect(res.groups.posts.items[0]).toMatchObject({ id: "p1", content: "hay", image: "i.jpg", audience: "followers", author: { id: "a1", fullname: "Lan" }, mine: false });
    });

    it("users: public card only, with the follow state", async () => {
        userRepo.searchProfiles.mockResolvedValue({ items: [{ _id: "u2", fullname: "", username: "lan", image: undefined, email: "secret@x.com", phone: "1" }], total: 1 });
        followRepo.followedAmong.mockResolvedValue(new Set(["u2"]));

        const res = await service.search(me, { q: "lan", type: "users" });

        expect(userRepo.searchProfiles).toHaveBeenCalledWith({ keyword: "lan", excludeId: "me", skip: 0, limit: 10 });
        expect(res.groups.users.items).toEqual([{ id: "u2", fullname: "lan", username: "lan", image: "", experience: 0, following: true }]);
        expect(JSON.stringify(res)).not.toMatch(/secret|phone/);
    });

    it("places: destinations first, then the places of readable trips, in one paginated window", async () => {
        memberRepo.findByUser.mockResolvedValue([{ tripId: "t2", role: "view" }]);
        followRepo.followingIds.mockResolvedValue(["f1"]);
        placeRepo.searchPlaces.mockResolvedValue({
            items: [{ id: "c1", name: "Bãi Sao", address: "Phú Quốc", summary: "beach", tripId: "t1", tripOwner: "me", tripName: "PQ", tripLocation: "Kiên Giang", tripCount: 2 }, { id: "c2", name: "Eiffel Tower", tripId: "t9", tripOwner: "zz", tripLocation: "Paris", tripCount: 1 }],
            total: 2,
        });

        const res = await service.search(me, { q: "hà", type: "places", limit: "30" });

        const destinations = res.groups.places.items.filter((p) => p.source === "destination");
        expect(destinations.length).toBeGreaterThan(2);
        expect(destinations[0]).toMatchObject({ country: "Việt Nam", kind: "destination" });
        expect(placeRepo.searchPlaces).toHaveBeenCalledWith({
            keyword: "hà",
            kindIds: [],
            access: { viewerId: "me", memberTripIds: ["t2"], followingIds: ["f1"] },
            skip: 0,
            limit: 30 - destinations.length,
        });
        expect(res.groups.places.total).toBe(destinations.length + 2);
        const [first, abroad] = res.groups.places.items.slice(destinations.length);
        expect(first).toMatchObject({ source: "trip", name: "Bãi Sao", city: "Phú Quốc", country: "Việt Nam", kind: "beach", tripId: "t1", tripCount: 2, tripAccess: "own" });
        expect(abroad).toMatchObject({ tripAccess: "public", country: "Paris", kind: "place", city: "Paris" });
    });

    it("places: skips past the destinations on later pages and names place kinds", async () => {
        await service.search(me, { q: "beach", type: "places", page: "2", limit: "5" });

        expect(placeRepo.searchPlaces).toHaveBeenCalledWith(expect.objectContaining({ kindIds: ["beach"], skip: 5, limit: 5 }));
    });

    it("places: when the destinations fill the page, only the total is read from the trips", async () => {
        placeRepo.searchPlaces.mockResolvedValue({ items: [{ id: "c1", name: "Ignored", tripId: "t1" }], total: 4 });

        const full = await service.search(me, { q: "ha", type: "places", limit: "1" });

        expect(full.groups.places.items).toHaveLength(1);
        expect(full.groups.places.items[0].source).toBe("destination");
        expect(full.groups.places.total).toBeGreaterThan(4);
    });

    it("places: the country lists every destination of the app, a city only its own", async () => {
        const country = await service.search(me, { q: "viet nam", type: "places", limit: "30" });
        const city = await service.search(me, { q: "da nang", type: "places", limit: "30" });

        expect(country.groups.places.items.filter((p) => p.source === "destination").length).toBe(30);
        expect(country.groups.places.total).toBeGreaterThan(60);
        expect(city.groups.places.items[0]).toMatchObject({ name: "Đà Nẵng", country: "Việt Nam" });
        expect(city.groups.places.items.filter((p) => p.source === "destination")).toHaveLength(1);
    });

    it("trips: the description is shown before the post introduction", async () => {
        tripRepo.searchAccessibleTrips.mockResolvedValue({ items: [{ _id: "t1", nameTrip: "x", userId: "me", description: "own text", postContent: "post text" }], total: 1 });

        const res = await service.search(me, { q: "own", type: "trips" });

        expect(res.groups.trips.items[0].description).toBe("own text");
    });

    it("empty result everywhere", async () => {
        const res = await service.search(me, { q: "zzzzqq" });

        expect(res.counts).toEqual({ trips: 0, posts: 0, users: 0, places: 0 });
    });
});

describe("suggest", () => {
    it("answers nothing under 2 characters and refuses a bad value", async () => {
        expect(await service.suggest(me, { q: "h" })).toMatchObject({ items: [] });
        expect(await service.suggest(me, {})).toMatchObject({ items: [] });
        await expect(service.suggest(me, { q: "x".repeat(101) })).rejects.toMatchObject({ status: 400 });
        expect(tripRepo.searchAccessibleTrips).not.toHaveBeenCalled();
    });

    it("mixes a few rows of every group, at most 8", async () => {
        tripRepo.searchAccessibleTrips.mockResolvedValue({ items: [{ _id: "t1", nameTrip: "Huế", location: "Huế", userId: "me" }], total: 1 });
        tripRepo.searchPosts.mockResolvedValue({ items: [{ _id: "p1", nameTrip: "Huế post", location: "Huế", userId: "a1" }], total: 1 });
        userRepo.searchProfiles.mockResolvedValue({ items: [{ _id: "u2", fullname: "Huế Lan", username: "hue" }], total: 1 });
        userRepo.findCardsByIds.mockResolvedValue([{ _id: "a1", fullname: "Lan" }]);

        const res = await service.suggest(me, { q: "hu" });

        expect(res.items.map((i) => i.type)).toEqual(expect.arrayContaining(["places", "trips", "users", "posts"]));
        expect(res.items.length).toBeLessThanOrEqual(8);
        expect(res.items.find((i) => i.type === "users")).toMatchObject({ label: "Huế Lan", subtitle: "@hue" });
        expect(res.items.find((i) => i.type === "posts")).toMatchObject({ subtitle: "Lan" });
        expect(tripRepo.searchAccessibleTrips).toHaveBeenCalledWith(expect.objectContaining({ limit: 3 }));
    });
});

describe("popular", () => {
    it("puts keywords several accounts searched first, then fills with curated destinations without repeats", async () => {
        historyRepo.popular.mockResolvedValue([{ keyword: "Huế", users: 3 }, { keyword: "đà nẵng", users: 2 }]);

        const res = await service.popular();

        expect(historyRepo.popular).toHaveBeenCalledWith(expect.any(Date), 2, 8);
        expect(res.items).toHaveLength(8);
        expect(res.items.slice(0, 2)).toEqual([{ keyword: "Huế" }, { keyword: "đà nẵng" }]);
        expect(res.items.filter((i) => i.keyword.toLowerCase() === "đà nẵng")).toHaveLength(1);
        expect(JSON.stringify(res)).not.toContain("users");
    });

    it("falls back to the curated list when nobody searched yet", async () => {
        historyRepo.popular.mockResolvedValue([]);

        expect((await service.popular()).items.map((i) => i.keyword)).toEqual(CURATED_KEYWORDS);
    });
});
