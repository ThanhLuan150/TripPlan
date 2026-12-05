import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/utils/gemini.js", () => ({ startChat: vi.fn(), getResponseText: vi.fn() }));
vi.mock("../../../src/repositories/translationRepository.js", () => ({
    default: { find: vi.fn(), save: vi.fn(), list: vi.fn(), remove: vi.fn() },
}));

const { startChat, getResponseText } = await import("../../../src/utils/gemini.js");
const { default: translationRepository } = await import("../../../src/repositories/translationRepository.js");
const { default: i18nService, collectStrings, rebuild, acceptTranslation, translateTexts } = await import(
    "../../../src/services/i18nService.js"
);
const { AI_LANGUAGES, BUNDLED_LANGUAGES, isAiLanguage } = await import("../../../src/utils/worldLanguages.js");

const NEWLINE = String.fromCharCode(10);
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));

// The AI "translates" every value by prefixing it with the language code.
const fakeAi = () => {
    const sendMessage = vi.fn(async (prompt) => prompt);
    startChat.mockReturnValue({ sendMessage });
    getResponseText.mockImplementation((prompt) => {
        const input = JSON.parse(prompt.trim().split(NEWLINE).pop());
        return JSON.stringify(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, `xx ${v}`])));
    });
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("source texts", () => {
    it("are the same as the English files of the web and mobile apps", () => {
        expect(read("../../../src/locales/web.en.json")).toEqual(read("../../../../web/src/locales/en.json"));
        expect(read("../../../src/locales/mobile.en.json")).toEqual(read("../../../../mobile/src/i18n/en.json"));
    });

    it("lists languages that are not shipped with the apps", () => {
        expect(AI_LANGUAGES.some((code) => BUNDLED_LANGUAGES.includes(code))).toBe(false);
        expect(new Set(AI_LANGUAGES).size).toBe(AI_LANGUAGES.length);
        expect(isAiLanguage("th")).toBe(true);
        expect(isAiLanguage("xx")).toBe(false);
    });
});

describe("collectStrings / rebuild", () => {
    it("keeps the structure, arrays included", () => {
        const source = { a: "one", b: { c: "two", d: ["three", "four"] }, e: 5 };
        const strings = collectStrings(source);
        expect(strings).toEqual(["one", "two", "three", "four"]);
        const it = strings.map((s) => s.toUpperCase())[Symbol.iterator]();
        expect(rebuild(source, () => it.next().value)).toEqual({ a: "ONE", b: { c: "TWO", d: ["THREE", "FOUR"] }, e: 5 });
    });
});

describe("acceptTranslation", () => {
    it("keeps the placeholders or falls back to the English text", () => {
        expect(acceptTranslation("Hi {{name}}", "Chào {{name}}")).toBe("Chào {{name}}");
        expect(acceptTranslation("Hi {{name}}", "Chào {{ten}}")).toBe("Hi {{name}}");
        expect(acceptTranslation("Hi", "")).toBe("Hi");
        expect(acceptTranslation("Hi", 5)).toBe("Hi");
    });
});

describe("translateTexts", () => {
    it("translates every string of a platform in chunks", async () => {
        fakeAi();
        const data = await translateTexts("th", "mobile");
        const english = read("../../../src/locales/mobile.en.json");
        expect(collectStrings(data)).toHaveLength(collectStrings(english).length);
        expect(collectStrings(data).every((s) => s.startsWith("xx "))).toBe(true);
        expect(startChat.mock.calls[0][0]).toMatchObject({ temperature: 0.2 });
    });

    it("uses the English text of a string the AI left out or broke", async () => {
        startChat.mockReturnValue({ sendMessage: vi.fn(async (prompt) => prompt) });
        getResponseText.mockImplementation((prompt) => {
            const input = JSON.parse(prompt.trim().split(NEWLINE).pop());
            return JSON.stringify(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, k === "0" ? "" : v])));
        });
        const data = await translateTexts("th", "mobile");
        expect(collectStrings(data)[0]).toBe(collectStrings(read("../../../src/locales/mobile.en.json"))[0]);
    });

    it("gives up after the retries when the AI never answers in JSON", async () => {
        startChat.mockReturnValue({ sendMessage: vi.fn() });
        getResponseText.mockReturnValue("not json");
        await expect(translateTexts("th", "mobile")).rejects.toMatchObject({ status: 502 });
        expect(getResponseText).toHaveBeenCalledTimes(3);
    });
});

