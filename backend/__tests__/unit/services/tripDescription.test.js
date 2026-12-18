import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({
    default: { setDescription: vi.fn(), existsActiveWithName: vi.fn(), create: vi.fn(), updateById: vi.fn() },
}));
vi.mock("../../../src/repositories/tripDayRepository.js", () => ({ default: { create: vi.fn() } }));
vi.mock("../../../src/repositories/challengeRepository.js", () => ({ default: {} }));
vi.mock("../../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));

const { default: repo } = await import("../../../src/repositories/tripPlanRepository.js");
const { default: tripService, cleanDescription, MAX_DESCRIPTION } = await import("../../../src/services/tripService.js");

beforeEach(() => vi.resetAllMocks());

describe("cleanDescription", () => {
    it("trims the text, accepts nothing / blank as 'no description' and refuses other values", () => {
        expect(cleanDescription("  a week in Huế \r\n ")).toBe("a week in Huế");
        expect(cleanDescription(undefined)).toBe("");
        expect(cleanDescription(null)).toBe("");
        expect(cleanDescription("   ")).toBe("");
        expect(() => cleanDescription(5)).toThrow(expect.objectContaining({ status: 400 }));
        expect(() => cleanDescription({ $ne: "" })).toThrow(expect.objectContaining({ status: 400 }));
        expect(() => cleanDescription("x".repeat(MAX_DESCRIPTION + 1))).toThrow(expect.objectContaining({ status: 400 }));
        expect(cleanDescription("x".repeat(MAX_DESCRIPTION))).toHaveLength(MAX_DESCRIPTION);
    });
});

describe("tripService.setDescription", () => {
    it("saves the cleaned text on the trip and answers it", async () => {
        const res = await tripService.setDescription({ _id: "t1" }, "  quiet days ");

        expect(repo.setDescription).toHaveBeenCalledWith("t1", "quiet days");
        expect(res).toMatchObject({ tripId: "t1", description: "quiet days" });
    });

    it("a blank text removes it, a bad one changes nothing", async () => {
        await tripService.setDescription({ _id: "t1" }, "");
        expect(repo.setDescription).toHaveBeenCalledWith("t1", "");

        repo.setDescription.mockClear();
        await expect(tripService.setDescription({ _id: "t1" }, 42)).rejects.toMatchObject({ status: 400 });
        expect(repo.setDescription).not.toHaveBeenCalled();
    });
});
