import service from "../services/culturalService.js";
import asyncHandler from "../utils/asyncHandler.js";

const send = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.status(status).json(await handler(req));
});

export default {
    options: send(() => service.options()),
    tripContext: send((req) => service.tripContext(req.user, req.params.id)),
    listGuides: send((req) => service.listGuides(req.user, req.query)),
    getGuide: send((req) => service.getGuide(req.user, req.params.id)),
    generate: send((req) => service.generate(req.user, req.body), 201),
    saveGuide: send((req) => service.saveGuide(req.user, req.params.id, req.body)),
    removeGuide: send((req) => service.removeGuide(req.user, req.params.id)),
    ask: send((req) => service.ask(req.user, req.body), 201),
    history: send((req) => service.history(req.user, req.query)),
    removeQuery: send((req) => service.removeQuery(req.user, req.params.id)),
};
