// HTTP-level tests of the global search: sign-in, validation, one test per result type, paging, the empty
// result, and PRIVACY: the fake repositories below apply the access they are given, so a private trip,
// a "followers" / "only me" post or somebody else's place only shows up when the service asked for it.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({
    default: { findById: vi.fn(), updateById: vi.fn(), searchProfiles: vi.fn(), findIdsByName: vi.fn(), findCardsByIds: vi.fn() },
}));
vi.mock("../../src/repositories/tripPlanRepository.js", () => ({ default: { searchAccessibleTrips: vi.fn(), searchPosts: vi.fn() } }));
vi.mock("../../src/repositories/tripMemberRepository.js", () => ({ default: { findByUser: vi.fn() } }));
vi.mock("../../src/repositories/followRepository.js", () => ({ default: { followedAmong: vi.fn(), followingIds: vi.fn(), exists: vi.fn() } }));
vi.mock("../../src/repositories/placeSearchRepository.js", () => ({ default: { searchPlaces: vi.fn() } }));
vi.mock("../../src/repositories/searchHistoryRepository.js", () => ({ default: { popular: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: tripRepo } = await import("../../src/repositories/tripPlanRepository.js");
const { default: memberRepo } = await import("../../src/repositories/tripMemberRepository.js");
const { default: followRepo } = await import("../../src/repositories/followRepository.js");
const { default: placeRepo } = await import("../../src/repositories/placeSearchRepository.js");
const { default: historyRepo } = await import("../../src/repositories/searchHistoryRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const ME = "64b000000000000000000001";
const LAN = "64b000000000000000000002";
const auth = (id = ME) => `Bearer ${generateAccessToken({ _id: id })}`;
const get = (url, token = auth()) => request(app).get(url).set("Authorization", token);

// the data the fake database holds
const TRIPS = [
    { _id: "t1", userId: ME, nameTrip: "Da Lat của tôi", location: "Đà Lạt", visibility: "private" },
    { _id: "t2", userId: LAN, nameTrip: "Da Lat bí mật", location: "Đà Lạt", visibility: "private" },
    { _id: "t3", userId: LAN, nameTrip: "Da Lat chung", location: "Đà Lạt", visibility: "private" },
];
const POSTS = [
    { _id: "p1", userId: LAN, nameTrip: "Hue public", location: "Huế", postContent: "hay lắm", postAudience: "public" },
    { _id: "p2", userId: LAN, nameTrip: "Hue followers", location: "Huế", postContent: "bạn bè", postAudience: "followers" },
    { _id: "p3", userId: LAN, nameTrip: "Hue only me", location: "Huế", postContent: "riêng", postAudience: "only_me" },
];
let following;

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    following = [];
    const accounts = {
        [ME]: { _id: ME, username: "me", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: ME }) },
        [LAN]: { _id: LAN, username: "lan", fullname: "Lan Anh", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: LAN }) },
    };
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.updateById.mockResolvedValue({});
    userRepository.findIdsByName.mockImplementation(async (kw) => (/lan/i.test(kw) ? [LAN] : []));
    userRepository.findCardsByIds.mockResolvedValue([{ _id: LAN, fullname: "Lan Anh", username: "lan", image: "l.jpg" }]);
    userRepository.searchProfiles.mockImplementation(async ({ keyword, excludeId, skip, limit }) => {
        const all = Object.values(accounts).filter((a) => String(a._id) !== String(excludeId) && /lan/i.test(`${a.fullname} ${a.username}`) && /lan/i.test(keyword));
        return { items: all.slice(skip, skip + limit), total: all.length };
    });
    memberRepo.findByUser.mockImplementation(async (id) => (id === ME ? [{ tripId: "t3", role: "view" }] : []));
    followRepo.followingIds.mockImplementation(async () => following);
    followRepo.followedAmong.mockResolvedValue(new Set());
    followRepo.exists.mockResolvedValue(false);
    tripRepo.searchAccessibleTrips.mockImplementation(async ({ keyword, userId, memberTripIds, skip, limit }) => {
        const rows = TRIPS.filter((t) => (t.userId === userId || memberTripIds.includes(t._id)) && new RegExp(keyword.replace(/\s/g, ".?"), "i").test(`${t.nameTrip} ${t.location}`.normalize("NFD").replace(/[̀-ͯ]/g, "")));
        return { items: rows.slice(skip, skip + limit), total: rows.length };
    });
    tripRepo.searchPosts.mockImplementation(async ({ keyword, authorIds, access, skip, limit }) => {
        const readable = POSTS.filter(
            (p) => p.postAudience === "public" || String(p.userId) === String(access.viewerId) || (p.postAudience === "followers" && access.followingIds.includes(p.userId)),
        );
        const rows = readable.filter((p) => new RegExp(keyword, "i").test(`${p.nameTrip} ${p.postContent} ${p.location}`) || authorIds.includes(p.userId));
        return { items: rows.slice(skip, skip + limit), total: rows.length };
    });
    placeRepo.searchPlaces.mockImplementation(async ({ keyword, access, skip, limit }) => {
        const all = [
            { id: "c1", name: "Hồ Xuân Hương", address: "Đà Lạt", tripId: "t1", tripLocation: "Đà Lạt", tripCount: 1, owner: ME },
            { id: "c2", name: "Hồ Tuyền Lâm", address: "Đà Lạt", tripId: "t2", tripLocation: "Đà Lạt", tripCount: 1, owner: LAN, private: true },
        ].filter((p) => /h[oồ]/i.test(keyword) && (!p.private || String(p.owner) === String(access.viewerId)));
        return { items: all.slice(skip, skip + limit), total: all.length };
    });
    historyRepo.popular.mockResolvedValue([{ keyword: "Huế", users: 2 }]);
});

