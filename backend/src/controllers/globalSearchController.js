import globalSearchService from "../services/globalSearchService.js";
import asyncHandler from "../utils/asyncHandler.js";

// results depend on the caller (private trips, followers-only posts): never cached
const search = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await globalSearchService.search(req.user, req.query));
});

const suggest = asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json(await globalSearchService.suggest(req.user, req.query));
});

const popular = asyncHandler(async (req, res) => {
    res.status(200).json(await globalSearchService.popular());
});

export default { search, suggest, popular };
