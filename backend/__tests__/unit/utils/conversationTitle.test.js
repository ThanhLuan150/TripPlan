import { describe, expect, it } from "vitest";
import extractTitle from "../../../src/utils/conversationTitle.js";

describe("extractTitle", () => {
    it("keeps a short message as it is, on one line", () => {
        expect(extractTitle("  Tối nay\n  làm gì?  ")).toBe("Tối nay làm gì?");
    });

    it("cuts a long message on a word and adds an ellipsis", () => {
        const title = extractTitle("Hôm nay trời mưa nên tôi muốn biết có nơi nào trong nhà đáng đi ở Đà Lạt không nhỉ");
        expect(title.endsWith("…")).toBe(true);
        expect(title.length).toBeLessThanOrEqual(61);
        expect(title).not.toMatch(/\s…$/);
    });

    it("cuts in the middle of a very long word", () => {
        expect(extractTitle("a".repeat(100))).toBe(`${"a".repeat(60)}…`);
    });

    it("gives an empty title for nothing", () => {
        expect(extractTitle(undefined)).toBe("");
        expect(extractTitle("   ")).toBe("");
    });
});
