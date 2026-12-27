import { Router } from "express";
import controller from "../controllers/languageCoachController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-013 AI Language Roleplay Coach. Sessions are private to the signed-in person.
const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips"));

router.get("/scenarios", controller.listScenarios);       // scenarios, languages, levels, limits
router.get("/scenarios/:id", controller.getScenario);
router.post("/sessions", logActivity("useAi", () => "language practice"), controller.createSession); // { scenarioId, targetLanguage, sourceLanguage?, proficiencyLevel? }
router.get("/sessions", controller.listSessions);         // ?page=&status=active|completed
router.get("/sessions/:id", controller.getSession);       // owner only, with messages
router.post("/sessions/:id/messages", logActivity("useAi", () => "language practice"), controller.sendMessage); // { content }
router.post("/sessions/:id/complete", controller.completeSession);
router.delete("/sessions/:id", controller.removeSession);
router.get("/progress", controller.progress);             // completed scenarios, practice days, vocabulary

export default router;
