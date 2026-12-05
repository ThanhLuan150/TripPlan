// HTTP-level tests of the AI translations of the app texts: public read, admin list / remove.
import request from "supertest";
import HttpError from "../../src/utils/HttpError.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/db.js", () => ({
    default: vi.fn(),
    connectDatabaseWithRetry: vi.fn(),
    isDatabaseConnected: vi.fn(),
    isDatabaseDown: vi.fn(),
    describeDbError: (err) => err.message,
}));
vi.mock("../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));
vi.mock("../../src/repositories/contentRepository.js", () => ({ default: { listPublishedShowcase: vi.fn(), listPublishedVideos: vi.fn() } }));
vi.mock("../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../src/services/i18nService.js", () => ({
    PLATFORMS: ["web", "mobile"],
    default: { getTranslation: vi.fn(), listTranslations: vi.fn(), removeTranslation: vi.fn() },
}));

const { default: app } = await import("../../src/app.js");
const db = await import("../../src/config/db.js");
const { default: userRepository } = await import("../../src/repositories/userRepository.js");
const { default: contentRepository } = await import("../../src/repositories/contentRepository.js");
const { default: activityLogService } = await import("../../src/services/activityLogService.js");
const { default: i18nService } = await import("../../src/services/i18nService.js");
const { generateAccessToken, generateRefreshToken } = await import("../../src/utils/jwt.js");

const ID = "64b000000000000000000001";
const tokenFor = () => `Bearer ${generateAccessToken({ _id: ID })}`;
const signIn = (role) =>
    userRepository.findById.mockResolvedValue({ _id: ID, username: "u", isActive: "active", role, refreshToken: generateRefreshToken({ _id: ID }) });

beforeEach(() => {
    vi.resetAllMocks();
    db.isDatabaseConnected.mockReturnValue(true);
    db.isDatabaseDown.mockReturnValue(false);
    contentRepository.listPublishedShowcase.mockResolvedValue([]);
    contentRepository.listPublishedVideos.mockResolvedValue([]);
});

describe("GET /i18n/:platform/:lang", () => {
    it("is public and returns the texts once they are ready", async () => {
        i18nService.getTranslation.mockResolvedValue({ status: "ready", data: { common: { cancel: "ยกเลิก" } } });

        const res = await request(app).get("/i18n/web/th");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: "ready", data: { common: { cancel: "ยกเลิก" } } });
        expect(res.headers["cache-control"]).toContain("max-age");
        expect(i18nService.getTranslation).toHaveBeenCalledWith("th", "web");
    });

    it("answers 202 while the AI is translating and 503 when it failed", async () => {
        i18nService.getTranslation.mockResolvedValueOnce({ status: "pending" }).mockResolvedValueOnce({ status: "failed" });

        expect((await request(app).get("/i18n/mobile/th")).status).toBe(202);
        const failed = await request(app).get("/i18n/mobile/th");
        expect(failed.status).toBe(503);
        expect(failed.body).toEqual({ status: "failed" });
    });

    it("passes the errors of the service (unknown language / platform)", async () => {
        i18nService.getTranslation.mockRejectedValue(new HttpError(404, "Language not supported"));

        const res = await request(app).get("/i18n/web/xx");

        expect(res.status).toBe(404);
    });
});

describe("admin translations", () => {
    it("needs an administrator", async () => {
        expect((await request(app).get("/admin/translations")).status).toBe(401);
        signIn("user");
        expect((await request(app).get("/admin/translations").set("Authorization", tokenFor())).status).toBe(403);
        expect((await request(app).delete("/admin/translations/web/th").set("Authorization", tokenFor())).status).toBe(403);
        expect(i18nService.removeTranslation).not.toHaveBeenCalled();
    });

    it("lists the stored translations", async () => {
        signIn("admin");
        i18nService.listTranslations.mockResolvedValue({ message: "Successfully", data: [{ lang: "th", platform: "web", stale: false }] });

        const res = await request(app).get("/admin/translations").set("Authorization", tokenFor());

        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([{ lang: "th", platform: "web", stale: false }]);
    });

    it("removes a translation and logs it", async () => {
        signIn("admin");
        i18nService.removeTranslation.mockResolvedValue({ message: "Translation removed" });

        const res = await request(app).delete("/admin/translations/web/th").set("Authorization", tokenFor());

        expect(res.status).toBe(200);
        expect(i18nService.removeTranslation).toHaveBeenCalledWith("th", "web");
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: "removeTranslation", target: "th (web)" }));
    });

    it("is 404 for a translation that does not exist", async () => {
        signIn("admin");
        i18nService.removeTranslation.mockRejectedValue(new HttpError(404, "Translation not found"));

        const res = await request(app).delete("/admin/translations/web/th").set("Authorization", tokenFor());

        expect(res.status).toBe(404);
        expect(activityLogService.record).not.toHaveBeenCalled();
    });
});
