import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import authService from "../../../src/services/authService.js";
import userRepository from "../../../src/repositories/userRepository.js";
import crypto from "node:crypto";
import { sendPasswordResetEmail } from "../../../src/utils/mailer.js";
import { generateAccessToken, generateRefreshToken, verifyAccessToken } from "../../../src/utils/jwt.js";
import { doc } from "../../helpers/http.js";

vi.mock("../../../src/repositories/userRepository.js", () => ({
    default: {
        findById: vi.fn(),
        findByEmail: vi.fn(),
        findByUsername: vi.fn(),
        findByResetTokenHash: vi.fn(),
        create: vi.fn(),
        updateById: vi.fn(),
    },
}));
vi.mock("../../../src/repositories/suspensionRepository.js", () => ({ default: { create: vi.fn() } }));
vi.mock("../../../src/services/activityLogService.js", () => ({ default: { record: vi.fn() } }));
vi.mock("../../../src/utils/mailer.js", () => ({ sendPasswordResetEmail: vi.fn() }));

const USER_ID = "64b000000000000000000001";
let passwordHash;

beforeAll(async () => {
    passwordHash = await bcrypt.hash("secret123", 4);
});

beforeEach(() => {
    vi.resetAllMocks();
});

const user = (extra = {}) =>
    doc({
        _id: USER_ID,
        username: "traveler",
        email: "traveler@example.com",
        password: passwordHash,
        isActive: "active",
        code: "123456",
        role: "user",
        experience: 40,
        ...extra,
    });

describe("register", () => {
    const input = { username: "Traveler", email: "traveler@example.com", password: "secret123", confirmPassword: "secret123" };

    it.each([
        [{ ...input, username: "" }, "Username, email or password not found"],
        [{ ...input, email: undefined }, "Username, email or password not found"],
        [{ ...input, confirmPassword: "other" }, "Pasword and Confirm Password do not match"],
    ])("rejects incomplete or mismatching input", async (body, message) => {
        await expect(authService.register(body)).rejects.toMatchObject({ status: 401, message });
        expect(userRepository.create).not.toHaveBeenCalled();
    });

    it("rejects an email that already has an account", async () => {
        userRepository.findByEmail.mockResolvedValue(user());

        await expect(authService.register(input)).rejects.toMatchObject({ status: 401, body: { field: "email" } });
    });

    it("rejects a username used by another account", async () => {
        userRepository.findByUsername.mockResolvedValue(user({ _id: "someone-else" }));

        await expect(authService.register(input)).rejects.toMatchObject({ status: 401, body: { field: "username" } });
    });

    it("creates an active account with a hashed password, with no code and no email", async () => {
        const result = await authService.register(input);

        const [created] = userRepository.create.mock.calls[0];
        expect(created).toMatchObject({ username: "Traveler", email: input.email, isActive: "active" });
        expect(created).not.toHaveProperty("code");
        expect(created.password).not.toBe("secret123");
        expect(await bcrypt.compare("secret123", created.password)).toBe(true);
        expect(sendPasswordResetEmail).not.toHaveBeenCalled();
        expect(result).toEqual({ message: "Registration successful", email: input.email });
    });

    it("no longer lets a never-confirmed account register again (its email counts as taken)", async () => {
        userRepository.findByEmail.mockResolvedValue(user({ isActive: "notActive" }));

        await expect(authService.register(input)).rejects.toMatchObject({ status: 401, body: { field: "email" } });
        expect(userRepository.create).not.toHaveBeenCalled();
    });

    it("has no email confirmation step any more", () => {
        expect(authService.confirmAccount).toBeUndefined();
        expect(authService.refreshVerificationCode).toBeUndefined();
    });
});

