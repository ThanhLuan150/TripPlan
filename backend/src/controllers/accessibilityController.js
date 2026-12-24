import service from "../services/accessibilityService.js";
import asyncHandler from "../utils/asyncHandler.js";

const send = (handler, status = 200) => asyncHandler(async (req, res) => {
    res.status(status).json(await handler(req));
});

export default {
    categories: send(() => service.categories()),
    getPreferences: send((req) => service.getPreferences(req.user)),
    savePreferences: send((req) => service.savePreferences(req.user, req.body)),
    listDestinations: send((req) => service.listDestinations(req.user, req.query)),
    getDestination: send((req) => service.getDestination(req.user, req.params.id)),
    assess: send((req) => service.assess(req.user, req.body), 201),
    getAssessment: send((req) => service.getAssessment(req.user, req.params.id)),
    compare: send((req) => service.compare(req.user, req.body)),
};
