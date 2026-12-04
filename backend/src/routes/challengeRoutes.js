import { Router } from "express";
import challengeController from "../controllers/challengeController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { ownChallenge } from "../middleware/ownership.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"), requirePermission("completeChallenges")); // an admin can switch this permission off for "user"

router.post("/checkProgress", ownChallenge, challengeController.checkProgress);   // role: user|admin + challenge in own trip — { chaId, lat, lng }
router.post("/updateProgress", ownChallenge, logActivity("completeChallenge", (req) => String(req.body?.chaId ?? "")), challengeController.updateProgress); // role: user|admin + challenge in own trip — { chaId, imageUrl }; points awarded once

export default router;