describe("login", () => {
    it.each([
        [null, 404, "The account is not registered"],
        [{ isActive: "delete" }, 400, "The account has been deleted"],
        [{ isActive: "suspended" }, 403, "The account has been suspended"],
    ])("rejects account state %j", async (state, status, message) => {
        userRepository.findByUsername.mockResolvedValue(state && user(state));

        await expect(authService.login({ username: "traveler", password: "secret123" })).rejects.toMatchObject({ status, message });
    });

    it("tells a suspended user why and until when", async () => {
        const until = new Date(Date.now() + 86_400_000);
        userRepository.findByUsername.mockResolvedValue(user({ isActive: "suspended", suspendReason: "Spam", suspendedUntil: until }));

        await expect(authService.login({ username: "traveler", password: "secret123" })).rejects.toMatchObject({
            status: 403,
            body: { code: "ACCOUNT_SUSPENDED", reason: "Spam", until },
        });
    });

    it("signs in again once a temporary suspension is over", async () => {
        const suspended = user({ isActive: "suspended", suspendReason: "Spam", suspendedUntil: new Date(Date.now() - 1000) });
        userRepository.findByUsername.mockResolvedValue(suspended);
        userRepository.updateById.mockImplementation(async (id, update) => user(update));

        const result = await authService.login({ username: "traveler", password: "secret123" });

        expect(result.message).toBe("Login successfully");
        expect(userRepository.updateById).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ isActive: "active", suspendedUntil: null }));
    });

    it("does not reveal the reason or the end date without the right password", async () => {
        userRepository.findByUsername.mockResolvedValue(user({ isActive: "suspended", suspendReason: "Spam" }));

        const err = await authService.login({ username: "traveler", password: "wrong" }).catch((e) => e);

        expect(err).toMatchObject({ status: 401, message: "Incorrect password" });
        expect(err.body).toEqual({});
        await expect(authService.login({ username: "traveler" })).rejects.toMatchObject({ status: 404 });
    });

    it("an indefinite suspension has no end date in the answer", async () => {
        userRepository.findByUsername.mockResolvedValue(user({ isActive: "suspended", suspendReason: "Abuse" }));

        await expect(authService.login({ username: "traveler", password: "secret123" })).rejects.toMatchObject({ status: 403, body: { until: null } });
    });

    it("activates an old never-confirmed account on its first sign-in", async () => {
        userRepository.findByUsername.mockResolvedValue(user({ isActive: "notActive" }));
        userRepository.updateById.mockImplementation(async (id, update) => user(update));

        await authService.login({ username: "traveler", password: "secret123" });

        expect(userRepository.updateById).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ isActive: "active" }));
    });

    it("rejects a missing or wrong password", async () => {
        userRepository.findByUsername.mockResolvedValue(user());

        await expect(authService.login({ username: "traveler" })).rejects.toMatchObject({ status: 404 });
        await expect(authService.login({ username: "traveler", password: "wrong" })).rejects.toMatchObject({
            status: 401,
            message: "Incorrect password",
        });
    });

    it("returns an access token and the public profile only", async () => {
        userRepository.findByUsername.mockResolvedValue(user());
        userRepository.updateById.mockImplementation(async (id, update) => user(update));

        const result = await authService.login({ username: "traveler", password: "secret123", fcmToken: "device-1" });

        expect(verifyAccessToken(result.accessToken)).toMatchObject({ userId: USER_ID, exp: false });
        const [, update] = userRepository.updateById.mock.calls[0];
        expect(update).toEqual({ refreshToken: expect.any(String), lastLoginAt: expect.any(Date), lastActiveAt: expect.any(Date), fcmToken: "device-1" });
        expect(result.data).toEqual({ username: "traveler", email: "traveler@example.com", role: "user", experience: 40, fcmToken: "device-1" });
    });

    it("keeps the stored fcmToken when none is sent", async () => {
        userRepository.findByUsername.mockResolvedValue(user());
        userRepository.updateById.mockResolvedValue(user());

        await authService.login({ username: "traveler", password: "secret123" });

        expect(userRepository.updateById.mock.calls[0][1]).not.toHaveProperty("fcmToken");
    });
});

