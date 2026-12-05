import { describe, expect, it } from "vitest";
import {
    CHAT_LANGUAGE_INSTRUCTION,
    currentLanguage,
    languageName,
    languageRule,
    parseLanguage,
    requestLanguage,
} from "../../src/utils/requestLanguage.js";

const within = (header, fn) => {
    let result;
    requestLanguage({ headers: { "accept-language": header } }, {}, () => {
        result = fn();
    });
    return result;
};

describe("requestLanguage", () => {
    it("reads the primary language of Accept-Language", () => {
        expect(parseLanguage("ja-JP,ja;q=0.9,en;q=0.8")).toBe("ja");
        expect(parseLanguage("pt_BR")).toBe("pt");
        expect(parseLanguage("fil")).toBe("fil");
        expect(parseLanguage("*")).toBeNull();
        expect(parseLanguage("<script>")).toBeNull();
        expect(parseLanguage(undefined)).toBeNull();
    });

    it("is Vietnamese without a header or outside a request", () => {
        expect(currentLanguage()).toBe("vi");
        expect(within(undefined, currentLanguage)).toBe("vi");
        expect(within(undefined, languageRule)).toBe("dùng tiếng Việt.");
    });

    it("asks the AI for the language of the user, for any language", () => {
        expect(within("th-TH", currentLanguage)).toBe("th");
        expect(within("sw", languageRule)).toContain("Swahili");
        expect(within("ar-EG", languageRule)).toContain("Arabic");
        expect(languageName("zz-invalid-code!")).toBeTruthy();
    });

    it("tells the chat to answer in the language of the message", () => {
        expect(CHAT_LANGUAGE_INSTRUCTION).toMatch(/same language as the user's latest message/);
    });
});
