import { beforeEach, describe, expect, it, vi } from "vitest";
import travelPreferenceService, { MAX_NOTES_LENGTH } from "../../../src/services/travelPreferenceService.js";
import userRepository from "../../../src/repositories/userRepository.js";

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));

const USER = "64b000000000000000000001";

beforeEach(() => {
    vi.resetAllMocks();
});

describe("get", () => {
    it("returns an empty set for an account without preferences", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        await expect(travelPreferenceService.get(USER)).resolves.toEqual({ preferences: { categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: [], notes: "", updatedAt: null, skipped: false } });
        expect(userRepository.findById).toHaveBeenCalledWith(USER);
    });

    it("returns the stored preferences in a stable category order", async () => {
        const updatedAt = new Date("2026-03-01");
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: ["food", "nature"], notes: "ít người", updatedAt } });
        const { preferences } = await travelPreferenceService.get(USER);
        expect(preferences).toMatchObject({ categories: ["nature", "food"], notes: "ít người", updatedAt, skipped: false });
    });
});

describe("validate", () => {
    const { validate } = travelPreferenceService;

    it("keeps only known categories, deduplicated and ordered, and trims the notes", () => {
        expect(validate({ categories: ["food", "nature", "food"], notes: "  yên tĩnh  " })).toEqual({ categories: ["nature", "food"], notes: "yên tĩnh" });
    });

    it("accepts one field alone", () => {
        expect(validate({ notes: "x" })).toEqual({ notes: "x" });
        expect(validate({ categories: [] })).toEqual({ categories: [] });
    });

    it.each([
        [null],
        [[]],
        ["nature"],
        [{}],
        [{ categories: "nature" }],
        [{ categories: [1] }],
        [{ categories: ["beach"] }],
        [{ notes: 5 }],
        [{ notes: "x".repeat(MAX_NOTES_LENGTH + 1) }],
    ])("rejects %j", (body) => {
        expect(() => validate(body)).toThrowError(expect.objectContaining({ status: 400 }));
    });

    it("accepts notes of exactly the maximum length", () => {
        expect(validate({ notes: "x".repeat(MAX_NOTES_LENGTH) }).notes).toHaveLength(MAX_NOTES_LENGTH);
    });
});

describe("save", () => {
    it("stores the preferences on the caller's own account", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        userRepository.updateById.mockResolvedValue({});

        const result = await travelPreferenceService.save(USER, { categories: ["culture", "food"], notes: "chợ đêm" });

        expect(userRepository.updateById).toHaveBeenCalledWith(USER, {
            travelPreferences: expect.objectContaining({ categories: ["food", "culture"], notes: "chợ đêm", updatedAt: expect.any(Date) }),
        });
        expect(result.preferences).toMatchObject({ categories: ["food", "culture"], notes: "chợ đêm" });
    });

    it("updates only what was sent and keeps the rest", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: ["nature"], notes: "biển" } });

        await travelPreferenceService.save(USER, { categories: ["shopping"] });
        expect(userRepository.updateById.mock.calls[0][1].travelPreferences).toMatchObject({ categories: ["shopping"], notes: "biển" });

        await travelPreferenceService.save(USER, { notes: "núi" });
        expect(userRepository.updateById.mock.calls[1][1].travelPreferences).toMatchObject({ categories: ["nature"], notes: "núi" });
    });

    it("saves the new groups, ordered and deduplicated, and keeps the other groups", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: ["nature"], cuisines: ["cafe"], notes: "" } });
        const { preferences } = await travelPreferenceService.save(USER, {
            travelStyles: ["luxury", "adventure", "luxury"],
            activities: ["hiking"],
            destinationTypes: ["island", "beach"],
        });
        expect(preferences).toMatchObject({
            categories: ["nature"],
            travelStyles: ["adventure", "luxury"],
            cuisines: ["cafe"],
            activities: ["hiking"],
            destinationTypes: ["beach", "island"],
        });
    });

    it("can empty one group while another remains, but never the whole set", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { cuisines: ["cafe"], activities: ["spa"] } });
        const { preferences } = await travelPreferenceService.save(USER, { cuisines: [] });
        expect(preferences).toMatchObject({ cuisines: [], activities: ["spa"] });
        userRepository.findById.mockResolvedValue({ travelPreferences: { cuisines: ["cafe"] } });
        await expect(travelPreferenceService.save(USER, { cuisines: [] })).rejects.toMatchObject({ status: 400 });
    });

    it("ends the skipped state when preferences are saved", async () => {
        userRepository.findById.mockResolvedValue({ preferencesSkippedAt: new Date() });
        await travelPreferenceService.save(USER, { cuisines: ["bbq"] });
        expect(userRepository.updateById.mock.calls[0][1]).toMatchObject({ preferencesSkippedAt: null });
    });

    it("refuses to save an empty set (delete is the way to clear)", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: ["nature"], notes: "" } });
        await expect(travelPreferenceService.save(USER, { categories: [] })).rejects.toMatchObject({ status: 400 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it.each([
        [{ travelStyles: ["beach"] }],
        [{ cuisines: ["sushi"] }],
        [{ activities: "hiking" }],
        [{ destinationTypes: [3] }],
    ])("rejects %j", async (body) => {
        await expect(travelPreferenceService.save(USER, body)).rejects.toMatchObject({ status: 400 });
    });

    it("rejects invalid input before touching the database", async () => {
        await expect(travelPreferenceService.save(USER, { categories: ["beach"] })).rejects.toMatchObject({ status: 400 });
        expect(userRepository.findById).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown account", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(travelPreferenceService.save(USER, { notes: "x" })).rejects.toMatchObject({ status: 404 });
    });
});