describe("getTranslation", () => {
    it("rejects an unknown platform and an unsupported language", async () => {
        await expect(i18nService.getTranslation("th", "desktop")).rejects.toMatchObject({ status: 400 });
        await expect(i18nService.getTranslation("vi", "web")).rejects.toMatchObject({ status: 404 });
        await expect(i18nService.getTranslation("xx", "web")).rejects.toMatchObject({ status: 404 });
    });

    it("starts one job, answers pending, then serves the stored translation", async () => {
        fakeAi();
        translationRepository.find.mockResolvedValue(null);
        translationRepository.save.mockResolvedValue({});
        expect(await i18nService.getTranslation("sw", "mobile")).toEqual({ status: "pending" });
        expect(await i18nService.getTranslation("sw", "mobile")).toEqual({ status: "pending" });
        await vi.waitFor(() => expect(translationRepository.save).toHaveBeenCalledTimes(1));
        expect(translationRepository.save.mock.calls[0].slice(0, 2)).toEqual(["sw", "mobile"]);

        const [, , hash, data] = translationRepository.save.mock.calls[0];
        translationRepository.find.mockResolvedValue({ sourceHash: hash, data });
        expect(await i18nService.getTranslation("sw", "mobile")).toEqual({ status: "ready", data });
    });

    it("makes the translation again when the English texts changed", async () => {
        fakeAi();
        translationRepository.find.mockResolvedValue({ sourceHash: "old", data: {} });
        translationRepository.save.mockResolvedValue({});
        expect(await i18nService.getTranslation("ne", "mobile")).toEqual({ status: "pending" });
        await vi.waitFor(() => expect(translationRepository.save).toHaveBeenCalled());
    });

    it("answers failed for a minute after the AI failed", async () => {
        startChat.mockReturnValue({ sendMessage: vi.fn() });
        getResponseText.mockReturnValue(null);
        translationRepository.find.mockResolvedValue(null);
        vi.spyOn(console, "error").mockImplementation(() => {});
        expect(await i18nService.getTranslation("lo", "mobile")).toEqual({ status: "pending" });
        await vi.waitFor(async () => expect(await i18nService.getTranslation("lo", "mobile")).toEqual({ status: "failed" }));
        expect(translationRepository.save).not.toHaveBeenCalled();
    });
});

describe("admin", () => {
    it("lists the stored translations and marks the stale ones", async () => {
        translationRepository.list.mockResolvedValue([{ lang: "th", platform: "web", sourceHash: "old", createdAt: new Date(0) }]);
        const { data } = await i18nService.listTranslations();
        expect(data).toEqual([{ lang: "th", platform: "web", createdAt: new Date(0), stale: true }]);
    });

    it("removes a stored translation, 404 when there is none", async () => {
        translationRepository.remove.mockResolvedValueOnce({ deletedCount: 1 }).mockResolvedValueOnce({ deletedCount: 0 });
        expect(await i18nService.removeTranslation("th", "web")).toEqual({ message: "Translation removed" });
        await expect(i18nService.removeTranslation("th", "web")).rejects.toMatchObject({ status: 404 });
        await expect(i18nService.removeTranslation("xx", "web")).rejects.toMatchObject({ status: 404 });
        await expect(i18nService.removeTranslation("th", "desktop")).rejects.toMatchObject({ status: 404 });
    });
});

describe("warmAll", () => {
    it("translates and stores every missing language, skips the up to date ones and goes on after a failure", async () => {
        fakeAi();
        translationRepository.save.mockResolvedValue({});
        translationRepository.find.mockImplementation(async (lang, platform) =>
            lang === "th" && platform === "web" ? { sourceHash: (await captureHash()) } : null);
        const progress = [];

        // the stored Thai web texts are fresh only if their hash is the current one: learn it from a first save
        async function captureHash() {
            if (!captureHash.hash) {
                await i18nService.warmAll({ languages: ["id"], platforms: ["web"] });
                captureHash.hash = translationRepository.save.mock.calls[0][2];
                translationRepository.save.mockClear();
            }
            return captureHash.hash;
        }

        const summary = await i18nService.warmAll({ languages: ["th", "sw", "xx"], platforms: ["web", "mobile", "desktop"], onProgress: (p) => progress.push(`${p.lang}:${p.platform}:${p.status}`) });

        expect(progress).toEqual(["th:web:skipped", "th:mobile:done", "sw:web:done", "sw:mobile:done"]);
        expect(summary).toEqual({ done: 3, skipped: 1, failed: 0 });
    });

    it("counts a language the AI could not translate as failed", async () => {
        startChat.mockReturnValue({ sendMessage: vi.fn() });
        getResponseText.mockReturnValue(null);
        translationRepository.find.mockResolvedValue(null);
        const statuses = [];

        const summary = await i18nService.warmAll({ languages: ["lo"], platforms: ["mobile"], onProgress: (p) => statuses.push(p.status) });

        expect(summary).toEqual({ done: 0, skipped: 0, failed: 1 });
        expect(statuses).toEqual(["failed"]);
        expect(translationRepository.save).not.toHaveBeenCalled();
    });
});
