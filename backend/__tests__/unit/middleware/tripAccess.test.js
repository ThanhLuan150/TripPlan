import { beforeEach, describe, expect, it, vi } from "vitest";
import { editTrip, viewTrip } from "../../../src/middleware/ownership.js";
import recordChange from "../../../src/middleware/recordChange.js";
import tripPlanRepository from "../../../src/repositories/tripPlanRepository.js";
import tripMemberRepository from "../../../src/repositories/tripMemberRepository.js";
import tripChangeService from "../../../src/services/tripChangeService.js";
import { mockReq, mockRes, runMiddleware } from "../../helpers/http.js";

vi.mock("../../../src/repositories/tripPlanRepository.js", () => ({ default: { findOwnedById: vi.fn(), findById: vi.fn() } }));
vi.mock("../../../src/repositories/tripMemberRepository.js", () => ({ default: { findOne: vi.fn() } }));
vi.mock("../../../src/repositories/tripNoteRepository.js", () => ({ default: {} }));
vi.mock("../../../src/repositories/tripExpenseRepository.js", () => ({ default: {} }));
vi.mock("../../../src/repositories/chatRepository.js", () => ({ default: {} }));
vi.mock("../../../src/repositories/challengeProgressRepository.js", () => ({ default: {} }));
vi.mock("../../../src/services/tripChangeService.js", () => ({ default: { record: vi.fn() } }));

const user = { _id: "64b000000000000000000002" };
const id = "64b0000000000000000000aa";
const trip = { _id: id, userId: "64b000000000000000000001", status: "active" };
const req = (paramsId = id) => mockReq({ user, params: { id: paramsId } });

beforeEach(() => vi.resetAllMocks());

describe.each([["viewTrip", viewTrip], ["editTrip", editTrip]])("%s", (name, middleware) => {
    it("lets the owner in with the owner role", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(trip);
        const r = req();
        expect(await runMiddleware(middleware, r)).toBeUndefined();
        expect(r.trip).toBe(trip);
        expect(r.tripRole).toBe("owner");
        expect(tripMemberRepository.findOne).not.toHaveBeenCalled();
    });

    it("lets an EDIT member in", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        tripMemberRepository.findOne.mockResolvedValue({ role: "edit" });
        tripPlanRepository.findById.mockResolvedValue(trip);
        const r = req();
        expect(await runMiddleware(middleware, r)).toBeUndefined();
        expect(r.tripRole).toBe("edit");
    });

    it("hides the trip (404) from a stranger, a bad id and a deleted trip", async () => {
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        tripMemberRepository.findOne.mockResolvedValue(null);
        expect((await runMiddleware(middleware, req())).status).toBe(404);
        expect((await runMiddleware(middleware, req("nope"))).status).toBe(404);

        tripMemberRepository.findOne.mockResolvedValue({ role: "edit" });
        tripPlanRepository.findById.mockResolvedValue({ ...trip, status: "delete" });
        expect((await runMiddleware(middleware, req())).status).toBe(404);
    });
});

describe("a VIEW member", () => {
    beforeEach(() => {
        tripPlanRepository.findOwnedById.mockResolvedValue(null);
        tripMemberRepository.findOne.mockResolvedValue({ role: "view" });
        tripPlanRepository.findById.mockResolvedValue(trip);
    });

    it("may open the trip", async () => {
        const r = req();
        expect(await runMiddleware(viewTrip, r)).toBeUndefined();
        expect(r.tripRole).toBe("view");
    });

    it("is refused (403) where editing is needed, and the trip is not loaded", async () => {
        const r = req();
        const err = await runMiddleware(editTrip, r);
        expect(err.status).toBe(403);
        expect(r.trip).toBeUndefined();
    });
});

describe("recordChange", () => {
    const finishing = (statusCode) => {
        const res = { ...mockRes(), statusCode, on: vi.fn() };
        return { res, finish: () => res.on.mock.calls.find(([event]) => event === "finish")[1]() };
    };

    it("writes the history after a success, with the caller's role", () => {
        const { res, finish } = finishing(201);
        const next = vi.fn();
        const r = mockReq({ user, trip, tripRole: "edit", body: { name: "Hồ" } });
        recordChange("addPlace", (q) => q.body.name)(r, res, next);
        expect(next).toHaveBeenCalled();
        expect(tripChangeService.record).not.toHaveBeenCalled();

        finish();
        expect(tripChangeService.record).toHaveBeenCalledWith({ tripId: id, actor: user, actorRole: "edit", action: "addPlace", summary: "Hồ" });
    });

    it("writes nothing after a failure", () => {
        const { res, finish } = finishing(403);
        recordChange("addPlace")(mockReq({ user, trip }), res, vi.fn());
        finish();
        expect(tripChangeService.record).not.toHaveBeenCalled();
    });
});
