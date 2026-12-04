import { beforeEach, describe, expect, it } from "vitest";
import requirePermission from "../../../src/middleware/requirePermission.js";
import permissionRepository from "../../../src/repositories/permissionRepository.js";
import HttpError from "../../../src/utils/HttpError.js";
import { mockReq, runMiddleware } from "../../helpers/http.js";

beforeEach(() => {
    permissionRepository.getDenied.mockResolvedValue([]);
});

describe("requirePermission", () => {
    it("lets a role with the permission through", async () => {
        const err = await runMiddleware(requirePermission("chatAi"), mockReq({ user: { role: "user" } }));
        expect(err).toBeUndefined();
    });

    it("treats a user without role as 'user'", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);
        const err = await runMiddleware(requirePermission("chatAi"), mockReq({ user: {} }));
        expect(err.status).toBe(403);
    });

    it("answers 403 when the admin took the permission away", async () => {
        permissionRepository.getDenied.mockResolvedValue(["chatAi"]);

        const err = await runMiddleware(requirePermission("chatAi"), mockReq({ user: { role: "user" } }));

        expect(err).toBeInstanceOf(HttpError);
        expect(err.status).toBe(403);
        expect(err.message).toBe("Permission denied");
    });

    it("always lets an admin through, without reading the database", async () => {
        const err = await runMiddleware(requirePermission("chatAi"), mockReq({ user: { role: "admin" } }));

        expect(err).toBeUndefined();
        expect(permissionRepository.getDenied).not.toHaveBeenCalled();
    });

    it("answers 403 for a permission the role never had, or an unknown one", async () => {
        expect((await runMiddleware(requirePermission("manageSettings"), mockReq({ user: { role: "user" } }))).status).toBe(403);
        expect((await runMiddleware(requirePermission("nope"), mockReq({ user: { role: "user" } }))).status).toBe(403);
    });
});
