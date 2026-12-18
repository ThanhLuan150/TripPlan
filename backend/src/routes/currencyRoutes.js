import { Router } from "express";
import currencyController from "../controllers/currencyController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (it may call an outside service)
router.use(apiLimiter);
router.use(authenticate, requireRole("user", "admin"));

router.get("/currencies", currencyController.list);   // role: user|admin — supported currencies { code, decimals } and the ledger currency
router.get("/rate", currencyController.rate);          // role: user|admin — ?from=USD&to=VND -> { rate, inverseRate, updatedAt, fetchedAt, stale, provider }
router.get("/convert", currencyController.convert);    // role: user|admin — ?amount=&from=&to= -> the same rate + the rounded result

export default router;
