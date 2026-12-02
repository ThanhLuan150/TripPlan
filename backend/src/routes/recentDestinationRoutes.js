import { Router } from "express";
import destinationViewController from "../controllers/destinationViewController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"));

router.get("/", destinationViewController.list);          // role: user|admin — OWN recent destinations, newest visit first (max 20)
router.post("/", destinationViewController.record);       // role: user|admin — { destination }: record a visit (one row per place, a repeat moves it to the top)
router.delete("/", destinationViewController.clear);      // role: user|admin — clears the caller's own history
router.delete("/:id", destinationViewController.remove);  // role: user|admin — removes one entry of the caller's own history

export default router;
