import { AsyncLocalStorage } from "node:async_hooks";

// The language of the person using the app, so the AI answers in it (any language in the world).
// The client sends it as Accept-Language (its UI language); the middleware keeps it for the request,
// so the prompt builders can read it without passing it through every service.
const storage = new AsyncLocalStorage();
const DEFAULT_LANGUAGE = "vi";

// "ja-JP,ja;q=0.9" -> "ja"; anything that is not a language code -> null.
export const parseLanguage = (header) => {
    const first = String(header ?? "").split(",")[0].split(";")[0].trim().split(/[-_]/)[0].toLowerCase();
    return /^[a-z]{2,3}$/.test(first) ? first : null;
};

export const requestLanguage = (req, res, next) => {
    storage.run({ language: parseLanguage(req.headers["accept-language"]) ?? DEFAULT_LANGUAGE }, next);
};

export const currentLanguage = () => storage.getStore()?.language ?? DEFAULT_LANGUAGE;

// English name of a language code ("ja" -> "Japanese"); the code itself if the runtime does not know it.
export const languageName = (code) => {
    try {
        return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
    } catch {
        return code;
    }
};

// Sentence for the prompts: which language the text fields of the answer are written in.
// JSON keys, numbers and the place names the map must find stay as the prompt asks.
export const languageRule = () => {
    const code = currentLanguage();
    return code === "vi"
        ? "dùng tiếng Việt."
        : `viết mọi trường văn bản (mô tả, tiêu đề, tên hoạt động, lý do, giả định) bằng ngôn ngữ ${languageName(code)} (mã ${code}); khóa JSON giữ nguyên.`;
};

// System instruction of the free chat: answer in the language the user writes in.
export const CHAT_LANGUAGE_INSTRUCTION =
    "Always reply in the same language as the user's latest message (any language in the world). If the message gives no clue, reply in the user's app language.";
