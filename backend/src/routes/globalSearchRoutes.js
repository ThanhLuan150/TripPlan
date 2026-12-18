import { Router } from "express";
import globalSearchController from "../controllers/globalSearchController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"));

router.get("/", globalSearchController.search);          // role: user|admin — ?q (2-100 chars) &type=all|trips|posts|users|places &page &limit (max 30) -> { q, type, page, limit, counts, groups: { trips|posts|users|places: { items, total } } }; "all" returns the first 5 of each group
router.get("/suggest", globalSearchController.suggest);  // role: user|admin — ?q -> { items: [{ type, id, label, subtitle }] } (max 8, empty under 2 characters)
router.get("/popular", globalSearchController.popular);  // role: user|admin — popular keywords (searched by several accounts lately + curated destinations) -> { items: [{ keyword }] }

export default router;
