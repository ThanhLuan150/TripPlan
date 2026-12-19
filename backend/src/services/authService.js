import bcrypt from "bcrypt";
import crypto from "node:crypto";
import userRepository from "../repositories/userRepository.js";
import activityLogService from "./activityLogService.js";
import suspensionService from "./suspensionService.js";
import HttpError from "../utils/HttpError.js";
import env from "../config/env.js";
import { sendPasswordResetEmail } from "../utils/mailer.js";
import {
    generateAccessToken,
    generateRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
} from "../utils/jwt.js";

const RESET_WINDOW_MS = 15 * 60 * 1000;
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

// Fields never sent to the client
const toPublicUser = (user) => {
    const data = user.toObject();
    for (const key of ["refreshToken", "_id", "password", "code", "resetTokenHash", "resetPasswordExpires", "isActive", "suspendReason", "suspendedAt", "suspendedUntil", "suspendedBy", "lastLoginAt", "lastActiveAt", "createdAt", "updatedAt", "__v"]) {
        delete data[key];
    }
    return data;
};

const EXISTS = "Username or email already exist";

const register = async ({ username, email, password, confirmPassword }) => {
    if (!username || !password || !email) {
        throw new HttpError(401, "Username, email or password not found");
    }
    if (password !== confirmPassword) {
        throw new HttpError(401, "Pasword and Confirm Password do not match");
    }
    const [byEmail, byUsername] = await Promise.all([
        userRepository.findByEmail(email),
        userRepository.findByUsername(username),
    ]);
    if (byEmail) {
        throw new HttpError(401, EXISTS, { field: "email" });
    }
    if (byUsername) {
        throw new HttpError(401, EXISTS, { field: "username" });
    }

    // no email confirmation step: the account works right away
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await userRepository.create({ username, email, password: hashedPassword, isActive: "active" });
    activityLogService.record({ actor: user, action: "register" });
    return { message: "Registration successful", email };
};

const login = async ({ username, password, fcmToken }) => {
    let user = await userRepository.findByUsername(username);
    if (!user) {
        throw new HttpError(404, "The account is not registered");
    }
    if (user.isActive === "delete") {
        throw new HttpError(400, "The account has been deleted");
    }
    if (user.isActive === "suspended") {
        user = await suspensionService.expireIfDue(user);
    }
    if (!password) {
        throw new HttpError(404, "Password not found");
    }
    if (!(await bcrypt.compare(password, user.password))) {
        throw new HttpError(401, "Incorrect password");
    }
    // the reason and end date are only told to whoever knows the password (not to anyone who knows the username)
    if (user.isActive === "suspended") {
        throw new HttpError(403, "The account has been suspended", suspensionService.notice(user));
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    const now = new Date();
    // accounts made while the email code still existed and never confirmed are active from now on
    const update = { refreshToken, lastLoginAt: now, lastActiveAt: now, ...(user.isActive === "notActive" ? { isActive: "active" } : {}) };
    if (fcmToken !== undefined && fcmToken !== null) {
        update.fcmToken = fcmToken;
    }
    const saved = await userRepository.updateById(user._id, update);
    activityLogService.record({ actor: user, action: "login" });

    return { message: "Login successfully", accessToken, data: toPublicUser(saved) };
};

const forgotPassword = async ({ email }) => {
    const user = await userRepository.findByEmail(email);
    if (!user) {
        throw new HttpError(401, "The email is not exist");
    }
    if (user.isActive === "notActive") {
        throw new HttpError(401, "Your account not active");
    }
    if (user.isActive === "delete") {
        throw new HttpError(401, "Your account not exist");
    }
    if (user.isActive === "suspended") {
        throw new HttpError(403, "The account has been suspended");
    }
    // a random one-time token: only its hash is stored, the link carries the token itself
    const token = crypto.randomBytes(32).toString("hex");
    await userRepository.updateById(user._id, {
        resetTokenHash: sha256(token),
        resetPasswordExpires: new Date(Date.now() + RESET_WINDOW_MS),
    });
    // the address comes from the server's own setting, never from the request (a forged one would
    // send the victim's token to someone else's site)
    const base = env.webUrl || "http://localhost:5173";
    sendPasswordResetEmail(user.email, `${base}/new-password?token=${token}`);
    return { message: "The password reset link was sent to your email" };
};

// Step 2 of "forgot password": the emailed link carries the token; it works once, for 15 minutes.
const resetPassword = async ({ token, password, confirmPassword }) => {
    if (!token || typeof token !== "string") {
        throw new HttpError(401, "This reset link is not valid");
    }
    const user = await userRepository.findByResetTokenHash(sha256(token));
    if (!user || !user.resetPasswordExpires || user.resetPasswordExpires.getTime() < Date.now()) {
        throw new HttpError(401, "This reset link is not valid or has expired");
    }
    if (!password || password !== confirmPassword) {
        throw new HttpError(401, "Password and Confirm Password do not match");
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    // the link is used up, and every session signed in with the old password ends
    await userRepository.updateById(user._id, {
        password: hashedPassword,
        resetTokenHash: "",
        resetPasswordExpires: null,
        refreshToken: "",
    });
    return { message: "Update password successfully" };
};

// New access token from an (expired) access token, while the refresh token is valid.
const refreshAccessToken = async (accessToken) => {
    const decoded = verifyAccessToken(accessToken);
    if (!decoded?.userId) {
        throw new HttpError(400, "Missing token parameter");
    }
    let user = await userRepository.findById(decoded.userId);
    if (user?.isActive === "suspended") {
        user = await suspensionService.expireIfDue(user);
        if (user.isActive === "suspended") {
            throw new HttpError(403, "The account has been suspended", suspensionService.notice(user));
        }
    }
    if (!user || user.isActive !== "active") {
        throw new HttpError(401, "User not found");
    }
    const refresh = verifyRefreshToken(user.refreshToken);
    if (!refresh || refresh.exp) {
        throw new HttpError(401, "Your session has expired, please log in again");
    }
    return { message: "Refresh token successfully", accessToken: generateAccessToken(user) };
};

export default {
    register,
    login,
    forgotPassword,
    resetPassword,
    refreshAccessToken,
};
