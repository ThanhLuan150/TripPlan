// Languages the app can be translated into by the AI (on top of the ones shipped in the apps:
// vi, en, zh, ja, ko, fr). ISO 639 codes; the clients keep the same list with a country for the flag.
export const BUNDLED_LANGUAGES = ["vi", "en", "zh", "ja", "ko", "fr"];

export const AI_LANGUAGES = [
    "af", "am", "ar", "az", "be", "bg", "bn", "bs", "ca", "ceb", "cs", "cy", "da", "de", "el", "es", "et", "eu", "fa", "fi",
    "fil", "ga", "gl", "gu", "ha", "he", "hi", "hr", "hu", "hy", "id", "ig", "is", "it", "jv", "ka", "kk", "km", "kn", "ku",
    "ky", "lb", "lo", "lt", "lv", "mg", "mk", "ml", "mn", "mr", "ms", "mt", "my", "ne", "nl", "no", "pa", "pl", "ps", "pt",
    "ro", "ru", "rw", "sd", "si", "sk", "sl", "sn", "so", "sq", "sr", "su", "sv", "sw", "ta", "te", "tg", "th", "ti", "tk",
    "tr", "ug", "uk", "ur", "uz", "xh", "yo", "zu",
];

export const isAiLanguage = (code) => AI_LANGUAGES.includes(code);

export const languageEnglishName = (code) => {
    try {
        return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
    } catch {
        return code;
    }
};
