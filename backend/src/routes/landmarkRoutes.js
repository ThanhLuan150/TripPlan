import { Router } from "express";
import controller from "../controllers/landmarkController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { uploadLandmarkImage } from "../middleware/landmarkUpload.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-014 AI Landmark Recognition. Everything is private to the signed-in person; same permission as the trips.
const router = Router();

// rate limited before anything else (sign-in checks, database access, upload parsing)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips"));

router.post("/analyze", uploadLandmarkImage, logActivity("useAi", () => "landmark recognition"), controller.analyze); // multipart "image" (JPEG/PNG/WEBP), optional tripPlanId
router.get("/history", controller.history);              // ?page= — newest first, with the upload limits
router.get("/saved", controller.listSaved);              // the personal collection
router.get("/saved/:id", controller.getSaved);
router.delete("/saved/:id", controller.removeSaved);
router.get("/:id", controller.get);                      // candidates, details, sources and the conversation
router.get("/:id/image", controller.image);              // the photo, owner only
router.post("/:id/questions", logActivity("useAi", () => "landmark question"), controller.ask); // { question, candidateId? }
router.post("/:id/save", controller.save);               // { candidateId? } into the personal collection
router.delete("/:id", controller.remove);                // the recognition, its questions and photo (saved landmarks stay)

export default router;
