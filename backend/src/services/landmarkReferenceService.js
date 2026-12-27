import axios from "axios";
import env from "../config/env.js";
import repository from "../repositories/landmarkAdminRepository.js";
import { plain, sameLandmark } from "./landmarkRules.js";

// AI-014: where the facts about a landmark come from. The admin's approved sources first, then the public
// encyclopedia (Wikipedia API, no key). A lookup that fails only means fewer facts, never an error.

const TIMEOUT_MS = 8000;
const MAX_EXCERPT = 6000;
const NEARBY_M = 5000;
const NEARBY_MAX = 8;
const HEADERS = { "User-Agent": "TripPlan-app/1.0 (landmark reference lookup)" };
const WIKI_LANGUAGES = ["en", "vi"];

const call = async (lang, params) => {
    const url = `${env.wikipediaUrl.replace("{lang}", lang)}/w/api.php`;
    const { data } = await axios.get(url, { params: { format: "json", formatversion: 2, ...params }, headers: HEADERS, timeout: TIMEOUT_MS });
    return data?.query ?? {};
};

const article = async (lang, names) => {
    const query = await call(lang, {
        action: "query", generator: "search", gsrsearch: names[0], gsrlimit: 1,
        prop: "extracts|coordinates|info", explaintext: 1, inprop: "url",
    });
    const page = query.pages?.[0];
    if (!page?.extract || !sameLandmark(page.title, names)) return null;
    return page;
};

const nearbyOf = async (lang, page) => {
    const at = page.coordinates?.[0];
    if (!at) return [];
    const query = await call(lang, { action: "query", list: "geosearch", gscoord: `${at.lat}|${at.lon}`, gsradius: NEARBY_M, gslimit: NEARBY_MAX + 1 });
    return (query.geosearch ?? [])
        .filter((place) => place.pageid !== page.pageid)
        .slice(0, NEARBY_MAX)
        .map((place) => ({ name: place.title, distanceM: Math.round(place.dist), url: `${env.wikipediaUrl.replace("{lang}", lang)}/?curid=${place.pageid}` }));
};

const fromWikipedia = async (candidate, language) => {
    const own = WIKI_LANGUAGES.includes(language) ? language : "en";
    // the person's language first, then English, which covers far more places
    const tries = [[own, [candidate.landmarkName, candidate.englishName]], ...(own === "en" ? [] : [["en", [candidate.englishName || candidate.landmarkName, candidate.landmarkName]]])];
    for (const [lang, names] of tries) {
        try {
            const page = await article(lang, names.filter(Boolean));
            if (!page) continue;
            const source = { id: `wiki-${lang}-${page.pageid}`, type: "wikipedia", name: page.title, publisher: "Wikipedia", url: page.fullurl, excerpt: page.extract.slice(0, MAX_EXCERPT) };
            const nearby = await nearbyOf(lang, page).catch(() => []);
            return { source, nearby };
        } catch (err) {
            console.error(`[landmark] reference lookup failed: ${err.message}`);
        }
    }
    return null;
};

const covers = (source, candidate) => {
    const names = [candidate.landmarkName, candidate.englishName].map(plain).filter(Boolean);
    return source.landmarks.map(plain).some((known) => names.includes(known));
};

// -> { sources: [{ id, type, name, publisher, url, excerpt }], nearby: [] }
const retrieve = async (candidate, language, settings) => {
    const curated = (await repository.findActiveSources())
        .filter((source) => covers(source, candidate))
        .slice(0, 5)
        .map((source) => ({ id: String(source._id), type: "curated", name: source.name, publisher: source.publisher, url: source.url, excerpt: source.information }));
    const wiki = settings.wikipediaEnabled ? await fromWikipedia(candidate, language) : null;
    return { sources: wiki ? [...curated, wiki.source] : curated, nearby: wiki?.nearby ?? [] };
};

export default { retrieve };
