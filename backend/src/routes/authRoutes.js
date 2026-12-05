import { Router } from "express";
import authController from "../controllers/authController.js";
import { authLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(authLimiter);

// All routes here are public (no token).
router.post("/register", authController.register);                         // public — create account (active at once, no email code)
router.post("/login", authController.login);                               // public — { username, password } -> accessToken
router.post("/forgot-password", authController.forgotPassword);            // public — { email } emails a one-time reset link
router.post("/reset-password", authController.resetPassword);               // public — { token, password, confirmPassword }; the token comes from the emailed link (once, 15 min)
router.post("/refresh-token/:token?", authController.refreshToken);        // public — expired access token -> new one while the refresh token is valid

export default router;