describe("authorization and validation", () => {
    it("needs a signed-in account for every route and queries nothing without one", async () => {
        for (const url of ["/search?q=hue", "/search/suggest?q=hue", "/search/popular"]) {
            expect((await request(app).get(url)).status).toBe(401);
            expect((await get(url, "Bearer nope")).status).toBe(401);
        }
        expect(tripRepo.searchAccessibleTrips).not.toHaveBeenCalled();
        expect(historyRepo.popular).not.toHaveBeenCalled();
    });

    it("answers 400 for a missing / short / long keyword and an unknown type", async () => {
        for (const url of ["/search", "/search?q=", "/search?q=a", `/search?q=${"x".repeat(101)}`, "/search?q=hue&type=admins", "/search?q=a&q=b", "/search?q[a]=b"]) {
            expect((await get(url)).status, url).toBe(400);
        }
    });

    it("never caches the results of a search", async () => {
        const res = await get("/search?q=hue");

        expect(res.headers["cache-control"]).toBe("no-store");
    });
});

describe("trips", () => {
    it("finds the caller's own trips and the ones shared with them, never another account's private trip", async () => {
        const res = await get("/search?q=da lat&type=trips");

        expect(res.status).toBe(200);
        expect(res.body.groups.trips.items.map((t) => t.id)).toEqual(["t1", "t3"]);
        expect(res.body.groups.trips.items.map((t) => t.role)).toEqual(["owner", "view"]);
        expect(JSON.stringify(res.body)).not.toContain("bí mật");
    });

    it("another account sees its own, not mine", async () => {
        const res = await get("/search?q=da lat&type=trips", auth(LAN));

        expect(res.body.groups.trips.items.map((t) => t.id)).toEqual(["t2", "t3"]);
    });

    it("pages the results", async () => {
        const res = await get("/search?q=da lat&type=trips&limit=1&page=2");

        expect(res.body).toMatchObject({ page: 2, limit: 1, counts: { trips: 2 } });
        expect(res.body.groups.trips.items.map((t) => t.id)).toEqual(["t3"]);
    });
});

describe("posts", () => {
    it("shows public posts only; followers / only-me posts stay hidden from a stranger", async () => {
        const res = await get("/search?q=hue&type=posts");

        expect(res.body.groups.posts.items.map((p) => p.id)).toEqual(["p1"]);
        expect(JSON.stringify(res.body)).not.toMatch(/bạn bè|riêng/);
    });

    it("shows a followers post once the caller follows the author, still not 'only me'", async () => {
        following = [LAN];

        const res = await get("/search?q=hue&type=posts");

        expect(res.body.groups.posts.items.map((p) => p.id)).toEqual(["p1", "p2"]);
    });

    it("finds posts by the author's name", async () => {
        const res = await get("/search?q=lan anh&type=posts");

        expect(res.body.groups.posts.items.map((p) => p.id)).toEqual(["p1"]);
        expect(res.body.groups.posts.items[0].author).toMatchObject({ id: LAN, fullname: "Lan Anh" });
    });
});

describe("users", () => {
    it("finds people by name or username with a public card only", async () => {
        const res = await get("/search?q=lan&type=users");

        expect(res.body.groups.users.items).toEqual([{ id: LAN, fullname: "Lan Anh", username: "lan", image: "", experience: 0, following: false }]);
        expect(JSON.stringify(res.body)).not.toMatch(/email|phone|password|refreshToken/);
    });

    it("never lists the caller", async () => {
        const res = await get("/search?q=lan&type=users", auth(LAN));

        expect(res.body.groups.users.items).toEqual([]);
    });
});

describe("places", () => {
    it("finds destinations and the places of the caller's own trips, not of somebody's private trip", async () => {
        const res = await get("/search?q=hồ&type=places");

        const names = res.body.groups.places.items.map((p) => p.name);
        expect(names).toContain("Hồ Xuân Hương");
        expect(names).not.toContain("Hồ Tuyền Lâm");
    });

    it("finds a destination by city", async () => {
        const res = await get("/search?q=đà nẵng&type=places");

        expect(res.body.groups.places.items[0]).toMatchObject({ source: "destination", name: "Đà Nẵng", country: "Việt Nam" });
    });
});

describe("all types, empty result, suggest, popular", () => {
    it("returns every group with its total in one call", async () => {
        const res = await get("/search?q=lan");

        expect(Object.keys(res.body.groups)).toEqual(["trips", "posts", "users", "places"]);
        expect(res.body.counts).toMatchObject({ users: 1, posts: 1 });
    });

    it("answers 200 with empty groups when nothing matches", async () => {
        const res = await get("/search?q=zzzzqqq");

        expect(res.status).toBe(200);
        expect(res.body.counts).toEqual({ trips: 0, posts: 0, users: 0, places: 0 });
        expect(res.body.groups.trips.items).toEqual([]);
    });

    it("suggests rows while typing and nothing for one character", async () => {
        expect((await get("/search/suggest?q=da lat")).body.items.map((i) => i.type)).toContain("trips");
        expect((await get("/search/suggest?q=d")).body.items).toEqual([]);
    });

    it("lists popular keywords without any account information", async () => {
        const res = await get("/search/popular");

        expect(res.body.items[0]).toEqual({ keyword: "Huế" });
        expect(res.body.items.length).toBeGreaterThan(1);
        expect(JSON.stringify(res.body)).not.toMatch(/userId|users/);
    });
});
