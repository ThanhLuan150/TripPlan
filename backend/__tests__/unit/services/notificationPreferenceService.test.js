import { beforeEach, describe, expect, it, vi } from "vitest";
import notificationPreferenceService, { DEFAULT_PREFERENCES, MANDATORY_TYPES, OPTIONAL_TYPES } from "../../../src/services/notificationPreferenceService.js";
import userRepository from "../../../src/repositories/userRepository.js";
const ALL_ON = { updates: true, tips: true, promotions: true, likes: true, comments: true, replies: true, follows: true, mentions: true, interactions: true };

vi.mock("../../../src/repositories/userRepository.js", () => ({ default: { findById: vi.fn(), updateById: vi.fn() } }));

const USER = "64b000000000000000000001";

beforeEach(() => {
    vi.resetAllMocks();
});

describe("defaults for a new account", () => {
    it("has every optional type on", () => {
        expect(DEFAULT_PREFERENCES).toEqual({ ...ALL_ON });
        expect(OPTIONAL_TYPES).toEqual(["updates", "tips", "promotions", "likes", "comments", "replies", "follows", "mentions", "interactions"]);
        expect(MANDATORY_TYPES).toEqual(["system"]);
    });

    it("get() returns the defaults and the mandatory types when nothing is stored", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        await expect(notificationPreferenceService.get(USER)).resolves.toEqual({
            preferences: { ...ALL_ON },
            mandatory: ["system"],
        });
        expect(userRepository.findById).toHaveBeenCalledWith(USER);
    });

    it("fills the types missing from a partly stored value with the default", async () => {
        userRepository.findById.mockResolvedValue({ notificationPreferences: { tips: false } });
        expect((await notificationPreferenceService.get(USER)).preferences).toEqual({ ...ALL_ON, tips: false });
    });

    it("answers 404 for an unknown account", async () => {
        userRepository.findById.mockResolvedValue(null);
        await expect(notificationPreferenceService.get(USER)).rejects.toMatchObject({ status: 404 });
        await expect(notificationPreferenceService.save(USER, { tips: false })).rejects.toMatchObject({ status: 404 });
    });
});

describe("save", () => {
    it.each(OPTIONAL_TYPES)("turns %s off and on again, keeping the other types", async (type) => {
        userRepository.findById.mockResolvedValue({ notificationPreferences: { ...ALL_ON } });

        const off = await notificationPreferenceService.save(USER, { [type]: false });
        const expectedOff = { ...ALL_ON, [type]: false };
        expect(off.preferences).toEqual(expectedOff);
        expect(userRepository.updateById).toHaveBeenLastCalledWith(USER, { notificationPreferences: expectedOff });

        userRepository.findById.mockResolvedValue({ notificationPreferences: expectedOff });
        const on = await notificationPreferenceService.save(USER, { [type]: true });
        expect(on.preferences).toEqual({ ...ALL_ON });
    });

    it("changes several types at once and only writes notificationPreferences", async () => {
        userRepository.findById.mockResolvedValue({ _id: USER });
        const { preferences } = await notificationPreferenceService.save(USER, { updates: false, promotions: false });
        expect(preferences).toEqual({ ...ALL_ON, updates: false, promotions: false });
        expect(Object.keys(userRepository.updateById.mock.calls[0][1])).toEqual(["notificationPreferences"]);
    });
});

describe("validate", () => {
    const { validate } = notificationPreferenceService;

    it("keeps only the sent types", () => {
        expect(validate({ tips: false })).toEqual({ tips: false });
    });

    it("refuses to turn off a mandatory type (even to turn it 'on')", () => {
        expect(() => validate({ system: false })).toThrow(/required and cannot be turned off/);
        expect(() => validate({ system: true })).toThrow(/required/);
        expect(() => validate({ tips: false, system: false })).toThrow(/required/);
    });

    it.each([[null], [[]], ["tips"], [{}], [{ unknown: true }], [{ tips: "no" }], [{ tips: 0 }], [{ tips: null }]])("rejects %j", (body) => {
        expect(() => validate(body)).toThrow();
        try {
            validate(body);
        } catch (err) {
            expect(err.status).toBe(400);
        }
    });

    it("saves nothing when the body is invalid", async () => {
        await expect(notificationPreferenceService.save(USER, { system: false })).rejects.toMatchObject({ status: 400 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });
});

describe("applying the preferences", () => {
    const { disabledCategories, isEnabled } = notificationPreferenceService;

    it("disables nothing by default (also without a user)", () => {
        expect(disabledCategories({})).toEqual([]);
        expect(disabledCategories(undefined)).toEqual([]);
        expect(isEnabled({}, "promotions")).toBe(true);
    });

    it.each(OPTIONAL_TYPES)("a user who turned %s off no longer receives it, but still the others", (type) => {
        const user = { notificationPreferences: { ...ALL_ON, [type]: false } };
        // only announcement categories are filtered when announcements are listed
        expect(disabledCategories(user)).toEqual(["updates", "tips", "promotions"].filter((name) => name === type));
        expect(isEnabled(user, type)).toBe(!["updates", "tips", "promotions"].includes(type));
        expect(notificationPreferenceService.wants(user, type)).toBe(false);
        for (const other of OPTIONAL_TYPES.filter((t) => t !== type)) {
            expect(isEnabled(user, other)).toBe(true);
        }
    });

    it("wants() is on by default and only false for a type turned off", () => {
        expect(notificationPreferenceService.wants(undefined, "likes")).toBe(true);
        expect(notificationPreferenceService.wants({ notificationPreferences: { likes: false } }, "likes")).toBe(false);
        expect(notificationPreferenceService.wants({ notificationPreferences: { likes: false } }, "mentions")).toBe(true);
    });

    it("always delivers mandatory (system) and uncategorised notifications, even with everything off", () => {
        const user = { notificationPreferences: { updates: false, tips: false, promotions: false } };
        expect(disabledCategories(user)).toEqual(["updates", "tips", "promotions"]);
        expect(isEnabled(user, "system")).toBe(true);
        expect(isEnabled(user, undefined)).toBe(true);
    });
});
