import service from "../services/landmarkService.js";
import asyncHandler from "../utils/asyncHandler.js";

const send = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.status(status).json(await handler(req));
});

// The photo of a recognition: the owner only, never cached by anyone.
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
        console.error(`[landmark] ${err.message}`);
        res.destroy(err);
    }).pipe(res);
});

export default {
    analyze: send((req) => service.analyze(req.user, req.file, req.body), 201),
    history: send((req) => service.history(req.user, req.query)),
    get: send((req) => service.get(req.user, req.params.id)),
    remove: send((req) => service.remove(req.user, req.params.id)),
    image,
    ask: send((req) => service.ask(req.user, req.params.id, req.body), 201),
    save: send((req) => service.save(req.user, req.params.id, req.body), 201),
    listSaved: send((req) => service.listSaved(req.user)),
    getSaved: send((req) => service.getSaved(req.user, req.params.id)),
    removeSaved: send((req) => service.removeSaved(req.user, req.params.id)),
};
