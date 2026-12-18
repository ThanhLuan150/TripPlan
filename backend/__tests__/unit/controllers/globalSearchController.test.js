import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/globalSearchController.js";
import service from "../../../src/services/globalSearchService.js";
import { mockReq, mockRes } from "../../helpers/http.js";

vi.mock("../../../src/services/globalSearchService.js", () => ({
    default: { search: vi.fn(), suggest: vi.fn(), popular: vi.fn() },
}));

const user = { _id: "u1" };
const run = async (handler, req) => {
    const res = mockRes();
    await handler(req, res, vi.fn());
    return res;
};

beforeEach(() => vi.resetAllMocks());

describe("globalSearchController", () => {
    it("searches as the caller from the token, with the query, and never caches", async () => {
        service.search.mockResolvedValue({ groups: {} });
        const res = await run(controller.search, mockReq({ user, query: { q: "da lat", type: "trips" } }));

        expect(service.search).toHaveBeenCalledWith(user, { q: "da lat", type: "trips" });
        expect(res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ groups: {} });
    });

    it("suggests as the caller without caching", async () => {
        service.suggest.mockResolvedValue({ items: [] });
        const res = await run(controller.suggest, mockReq({ user, query: { q: "da" } }));

        expect(service.suggest).toHaveBeenCalledWith(user, { q: "da" });
        expect(res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
    });

    it("lists popular keywords", async () => {
        service.popular.mockResolvedValue({ items: [{ keyword: "Huế" }] });
        const res = await run(controller.popular, mockReq({ user }));

        expect(res.json).toHaveBeenCalledWith({ items: [{ keyword: "Huế" }] });
    });
});
