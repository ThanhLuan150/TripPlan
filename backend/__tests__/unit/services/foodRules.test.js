// AI-010 pure rules: dietary matching, the safety-promise filter, menu validation and the retention job.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { alternatives, evaluate, flagsOf, mentions } from "../../../src/services/dietaryCompatibility.js";
import { promisesSafety, toIngredients, validateMenu } from "../../../src/services/foodAiService.js";
import service from "../../../src/services/foodIntelligenceService.js";
import { startMenuImageRetentionScheduler, stopMenuImageRetentionScheduler, tick } from "../../../src/services/menuImageRetentionScheduler.js";

vi.mock("../../../src/services/foodIntelligenceService.js", () => ({ default: { purgeExpiredImages: vi.fn() } }));

beforeEach(() => vi.resetAllMocks());

const ingredient = (name, extra = {}) => ({ name, english: name, source: "menu", flags: [], ...extra });
const dish = (ingredients, extra = {}) => ({ _id: "1", name: "Dish", description: "", ingredients, confidence: 0.9, ...extra });

describe("dietary matching", () => {
    it("matches whole words and plurals, in any script", () => {
        expect(mentions("Roasted peanuts", "peanut")).toBe(true);
        expect(mentions("eggplant", "egg")).toBe(false);
        expect(mentions("Gỏi đậu phộng", "đậu phộng")).toBe(true);
        expect(mentions("花生酱", "花生")).toBe(true);
        expect(mentions("anything", "  ")).toBe(false);
        expect(mentions("a+b sauce", "a+b")).toBe(true);
    });

    it("adds flags from the English name when the AI forgot them", () => {
        expect([...flagsOf(ingredient("bacon"))]).toContain("pork");
        expect([...flagsOf(ingredient("shrimp"))]).toContain("shellfish");
        expect([...flagsOf(ingredient("butter"))]).toContain("dairy");
        expect([...flagsOf(ingredient("coconut milk"))]).not.toContain("dairy");
        expect([...flagsOf(ingredient("peanut butter"))]).not.toContain("dairy");
    });

    it("never calls a dish safe: unknown when too little is known", () => {
        const prefs = { preferenceType: ["gluten_free"], excludedIngredients: [] };
        expect(evaluate(dish([]), prefs).status).toBe("unknown");
        expect(evaluate(dish([ingredient("rice")], { confidence: 0.2 }), prefs).status).toBe("unknown");
        expect(evaluate(dish([ingredient("rice")]), prefs).status).toBe("no_conflict_found");
        expect(evaluate(dish([ingredient("wheat")]), prefs).status).toBe("conflict");
        expect(evaluate(dish([ingredient("wheat")]), {}).status).toBe("not_checked");
    });

    it("prefers the printed reason over a guessed one for the same ingredient", () => {
        const result = evaluate(dish([ingredient("pork", { source: "inferred", certainty: "possible" }), ingredient("Pork")]), { preferenceType: ["halal", "dairy_free"] });
        expect(result.reasons).toEqual([expect.objectContaining({ ingredient: "Pork", source: "menu" })]);
    });

    it("offers at most three other dishes, the same category first", () => {
        const menu = [1, 2, 3, 4, 5].map((n) => dish([ingredient("rice")], { _id: String(n), position: n, category: n > 3 ? "Soup" : "Main" }));
        expect(alternatives({ _id: "9", category: "Soup" }, menu, { preferenceType: ["vegan"] }).map((d) => d._id)).toEqual(["4", "5", "1"]);
    });
});

describe("menu answer checks", () => {
    it.each(["Totally safe.", "Guaranteed to be nut free", "Bạn có thể ăn yên tâm", "Tuyệt đối không chứa đậu phộng"])("sees the promise %j", (value) => {
        expect(promisesSafety(value)).toBe(true);
    });

    it.each(["I cannot say it is allergen-free.", "Ask whether it is completely safe.", "Không thể chắc chắn an toàn.", "It contains beef."])("allows %j", (value) => {
        expect(promisesSafety(value)).toBe(false);
    });

    it("keeps one entry per ingredient and caps the list", () => {
        const raw = { listedIngredients: [{ name: "Rice", asWritten: "rice" }, { name: "" }], inferredIngredients: [{ name: "rice" }, { name: "" }, ...Array.from({ length: 30 }, (_, i) => ({ name: `x${i}` }))] };
        const result = toIngredients(raw, "Fried rice");
        expect(result).toHaveLength(20);
        expect(result[0]).toMatchObject({ name: "Rice", source: "menu" });
        expect(toIngredients(undefined, "")).toEqual([]);
    });

    it("drops bad values", () => {
        const { dishes } = validateMenu({ dishes: [{ name: "A", price: { text: "5", amount: null, currency: "dollars" }, confidence: "high", cookingMethod: "completely safe" }, ...Array.from({ length: 80 }, () => ({ name: "B" }))] });
        expect(dishes).toHaveLength(60);
        expect(dishes[0]).toMatchObject({ confidence: 0, cookingMethod: "", estimatedPrice: { text: "5" } });
        expect(() => validateMenu({})).toThrow(/No menu/);
    });
});

describe("photo retention job", () => {
    it("purges, never overlaps and survives a failure", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        service.purgeExpiredImages.mockResolvedValueOnce(2);
        const running = tick();
        expect(await tick()).toBe(0);
        expect(await running).toBe(2);
        expect(log).toHaveBeenCalledWith("[food] 2 expired menu photo(s) deleted");
        service.purgeExpiredImages.mockRejectedValueOnce(new Error("down"));
        expect(await tick()).toBe(0);
        expect(error).toHaveBeenCalledWith("[food] down");
    });

    it("starts once and can be stopped", () => {
        expect(startMenuImageRetentionScheduler()).toBe(true);
        expect(startMenuImageRetentionScheduler()).toBe(false);
        stopMenuImageRetentionScheduler();
        expect(startMenuImageRetentionScheduler()).toBe(true);
        stopMenuImageRetentionScheduler();
    });
});
