import { Router } from "express";
import controller from "../controllers/culturalController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-012 AI Cultural Intelligence. Guides and questions are private to the signed-in person.
const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips"));

router.get("/options", controller.options);             // categories, scenarios, countries, languages
router.get("/trips/:id/context", controller.tripContext); // destination, dates and places of a trip you can open
router.get("/guides", controller.listGuides);           // ?saved=true
router.post("/guides/generate", logActivity("useAi", () => "cultural guide"), controller.generate); // { destination, countryCode?, language?, tripPlanId?, startDate?, endDate?, activities?, pointsOfInterest? }
router.get("/guides/:id", controller.getGuide);         // owner only
router.patch("/guides/:id", controller.saveGuide);      // { saved }
router.delete("/guides/:id", controller.removeGuide);
router.post("/questions", logActivity("useAi", () => "cultural question"), controller.ask); // { question, destination, countryCode?, language?, tripPlanId? }
router.get("/history", controller.history);             // ?page=
router.delete("/history/:id", controller.removeQuery);

export default router;
