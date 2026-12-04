import { vi } from "vitest";

// The permission lookup of requirePermission reads the database: no test of
// the routes has one, so by default nothing was taken away from any role.
// Tests of the repository itself use vi.unmock / vi.importActual.
vi.mock("../../src/repositories/permissionRepository.js", () => ({
    default: { getDenied: vi.fn(async () => []), setDenied: vi.fn() },
}));
