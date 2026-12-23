import { beforeEach, describe, expect, it, vi } from "vitest";
import ownConversationDefault, { ownConversation } from "../../../src/middleware/travelConversation.js";
import conversationRepository from "../../../src/repositories/travelConversationRepository.js";
import { mockReq, runMiddleware } from "../../helpers/http.js";

vi.mock("../../../src/repositories/travelConversationRepository.js", () => ({ default: { findOwned: vi.fn() } }));

const id = "64d0000000000000000000aa";
const user = { _id: "64b000000000000000000001" };

beforeEach(() => vi.resetAllMocks());

describe("ownConversation", () => {
    it("loads the conversation of the caller onto req, asking for it with the caller's id", async () => {
        const conversation = { _id: id, userId: user._id };
        conversationRepository.findOwned.mockResolvedValue(conversation);
        const req = mockReq({ user, params: { id } });

        expect(await runMiddleware(ownConversation, req)).toBeUndefined();

        expect(req.conversation).toBe(conversation);
        expect(conversationRepository.findOwned).toHaveBeenCalledWith(id, user._id);
        expect(ownConversationDefault).toBe(ownConversation);
    });

    it("answers 404 for somebody else's conversation and for one that is gone", async () => {
        conversationRepository.findOwned.mockResolvedValue(null);
        const err = await runMiddleware(ownConversation, mockReq({ user, params: { id } }));
        expect(err.status).toBe(404);
        expect(err.message).toBe("This conversation does not exist");
    });

    it("answers 404 for a bad id without querying", async () => {
        const err = await runMiddleware(ownConversation, mockReq({ user, params: { id: "nope" } }));
        expect(err.status).toBe(404);
        expect(conversationRepository.findOwned).not.toHaveBeenCalled();
    });
});
