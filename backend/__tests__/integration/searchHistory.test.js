// HTTP-level tests of the search history: authorization (no history for visitors), recording and
// validation, one row per keyword, order, the limit, delete / clear and that nobody ever sees
// another account's history.
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/searchHistoryRepository.js", () => ({
    default: { touch: vi.fn(), listByUser: vi.fn(), trim: vi.fn(), removeOwned: vi.fn(), clearByUser: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: repo } = await import("../../src/repositories/searchHistoryRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const auth = (id = USER) => `Bearer ${generateAccessToken({ _id: id })}`;
let accounts;
let rows; // stands in for the collection: { _id, userId, key, keyword, searchedAt }
let clock;
let nextId;

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    accounts = {
        [USER]: { _id: USER, username: "me", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: USER }) },
        [OTHER]: { _id: OTHER, username: "other", isActive: "active", role: "user", lastActiveAt: new Date(), refreshToken: generateRefreshToken({ _id: OTHER }) },
    };
    rows = [];
    clock = 1000;
    nextId = 1;
    userRepository.findById.mockImplementation(async (id) => accounts[id] ?? null);
    userRepository.updateById.mockResolvedValue({});
    repo.touch.mockImplementation(async (userId, key, keyword) => {
        const found = rows.find((r) => r.userId === userId && r.key === key);
        clock += 1;
        if (found) Object.assign(found, { keyword, searchedAt: new Date(clock) });
        else rows.push({ _id: `64b0000000000000000001${String(nextId++).padStart(2, "0")}`, userId, key, keyword, searchedAt: new Date(clock) });
    });
    repo.listByUser.mockImplementation(async (userId, limit) =>
        rows.filter((r) => r.userId === userId).sort((a, b) => b.searchedAt - a.searchedAt).slice(0, limit),
    );
    repo.trim.mockImplementation(async (userId, keep) => {
        const mine = rows.filter((r) => r.userId === userId).sort((a, b) => b.searchedAt - a.searchedAt);
        const drop = new Set(mine.slice(keep));
        rows = rows.filter((r) => !drop.has(r));
    });
    repo.removeOwned.mockImplementation(async (id, userId) => {
        const before = rows.length;
        rows = rows.filter((r) => !(r._id === id && r.userId === userId));
        return { deletedCount: before - rows.length };
    });
    repo.clearByUser.mockImplementation(async (userId) => {
        rows = rows.filter((r) => r.userId !== userId);
    });
});

const search = (keyword, token = auth()) => request(app).post("/search-history").set("Authorization", token).send({ keyword });
const words = async (token = auth()) => (await request(app).get("/search-history").set("Authorization", token)).body.items.map((i) => i.keyword);

describe("authorization", () => {
    it("requires sign-in for every route (visitors have no history) and writes / reads nothing", async () => {
        expect((await request(app).get("/search-history")).status).toBe(401);
        expect((await request(app).post("/search-history").send({ keyword: "huế" })).status).toBe(401);
        expect((await request(app).delete("/search-history")).status).toBe(401);
        expect((await request(app).delete("/search-history/64b0000000000000000001aa")).status).toBe(401);
        expect((await request(app).get("/search-history").set("Authorization", "Bearer nope")).status).toBe(401);
        expect(repo.touch).not.toHaveBeenCalled();
        expect(repo.listByUser).not.toHaveBeenCalled();
        expect(repo.clearByUser).not.toHaveBeenCalled();
    });
});

describe("recording and listing", () => {
    it("records a keyword and lists it, uncached, without the user id", async () => {
        expect((await search("Đà Lạt")).status).toBe(200);
        const res = await request(app).get("/search-history").set("Authorization", auth());

        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body.items).toHaveLength(1);
        expect(res.body.items[0]).toMatchObject({ keyword: "Đà Lạt" });
        expect(res.body.items[0].userId).toBeUndefined();
    });

    it("trims the keyword before storing it", async () => {
        await search("   Hà   Giang  ");

        expect(await words()).toEqual(["Hà Giang"]);
    });

    it("lists the newest search first", async () => {
        await search("hà nội");
        await search("đà nẵng");
        await search("huế");

        expect(await words()).toEqual(["huế", "đà nẵng", "hà nội"]);
    });

    it("keeps one row per keyword (case and accents ignored): a repeat moves it to the top with the new spelling", async () => {
        await search("da lat");
        await search("huế");
        await search("Đà Lạt");

        expect(await words()).toEqual(["Đà Lạt", "huế"]);
        expect(rows).toHaveLength(2);
    });

    it("keeps only the newest 20 keywords", async () => {
        for (let i = 1; i <= 22; i++) await search(`keyword ${i}`);

        const list = await words();
        expect(list).toHaveLength(20);
        expect(list[0]).toBe("keyword 22");
        expect(list).not.toContain("keyword 1");
    });

    it.each([
        ["empty", ""],
        ["spaces only", "   "],
        ["symbols only", "@@@"],
        ["not text", 12],
        ["too long", "a".repeat(101)],
    ])("refuses a %s keyword (400) and writes nothing", async (_n, keyword) => {
        expect((await search(keyword)).status).toBe(400);
        expect((await request(app).post("/search-history").set("Authorization", auth()).send({})).status).toBe(400);
        expect(repo.touch).not.toHaveBeenCalled();
    });
});

describe("privacy", () => {
    it("never shows the history of another account, and ignores a userId in the query", async () => {
        await search("hà nội", auth(OTHER));
        await search("huế");

        expect(await words()).toEqual(["huế"]);
        const res = await request(app).get(`/search-history?userId=${OTHER}`).set("Authorization", auth());
        expect(res.body.items.map((i) => i.keyword)).toEqual(["huế"]);
    });

    it("stores the same keyword separately for each account", async () => {
        await search("huế");
        await search("huế", auth(OTHER));

        expect(rows).toHaveLength(2);
        expect(await words()).toEqual(["huế"]);
        expect(await words(auth(OTHER))).toEqual(["huế"]);
    });

    it("cannot delete an entry of another account (404) and it stays", async () => {
        await search("hà nội", auth(OTHER));
        const otherRow = rows[0]._id;

        expect((await request(app).delete(`/search-history/${otherRow}`).set("Authorization", auth())).status).toBe(404);
        expect(await words(auth(OTHER))).toEqual(["hà nội"]);
    });
});

describe("delete and clear", () => {
    it("removes one keyword of the caller", async () => {
        await search("hà nội");
        await search("huế");
        const target = rows.find((r) => r.keyword === "hà nội")._id;

        expect((await request(app).delete(`/search-history/${target}`).set("Authorization", auth())).status).toBe(200);
        expect(await words()).toEqual(["huế"]);
    });

    it("answers 404 for a malformed or unknown id", async () => {
        expect((await request(app).delete("/search-history/abc").set("Authorization", auth())).status).toBe(404);
        expect((await request(app).delete("/search-history/64b0000000000000000001ff").set("Authorization", auth())).status).toBe(404);
    });

    it("clears the caller's history only (and again is fine)", async () => {
        await search("hà nội");
        await search("huế", auth(OTHER));

        expect((await request(app).delete("/search-history").set("Authorization", auth())).status).toBe(200);
        expect((await request(app).delete("/search-history").set("Authorization", auth())).status).toBe(200);
        expect(await words()).toEqual([]);
        expect(await words(auth(OTHER))).toEqual(["huế"]);
    });
});