describe("forgot / reset password", () => {
    it.each([
        [null, "The email is not exist"],
        [{ isActive: "notActive" }, "Your account not active"],
        [{ isActive: "delete" }, "Your account not exist"],
    ])("forgotPassword rejects account state %j", async (state, message) => {
        userRepository.findByEmail.mockResolvedValue(state && user(state));
        await expect(authService.forgotPassword({ email: "traveler@example.com" })).rejects.toMatchObject({ status: 401, message });
    });

    const sha = (text) => crypto.createHash("sha256").update(text).digest("hex");
    const sentToken = () => new URL(sendPasswordResetEmail.mock.calls[0][1]).searchParams.get("token");

    it("forgotPassword emails a one-time link and stores only the hash of its token", async () => {
        userRepository.findByEmail.mockResolvedValue(user());
        const before = Date.now();

        await authService.forgotPassword({ email: "traveler@example.com" });

        const [to, link] = sendPasswordResetEmail.mock.calls[0];
        expect(to).toBe("traveler@example.com");
        expect(link).toMatch(/\/new-password\?token=[0-9a-f]{64}$/);
        const [id, update] = userRepository.updateById.mock.calls[0];
        expect(id).toBe(USER_ID);
        expect(update.resetTokenHash).toBe(sha(sentToken()));
        expect(update.resetTokenHash).not.toContain(sentToken());
        expect(update.resetPasswordExpires.getTime() - before).toBeGreaterThanOrEqual(15 * 60 * 1000);
        expect(update.resetPasswordExpires.getTime() - before).toBeLessThan(15 * 60 * 1000 + 5000);
    });

    it("every request makes a new token (an earlier link stops working)", async () => {
        userRepository.findByEmail.mockResolvedValue(user());

        await authService.forgotPassword({ email: "traveler@example.com" });
        await authService.forgotPassword({ email: "traveler@example.com" });

        const tokens = sendPasswordResetEmail.mock.calls.map(([, link]) => new URL(link).searchParams.get("token"));
        expect(new Set(tokens).size).toBe(2);
    });

    it("resetPassword rejects a missing, unknown or expired token", async () => {
        await expect(authService.resetPassword({ password: "a", confirmPassword: "a" })).rejects.toMatchObject({ status: 401 });
        await expect(authService.resetPassword({ token: { $ne: "" }, password: "a", confirmPassword: "a" })).rejects.toMatchObject({ status: 401 });
        expect(userRepository.findByResetTokenHash).not.toHaveBeenCalled();

        await expect(authService.resetPassword({ token: "unknown", password: "a", confirmPassword: "a" })).rejects.toMatchObject({ status: 401 });
        expect(userRepository.findByResetTokenHash).toHaveBeenCalledWith(sha("unknown"));

        userRepository.findByResetTokenHash.mockResolvedValue(user({ resetPasswordExpires: new Date(Date.now() - 1000) }));
        await expect(authService.resetPassword({ token: "t", password: "a", confirmPassword: "a" })).rejects.toMatchObject({ status: 401 });
        userRepository.findByResetTokenHash.mockResolvedValue(user({ resetPasswordExpires: null }));
        await expect(authService.resetPassword({ token: "t", password: "a", confirmPassword: "a" })).rejects.toMatchObject({ status: 401 });
        expect(userRepository.updateById).not.toHaveBeenCalled();
    });

    it("resetPassword checks the confirmation, then stores the new hash, uses the link up and signs everyone out", async () => {
        userRepository.findByResetTokenHash.mockResolvedValue(user({ resetPasswordExpires: new Date(Date.now() + 60000) }));

        await expect(authService.resetPassword({ token: "t", password: "newpass1", confirmPassword: "other" })).rejects.toMatchObject({
            message: "Password and Confirm Password do not match",
        });
        expect(userRepository.updateById).not.toHaveBeenCalled();

        await authService.resetPassword({ token: "t", password: "newpass1", confirmPassword: "newpass1" });
        const [id, update] = userRepository.updateById.mock.calls[0];
        expect(id).toBe(USER_ID);
        expect(await bcrypt.compare("newpass1", update.password)).toBe(true);
        expect(update).toMatchObject({ resetTokenHash: "", resetPasswordExpires: null, refreshToken: "" });
    });

    it("has no code check any more", () => {
        expect(authService.verifyResetCode).toBeUndefined();
    });
});

describe("refreshAccessToken", () => {
    const expiredToken = () => jwt.sign({ userId: USER_ID, exp: Math.floor(Date.now() / 1000) - 10 }, process.env.ACCESS_TOKEN_SECRET);

    it("rejects a missing or invalid token", async () => {
        await expect(authService.refreshAccessToken(undefined)).rejects.toMatchObject({ status: 400 });
        await expect(authService.refreshAccessToken("garbage")).rejects.toMatchObject({ status: 400 });
    });

    it("rejects an inactive user", async () => {
        userRepository.findById.mockResolvedValue(user({ isActive: "delete" }));
        await expect(authService.refreshAccessToken(expiredToken())).rejects.toMatchObject({ status: 401, message: "User not found" });
    });

    it("rejects when the refresh token is gone (logged out)", async () => {
        userRepository.findById.mockResolvedValue(user({ refreshToken: undefined }));
        await expect(authService.refreshAccessToken(expiredToken())).rejects.toMatchObject({ status: 401 });
    });

    it("issues a new access token while the refresh token is valid", async () => {
        userRepository.findById.mockResolvedValue(user({ refreshToken: generateRefreshToken({ _id: USER_ID }) }));

        const result = await authService.refreshAccessToken(expiredToken());

        expect(result.message).toBe("Refresh token successfully");
        expect(verifyAccessToken(result.accessToken)).toMatchObject({ userId: USER_ID, exp: false });
    });

    it("also accepts a still valid access token", async () => {
        userRepository.findById.mockResolvedValue(user({ refreshToken: generateRefreshToken({ _id: USER_ID }) }));
        await expect(authService.refreshAccessToken(generateAccessToken({ _id: USER_ID }))).resolves.toHaveProperty("accessToken");
    });
});
