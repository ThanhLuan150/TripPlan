import { Router } from "express";
import controller from "../controllers/foodIntelligenceController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { uploadMenuImage } from "../middleware/menuUpload.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-010 AI Food & Menu Intelligence. Everything is private to the signed-in person; same permission as the trips.
const router = Router();

// rate limited before anything else (sign-in checks, database access, upload parsing)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips"));

router.post("/analyze", uploadMenuImage, logActivity("useAi", () => "menu analysis"), controller.analyze); // multipart "image" (JPEG/PNG/WEBP), optional tripPlanId
router.get("/analyses", controller.list);                 // ?page= — newest first, with the upload limits
router.get("/analyses/:id", controller.get);              // dishes with compatibility and alternatives
router.delete("/analyses/:id", controller.remove);        // the analysis, its dishes and its photo (saved dishes stay)
router.get("/analyses/:id/image", controller.image);      // the photo, owner only
router.get("/dishes/:id", controller.getDish);
router.post("/dishes/:id/questions", logActivity("useAi", () => "dish question"), controller.askDish); // { question }
router.post("/dishes/:id/save", controller.saveDish);     // into the personal collection
router.get("/saved-dishes", controller.listSaved);
router.delete("/saved-dishes/:id", controller.removeSaved);
router.get("/preferences", controller.getPreferences);
router.put("/preferences", controller.savePreferences);   // { preferenceType: [], excludedIngredients: [] }

export default router;
