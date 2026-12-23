// The Travel Copilot controllers pass the caller and the loaded conversation to the service and answer with the right
// status (201 for something created); errors go to next().
import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/travelAssistantController.js";
import adminController from "../../../src/controllers/adminController.js";
import travelAssistantService from "../../../src/services/travelAssistantService.js";
import travelAssistantAdminService from "../../../src/services/travelAssistantAdminService.js";
import travelAssistantSettingsService from "../../../src/services/travelAssistantSettingsService.js";
import { callController, mockReq } from "../../helpers/http.js";

vi.mock("../../../src/services/travelAssistantService.js", () => ({
    default: { create: vi.fn(), list: vi.fn(), get: vi.fn(), rename: vi.fn(), remove: vi.fn(), tripContext: vi.fn(), sendMessage: vi.fn() },
}));
vi.mock("../../../src/services/travelAssistantAdminService.js", () => ({ default: { overview: vi.fn() } }));
vi.mock("../../../src/services/travelAssistantSettingsService.js", () => ({ default: { update: vi.fn() } }));

const user = { _id: "u1" };
const conversation = { _id: "c1" };

beforeEach(() => vi.resetAllMocks());

describe("travelAssistantController", () => {
    it.each([
        ["createConversation", "create", { user, body: { tripPlanId: "t1" } }, [user, { tripPlanId: "t1" }], 201],
        ["listConversations", "list", { user, query: { tripPlanId: "t1" } }, [user, { tripPlanId: "t1" }], 200],
        ["getConversation", "get", { user, conversation }, [conversation, user], 200],
        ["renameConversation", "rename", { user, conversation, body: { title: "x" } }, [conversation, user, { title: "x" }], 200],
        ["deleteConversation", "remove", { user, conversation }, [conversation], 200],
        ["getTripContext", "tripContext", { user, params: { tripPlanId: "t1" } }, [user, "t1"], 200],
        ["sendMessage", "sendMessage", { user, conversation, body: { message: "hi" } }, [conversation, user, { message: "hi" }], 201],
    ])("%s -> travelAssistantService.%s", async (action, method, request, args, status) => {
        travelAssistantService[method].mockResolvedValue({ ok: true });

        const { res, err } = await callController(controller[action], mockReq(request));

        expect(err).toBeUndefined();
        expect(travelAssistantService[method]).toHaveBeenCalledWith(...args);
        expect(res.status).toHaveBeenCalledWith(status);
        expect(res.json).toHaveBeenCalledWith({ ok: true });
    });

    it("passes an error to next()", async () => {
        const failure = new Error("boom");
        travelAssistantService.sendMessage.mockRejectedValue(failure);

        const { err } = await callController(controller.sendMessage, mockReq({ user, conversation, body: {} }));

        expect(err).toBe(failure);
    });
});

describe("the admin controller of the Travel Copilot", () => {
    const admin = { _id: "a1", role: "admin" };

    it("asks for the overview of the period in the query", async () => {
        travelAssistantAdminService.overview.mockResolvedValue({ stats: {} });
        const { res } = await callController(adminController.travelAssistantOverview, mockReq({ user: admin, query: { days: "7" } }));
        expect(travelAssistantAdminService.overview).toHaveBeenCalledWith({ days: "7" });
        expect(res.status).toHaveBeenCalledWith(200);
    });

    it("saves the settings as the admin who sent them", async () => {
        travelAssistantSettingsService.update.mockResolvedValue({ settings: {} });
        const { res } = await callController(adminController.updateTravelAssistantSettings, mockReq({ user: admin, body: { enabled: false } }));
        expect(travelAssistantSettingsService.update).toHaveBeenCalledWith(admin, { enabled: false });
        expect(res.json).toHaveBeenCalledWith({ settings: {} });
    });
});
