import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/destinationViewController.js";
import service from "../../../src/services/destinationViewService.js";
import { mockReq, mockRes } from "../../helpers/http.js";

vi.mock("../../../src/services/destinationViewService.js", () => ({
    default: { record: vi.fn(), list: vi.fn(), remove: vi.fn(), clear: vi.fn() },
}));

const user = { _id: "u1" };
const run = async (handler, req) => {
    const res = mockRes();
    const next = vi.fn();
    await handler(req, res, next);
    return { res, next };
};

beforeEach(() => vi.resetAllMocks());

describe("destinationViewController", () => {
    it("records with the caller from the token and the body", async () => {
        service.record.mockResolvedValue({ message: "ok" });
        const { res } = await run(controller.record, mockReq({ user, body: { destination: "Hà Nội" } }));

        expect(service.record).toHaveBeenCalledWith(user, { destination: "Hà Nội" });
        expect(res.status).toHaveBeenCalledWith(200);
    });

    it("lists the caller's history without caching", async () => {
        service.list.mockResolvedValue({ items: [] });
        const { res } = await run(controller.list, mockReq({ user, query: { userId: "someone-else" } }));

        expect(service.list).toHaveBeenCalledWith(user);
        expect(res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
    });

    it("removes one entry and clears all", async () => {
        service.remove.mockResolvedValue({ message: "ok" });
        service.clear.mockResolvedValue({ message: "ok" });

        await run(controller.remove, mockReq({ user, params: { id: "r1" } }));
        await run(controller.clear, mockReq({ user }));

        expect(service.remove).toHaveBeenCalledWith(user, "r1");
        expect(service.clear).toHaveBeenCalledWith(user);
    });

    it("passes failures to next", async () => {
        service.list.mockRejectedValue(new Error("boom"));
        const { next } = await run(controller.list, mockReq({ user }));

        expect(next).toHaveBeenCalled();
    });
});
