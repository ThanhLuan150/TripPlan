import { Router } from "express";
import i18nController from "../controllers/i18nController.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.use(apiLimiter);
// Public (the sign-in screens are translated too): only languages of a fixed list, each translated once.
router.get("/:platform/:lang", i18nController.getTranslation);

export default router;
