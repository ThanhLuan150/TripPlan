import i18nService from "../services/i18nService.js";

// Translates the web and mobile texts into every language the apps do not ship, with the AI, and stores
// the result, so nobody waits for the AI when they choose a language. Safe to run again: translations that
// are stored and up to date are skipped.
//   npm run i18n:warm                       -> all languages, web + mobile
//   npm run i18n:warm -- th id vi-VN        -> only these language codes
//   npm run i18n:warm -- --platform=web     -> only the web texts
const warmTranslations = async () => {
    const args = process.argv.slice(3);
    const platform = args.find((a) => a.startsWith("--platform="))?.split("=")[1];
    const languages = args.filter((a) => !a.startsWith("--"));
    const summary = await i18nService.warmAll({
        languages: languages.length ? languages : undefined,
        platforms: platform ? [platform] : undefined,
        onProgress: ({ lang, platform: p, status, error }) =>
            console.log(`[i18n] ${lang} ${p}: ${status}${error ? ` (${error})` : ""}`),
    });
    console.log(`[i18n] done ${summary.done}, already up to date ${summary.skipped}, failed ${summary.failed}`);
    if (summary.failed > 0) {
        console.log("[i18n] run the same command again later to retry the failed ones (the AI quota may be used up)");
        process.exitCode = 1;
    }
};

export default warmTranslations;
