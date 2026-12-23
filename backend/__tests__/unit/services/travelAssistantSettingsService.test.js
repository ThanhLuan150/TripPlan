import { beforeEach, describe, expect, it, vi } from "vitest";
import service, { configuredModels } from "../../../src/services/travelAssistantSettingsService.js";
import settingsRepository from "../../../src/repositories/travelAssistantSettingsRepository.js";
import activityLogService from "../../../src/services/activityLogService.js";

vi.mock("../../../src/repositories/travelAssistantSettingsRepository.js", () => ({ default: { get: vi.fn(), save: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));

const admin = { _id: "a1", username: "root", fullname: "Root" };

beforeEach(() => {
    vi.resetAllMocks();
    settingsRepository.get.mockResolvedValue(null);
    settingsRepository.save.mockImplementation(async (update) => ({ ...update, updatedAt: new Date("2026-12-20T00:00:00Z") }));
});

describe("get", () => {
    it("is the defaults until an admin saves something", async () => {
        expect(await service.get()).toEqual({ enabled: true, hourlyLimit: 30, dailyLimit: 150, timeoutSeconds: 25, preferredModel: "", updatedAt: null, updatedBy: "" });
    });

    it("overlays what was saved, field by field", async () => {
        settingsRepository.get.mockResolvedValue({ enabled: false, hourlyLimit: 5, updatedBy: "root", updatedAt: new Date("2026-12-01T00:00:00Z") });
        expect(await service.get()).toMatchObject({ enabled: false, hourlyLimit: 5, dailyLimit: 150, updatedBy: "root", updatedAt: new Date("2026-12-01T00:00:00Z") });
    });
});

describe("configuredModels", () => {
    it("is the main model and its fallbacks from the server's .env, once each", () => {
        expect(configuredModels()).toEqual(["model-a", "model-b", "model-c"]);
    });
});

describe("update", () => {
    it("saves the changes with the admin's name and logs them", async () => {
        const result = await service.update(admin, { hourlyLimit: 10 });

        expect(settingsRepository.save).toHaveBeenCalledWith({ hourlyLimit: 10, updatedBy: "root" });
        expect(result).toMatchObject({ message: "Settings saved", settings: { hourlyLimit: 10, updatedBy: "root" } });
        expect(activityLogService.record).toHaveBeenCalledWith({ actor: admin, action: "updateTravelAssistant", target: "hourlyLimit=10", level: "info" });
    });

    it("names the admin by full name when there is no username, and by nothing when there is neither", async () => {
        await service.update({ fullname: "Root" }, { hourlyLimit: 11 });
        expect(settingsRepository.save).toHaveBeenLastCalledWith(expect.objectContaining({ updatedBy: "Root" }));
        await service.update(undefined, { hourlyLimit: 12 });
        expect(settingsRepository.save).toHaveBeenLastCalledWith(expect.objectContaining({ updatedBy: "" }));
    });

    it("saves only the fields that differ, so a repeated save changes and logs nothing", async () => {
        settingsRepository.get.mockResolvedValue({ hourlyLimit: 10, dailyLimit: 150 });
        const result = await service.update(admin, { hourlyLimit: 10, dailyLimit: 200 });
        expect(settingsRepository.save).toHaveBeenCalledWith({ dailyLimit: 200, updatedBy: "root" });
        expect(result.message).toBe("Settings saved");

        settingsRepository.save.mockClear();
        activityLogService.record.mockClear();
        expect((await service.update(admin, { hourlyLimit: 10 })).message).toBe("Settings unchanged");
        expect(settingsRepository.save).not.toHaveBeenCalled();
        expect(activityLogService.record).not.toHaveBeenCalled();
    });

    it("accepts one of the configured models, or an empty name for the usual order", async () => {
        await service.update(admin, { preferredModel: " model-b " });
        expect(settingsRepository.save).toHaveBeenLastCalledWith(expect.objectContaining({ preferredModel: "model-b" }));
        settingsRepository.get.mockResolvedValue({ preferredModel: "model-b" });
        await service.update(admin, { preferredModel: "" });
        expect(settingsRepository.save).toHaveBeenLastCalledWith(expect.objectContaining({ preferredModel: "" }));
    });

    it("switching it off is a warning in the log", async () => {
        await service.update(admin, { enabled: false });
        expect(activityLogService.record).toHaveBeenCalledWith(expect.objectContaining({ level: "warning", target: "enabled=false" }));
    });

    it.each([
        [{ dailyLimit: 20 }, { hourlyLimit: 30 }, true],
        [{ hourlyLimit: 40 }, { dailyLimit: 30 }, true],
        [{ hourlyLimit: 10, dailyLimit: 10 }, {}, false],
    ])("checks the daily limit against the saved hourly one: %j with %j saved", async (body, saved, refused) => {
        settingsRepository.get.mockResolvedValue(saved);
        const outcome = await service.update(admin, body).then(() => "ok", (e) => e.body.code);
        expect(outcome).toBe(refused ? "INVALID_LIMITS" : "ok");
    });

    it("refuses anything else without saving: no object, nothing to change, wrong types and ranges", async () => {
        for (const body of [undefined, null, "x", []]) {
            await expect(service.update(admin, body)).rejects.toMatchObject({ status: 400, body: { code: "INVALID_BODY" } });
        }
        await expect(service.update(admin, { unknown: 1 })).rejects.toMatchObject({ body: { code: "NO_SETTINGS" } });
        await expect(service.update(admin, { enabled: 1 })).rejects.toMatchObject({ body: { code: "INVALID_SETTINGS" } });
        await expect(service.update(admin, { timeoutSeconds: 3 })).rejects.toMatchObject({ body: { code: "INVALID_SETTINGS" } });
        await expect(service.update(admin, { preferredModel: "gpt" })).rejects.toMatchObject({ body: { code: "INVALID_MODEL" } });
        await expect(service.update(admin, { preferredModel: null })).rejects.toMatchObject({ body: { code: "INVALID_MODEL" } });
        expect(settingsRepository.save).not.toHaveBeenCalled();
    });
});
