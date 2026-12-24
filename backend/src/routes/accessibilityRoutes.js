import { Router } from "express";
import controller from "../controllers/accessibilityController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-011 AI Accessibility Travel Assistant. Preferences and assessments are private to the signed-in person.
const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips"));

router.get("/categories", controller.categories);                 // what can be asked for (the admin's enabled list)
router.get("/preferences", controller.getPreferences);
router.put("/preferences", controller.savePreferences);           // { requirements: [], customRequirements: [] }
router.get("/destinations", controller.listDestinations);         // ?q=&province=&features=a,b
router.get("/destinations/:id", controller.getDestination);       // features, barriers, observations, missing, sources
router.post("/assessments", logActivity("useAi", () => "accessibility assessment"), controller.assess); // { destinationId } | { name, province? }, optional requirements
router.get("/assessments/:id", controller.getAssessment);         // owner only
router.post("/compare", logActivity("useAi", () => "accessibility comparison"), controller.compare);    // { destinationIds: 2..4 }

export default router;
