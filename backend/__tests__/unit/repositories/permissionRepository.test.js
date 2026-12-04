import { beforeEach, describe, expect, it, vi } from "vitest";

// the real repository (the test setup replaces it for the route tests)
vi.unmock("../../../src/repositories/permissionRepository.js");
vi.mock("../../../src/models/RolePermission.js", () => ({
    default: { findOne: vi.fn(), findOneAndUpdate: vi.fn() },
}));

const { default: RolePermission } = await import("../../../src/models/RolePermission.js");
const { default: permissionRepository } = await import("../../../src/repositories/permissionRepository.js");

const lean = (value) => ({ lean: () => Promise.resolve(value) });

beforeEach(() => vi.resetAllMocks());

describe("permissionRepository", () => {
    it("reads what was taken away from a role", async () => {
        RolePermission.findOne.mockReturnValue(lean({ role: "user", denied: ["chatAi"] }));

        await expect(permissionRepository.getDenied("user")).resolves.toEqual(["chatAi"]);
        expect(RolePermission.findOne).toHaveBeenCalledWith({ role: "user" });
    });

    it("is empty when nothing was ever saved", async () => {
        RolePermission.findOne.mockReturnValue(lean(null));
        await expect(permissionRepository.getDenied("user")).resolves.toEqual([]);
    });

    it("saves with an upsert keyed by role", async () => {
        RolePermission.findOneAndUpdate.mockReturnValue(lean({}));

        await permissionRepository.setDenied("user", ["chatAi"], "admin1");

        const [filter, update, options] = RolePermission.findOneAndUpdate.mock.calls[0];
        expect(filter).toEqual({ role: "user" });
        expect(update.$set).toMatchObject({ denied: ["chatAi"], updatedBy: "admin1" });
        expect(options).toMatchObject({ upsert: true, new: true });
    });
});
