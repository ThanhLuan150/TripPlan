import i18nService from "../services/i18nService.js";
import asyncHandler from "../utils/asyncHandler.js";

// GET /i18n/:platform/:lang -> 200 { status: "ready", data } | 202 { status: "pending" } | 503 { status: "failed" }
const getTranslation = asyncHandler(async (req, res) => {
    const result = await i18nService.getTranslation(req.params.lang, req.params.platform);
    if (result.status === "ready") {
        res.set("Cache-Control", "public, max-age=3600");
        return res.json(result);
    }
    return res.status(result.status === "pending" ? 202 : 503).json({ status: result.status });
});

export default { getTranslation };
