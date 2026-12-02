// HTTP-level tests of the recent destinations: authorization, recording, one row per place, order,
// the limit, delete / clear and that nobody ever sees another account's history.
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
vi.mock("../../src/repositories/destinationViewRepository.js", () => ({
    default: { touch: vi.fn(), listByUser: vi.fn(), trim: vi.fn(), removeOwned: vi.fn(), clearByUser: vi.fn() },
}));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: repo } = await import("../../src/repositories/destinationViewRepository.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const USER = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const auth = (id = USER) => `Bearer ${generateAccessToken({ _id: id })}`;
let accounts;
let rows; // stands in for the collection: { _id, userId, destination, viewedAt }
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
    repo.touch.mockImplementation(async (userId, destination) => {
        const found = rows.find((r) => r.userId === userId && r.destination === destination);
        clock += 1;
        if (found) found.viewedAt = new Date(clock);
        else rows.push({ _id: `64b0000000000000000001${String(nextId++).padStart(2, "0")}`, userId, destination, viewedAt: new Date(clock) });
    });
    repo.listByUser.mockImplementation(async (userId, limit) =>
        rows.filter((r) => r.userId === userId).sort((a, b) => b.viewedAt - a.viewedAt).slice(0, limit),
    );
    repo.trim.mockImplementation(async (userId, keep) => {
        const mine = rows.filter((r) => r.userId === userId).sort((a, b) => b.viewedAt - a.viewedAt);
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

const visit = (destination, token = auth()) => request(app).post("/recent-destinations").set("Authorization", token).send({ destination });
const names = async (token = auth()) => (await request(app).get("/recent-destinations").set("Authorization", token)).body.items.map((i) => i.destination);

describe("authorization", () => {
    it("requires sign-in for every route and writes / reads nothing", async () => {
        expect((await request(app).get("/recent-destinations")).status).toBe(401);
        expect((await request(app).post("/recent-destinations").send({ destination: "Hà Nội" })).status).toBe(401);
        expect((await request(app).delete("/recent-destinations")).status).toBe(401);
        expect((await request(app).delete("/recent-destinations/64b0000000000000000001aa")).status).toBe(401);
        expect((await request(app).get("/recent-destinations").set("Authorization", "Bearer nope")).status).toBe(401);
        expect(repo.touch).not.toHaveBeenCalled();
        expect(repo.listByUser).not.toHaveBeenCalled();
        expect(repo.clearByUser).not.toHaveBeenCalled();
    });
});

describe("recording and listing", () => {
    it("records a visit and lists it, uncached", async () => {
        expect((await visit("Hà Nội")).status).toBe(200);
        const res = await request(app).get("/recent-destinations").set("Authorization", auth());

        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body.items).toHaveLength(1);
        expect(res.body.items[0]).toMatchObject({ destination: "Hà Nội" });
        expect(res.body.items[0].userId).toBeUndefined();
    });

    it("lists the newest visit first", async () => {
        await visit("Hà Nội");
        await visit("Đà Nẵng");
        await visit("Thừa Thiên Huế");

        expect(await names()).toEqual(["Thừa Thiên Huế", "Đà Nẵng", "Hà Nội"]);
    });

    it("keeps one row per place: a repeat visit moves it to the top", async () => {
        await visit("Hà Nội");
        await visit("Đà Nẵng");
        await visit("Hà Nội");

        expect(await names()).toEqual(["Hà Nội", "Đà Nẵng"]);
        expect(rows).toHaveLength(2);
    });

    it("keeps only the newest 20 places", async () => {
        const provinces = ["An Giang", "Bạc Liêu", "Bắc Giang", "Bắc Kạn", "Bắc Ninh", "Bến Tre", "Bình Dương", "Bình Định", "Bình Phước", "Bình Thuận", "Cà Mau", "Cao Bằng", "Cần Thơ", "Đà Nẵng", "Đắk Lắk", "Đắk Nông", "Điện Biên", "Đồng Nai", "Đồng Tháp", "Gia Lai", "Hà Giang", "Hà Nam"];
        for (const place of provinces) await visit(place);

        const list = await names();
        expect(list).toHaveLength(20);
        expect(list[0]).toBe("Hà Nam");
        expect(list).not.toContain("An Giang");
    });

    it("refuses an unknown destination (404) and writes nothing", async () => {
        expect((await visit("Atlantis")).status).toBe(404);
        expect((await request(app).post("/recent-destinations").set("Authorization", auth()).send({})).status).toBe(404);
        expect(repo.touch).not.toHaveBeenCalled();
    });
});

describe("privacy", () => {
    it("never shows the history of another account, and ignores a userId in the query", async () => {
        await visit("Hà Nội", auth(OTHER));
        await visit("Thừa Thiên Huế");

        expect(await names()).toEqual(["Thừa Thiên Huế"]);
        const res = await request(app).get(`/recent-destinations?userId=${OTHER}`).set("Authorization", auth());
        expect(res.body.items.map((i) => i.destination)).toEqual(["Thừa Thiên Huế"]);
        expect(repo.listByUser.mock.calls.every(([userId]) => userId === USER || userId === OTHER)).toBe(true);
    });

    it("cannot delete an entry of another account (404) and it stays", async () => {
        await visit("Hà Nội", auth(OTHER));
        const otherRow = rows[0]._id;

        expect((await request(app).delete(`/recent-destinations/${otherRow}`).set("Authorization", auth())).status).toBe(404);
        expect(await names(auth(OTHER))).toEqual(["Hà Nội"]);
    });
});

describe("delete and clear", () => {
    it("removes one entry of the caller", async () => {
        await visit("Hà Nội");
        await visit("Thừa Thiên Huế");
        const target = rows.find((r) => r.destination === "Hà Nội")._id;

        expect((await request(app).delete(`/recent-destinations/${target}`).set("Authorization", auth())).status).toBe(200);
        expect(await names()).toEqual(["Thừa Thiên Huế"]);
    });

    it("answers 404 for a malformed or unknown id", async () => {
        expect((await request(app).delete("/recent-destinations/abc").set("Authorization", auth())).status).toBe(404);
        expect((await request(app).delete("/recent-destinations/64b0000000000000000001ff").set("Authorization", auth())).status).toBe(404);
    });

    it("clears the caller's history only", async () => {
        await visit("Hà Nội");
        await visit("Thừa Thiên Huế", auth(OTHER));

        expect((await request(app).delete("/recent-destinations").set("Authorization", auth())).status).toBe(200);
        expect(await names()).toEqual([]);
        expect(await names(auth(OTHER))).toEqual(["Thừa Thiên Huế"]);
    });
});
