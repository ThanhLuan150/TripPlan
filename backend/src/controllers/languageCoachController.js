import service from "../services/languageCoachService.js";
import asyncHandler from "../utils/asyncHandler.js";

const send = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.status(status).json(await handler(req));
});

export default {
    listScenarios: send(() => service.listScenarios()),
    getScenario: send((req) => service.getScenario(req.params.id)),
    createSession: send((req) => service.createSession(req.user, req.body), 201),
    listSessions: send((req) => service.listSessions(req.user, req.query)),
    getSession: send((req) => service.getSession(req.user, req.params.id)),
    sendMessage: send((req) => service.sendMessage(req.user, req.params.id, req.body), 201),
    completeSession: send((req) => service.completeSession(req.user, req.params.id)),
    removeSession: send((req) => service.removeSession(req.user, req.params.id)),
    progress: send((req) => service.progress(req.user)),
};
