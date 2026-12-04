import { describe, expect, it } from "vitest";
import RolePermission from "../../../src/models/RolePermission.js";

describe("RolePermission", () => {
    it("needs a role", () => {
        expect(new RolePermission({}).validateSync().errors.role).toBeDefined();
    });

    it("starts with nothing taken away and is unique per role", () => {
        const doc = new RolePermission({ role: "user" });

        expect(doc.validateSync()).toBeUndefined();
        expect(doc.denied).toEqual([]);
        expect(doc.updatedAt).toBeInstanceOf(Date);
        expect(RolePermission.schema.path("role").options.unique).toBe(true);
    });
});
