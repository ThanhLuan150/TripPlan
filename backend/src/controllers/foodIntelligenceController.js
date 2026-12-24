import service from "../services/foodIntelligenceService.js";
import asyncHandler from "../utils/asyncHandler.js";

const send = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.status(status).json(await handler(req));
});

// The photo of an analysis: the owner only, never cached by anyone.
const image = asyncHandler(async (req, res) => {
    const { file, stream } = await service.image(req.user, req.params.id);
    res.set({
        "Content-Type": file.contentType,
        "Content-Length": file.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
    });
    stream.on("error", (err) => {
        console.error(`[food] ${err.message}`);
        res.destroy(err);
    }).pipe(res);
});

export default {
    analyze: send((req) => service.analyze(req.user, req.file, req.body), 201),
    list: send((req) => service.list(req.user, req.query)),
    get: send((req) => service.get(req.user, req.params.id)),
    remove: send((req) => service.remove(req.user, req.params.id)),
    image,
    getDish: send((req) => service.getDish(req.user, req.params.id)),
    askDish: send((req) => service.askDish(req.user, req.params.id, req.body), 201),
    saveDish: send((req) => service.saveDish(req.user, req.params.id), 201),
    listSaved: send((req) => service.listSaved(req.user)),
    removeSaved: send((req) => service.removeSaved(req.user, req.params.id)),
    getPreferences: send((req) => service.getPreferences(req.user)),
    savePreferences: send((req) => service.savePreferences(req.user, req.body)),
};