describe("clear", () => {
    it("removes the preferences of the caller", async () => {
        userRepository.updateById.mockResolvedValue({ _id: USER });
        const result = await travelPreferenceService.clear(USER);
        expect(userRepository.updateById).toHaveBeenCalledWith(USER, { $unset: { travelPreferences: 1 } });
        expect(result.preferences).toEqual({ categories: [], travelStyles: [], cuisines: [], activities: [], destinationTypes: [], notes: "", updatedAt: null, skipped: false });
    });

    it("answers 404 for an unknown account", async () => {
        userRepository.updateById.mockResolvedValue(null);
        await expect(travelPreferenceService.clear(USER)).rejects.toMatchObject({ status: 404 });
    });
});

describe("skip", () => {
    it("remembers that the user skipped, on their own account", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        const result = await travelPreferenceService.skip(USER);
        expect(userRepository.updateById).toHaveBeenCalledWith(USER, { preferencesSkippedAt: expect.any(Date) });
        expect(result.preferences).toMatchObject({ skipped: true, categories: [] });
    });

    it("reports skipped on get and writes nothing twice", async () => {
        userRepository.findById.mockResolvedValue({ preferencesSkippedAt: new Date() });
        expect((await travelPreferenceService.get(USER)).preferences.skipped).toBe(true);
        await travelPreferenceService.skip(USER);
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("does nothing when preferences already exist", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { cuisines: ["cafe"] } });
        const result = await travelPreferenceService.skip(USER);
        expect(userRepository.updateById).not.toHaveBeenCalled();
        expect(result.preferences).toMatchObject({ cuisines: ["cafe"], skipped: false });
    });

    it("answers 404 for an unknown account", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(travelPreferenceService.skip(USER)).rejects.toMatchObject({ status: 404 });
    });
});

describe("promptSection", () => {
    it("is empty without preferences, so the AI works as before", async () => {
        userRepository.findById.mockResolvedValue({});
        await expect(travelPreferenceService.promptSection(USER)).resolves.toBe("");
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: [], notes: "" } });
        await expect(travelPreferenceService.promptSection(USER)).resolves.toBe("");
        userRepository.findById.mockResolvedValue(null);
        await expect(travelPreferenceService.promptSection(USER)).resolves.toBe("");
    });

    it("lists the categories and the note, as data that never beats the request", async () => {
        userRepository.findById.mockResolvedValue({ travelPreferences: { categories: ["nature", "food"], notes: 'thích """yên tĩnh"""' } });
        const section = await travelPreferenceService.promptSection(USER);
        expect(section).toContain("thiên nhiên");
        expect(section).toContain("ẩm thực");
        expect(section).not.toContain("văn hóa");
        expect(section).toContain("'''yên tĩnh'''");
        expect(section).toContain("ƯU TIÊN yêu cầu ở trên");
    });

    it("lists the new groups too", async () => {
        userRepository.findById.mockResolvedValue({
            travelPreferences: { travelStyles: ["adventure"], cuisines: ["seafood"], activities: ["hiking"], destinationTypes: ["island"] },
        });
        const section = await travelPreferenceService.promptSection(USER);
        for (const text of ["Loại hình du lịch: phiêu lưu", "Ẩm thực: hải sản", "Hoạt động: đi bộ đường dài", "Loại điểm đến: đảo"]) {
            expect(section).toContain(text);
        }
    });

    it("never fails the AI request when the preferences cannot be read", async () => {
        userRepository.findById.mockRejectedValue(new Error("db down"));
        await expect(travelPreferenceService.promptSection(USER)).resolves.toBe("");
    });
});
