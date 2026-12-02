import { Router } from "express";
import searchHistoryController from "../controllers/searchHistoryController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"));

router.get("/", searchHistoryController.list);          // role: user|admin — OWN search keywords, newest first (max 20)
router.post("/", searchHistoryController.record);       // role: user|admin — { keyword }: record a search (one row per keyword, a repeat moves it to the top); 400 for an empty / invalid keyword
router.delete("/", searchHistoryController.clear);      // role: user|admin — clears the caller's own history
router.delete("/:id", searchHistoryController.remove);  // role: user|admin — removes one keyword of the caller's own history

export default router;
