// Thin HTTP controller: passes the caller and the trip the access middleware loaded to the service and answers
// with the result (201 for what is created, errors go to next()).
import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/tripPackingController.js";
import service from "../../../src/services/tripPackingService.js";
import HttpError from "../../../src/utils/HttpError.js";
import { callController, mockReq } from "../../helpers/http.js";

vi.mock("../../../src/services/tripPackingService.js", () => ({
    default: {
        get: vi.fn(), create: vi.fn(), remove: vi.fn(), generate: vi.fn(), addItem: vi.fn(), updateItem: vi.fn(), setPacked: vi.fn(),
        removeItem: vi.fn(), addCategory: vi.fn(), renameCategory: vi.fn(), removeCategory: vi.fn(),
    },
}));

const trip = { _id: "t1" };
const req = (extra = {}) => mockReq({ trip, user: { _id: "u1" }, ...extra });

beforeEach(() => vi.resetAllMocks());

describe("tripPackingController", () => {
    it.each([
        ["get", "get", 200, {}, ["t1"]],
        ["remove", "remove", 200, {}, []],
        ["generate", "generate", 200, { body: { tripType: "family" } }, [{ tripType: "family" }]],
        ["removeItem", "removeItem", 200, { params: { itemId: "i1" } }, ["i1"]],
        ["removeCategory", "removeCategory", 200, { params: { categoryId: "c1" } }, ["c1"]],
        ["addItem", "addItem", 201, { body: { name: "Hat" } }, [{ name: "Hat" }]],
        ["addCategory", "addCategory", 201, { body: { name: "Beach" } }, [{ name: "Beach" }]],
        ["updateItem", "updateItem", 200, { params: { itemId: "i1" }, body: { quantity: 2 } }, ["i1", { quantity: 2 }]],
        ["setPacked", "setPacked", 200, { params: { itemId: "i1" }, body: { packed: true } }, ["i1", { packed: true }]],
        ["renameCategory", "renameCategory", 200, { params: { categoryId: "c1" }, body: { name: "Pool" } }, ["c1", { name: "Pool" }]],
    ])("%s calls the service with the trip and the caller and answers %i", async (name, method, status, extra, args) => {
        service[method].mockResolvedValue({ ok: true });

        const { res, err } = await callController(controller[name], req(extra));

        const expected = name === "get" ? [trip, "u1"] : [trip, "u1", ...(name === "remove" ? [] : args.filter((a) => a !== "t1"))];
        expect(service[method]).toHaveBeenCalledWith(...expected);
        expect(err).toBeUndefined();
        expect(res.status).toHaveBeenCalledWith(status);
        expect(res.json).toHaveBeenCalledWith({ ok: true });
    });

    it("create answers 201 for a new list and 200 for the one that was there", async () => {
        service.create.mockResolvedValueOnce({ created: true }).mockResolvedValueOnce({ created: false });

        expect((await callController(controller.create, req())).res.status).toHaveBeenCalledWith(201);
        expect((await callController(controller.create, req())).res.status).toHaveBeenCalledWith(200);
    });

    it("passes an error of the service on", async () => {
        const failure = new HttpError(409, "exists");
        service.addItem.mockRejectedValue(failure);

        const { err } = await callController(controller.addItem, req({ body: {} }));

        expect(err).toBe(failure);
    });
});
