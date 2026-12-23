import { Router } from "express";
import travelAssistantController from "../controllers/travelAssistantController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { ownConversation } from "../middleware/travelConversation.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

// AI-008 Live Travel Copilot. The same permission as the free chat: an admin can switch "chatAi" off for "user".
router.use(authenticate, requireRole("user", "admin"), requirePermission("chatAi"));

router.get("/trips/:tripPlanId/context", travelAssistantController.getTripContext);  // role: user|admin + owner or member of the trip (a stranger gets 404) — the trip and the days and places a message can point at
router.post("/conversations", travelAssistantController.createConversation);   // role: user|admin + owner or member of the trip — { tripPlanId, title?, date? }; a stranger gets 404
router.get("/conversations", travelAssistantController.listConversations);      // role: user|admin — own conversations only (?tripPlanId=), each says whether its trip can still be opened
router.get("/conversations/:id", ownConversation, travelAssistantController.getConversation);      // role: user|admin + the conversation's own user, who must still have access to the trip (403 TRIP_ACCESS_LOST)
router.patch("/conversations/:id", ownConversation, travelAssistantController.renameConversation); // role: user|admin + the conversation's own user — { title }
router.delete("/conversations/:id", ownConversation, travelAssistantController.deleteConversation); // role: user|admin + the conversation's own user — deletes it with its messages
router.post("/conversations/:id/messages", ownConversation, logActivity("useAi", () => "travel copilot"), travelAssistantController.sendMessage); // role: user|admin + the conversation's own user — { message, date?, today?, references?, inputType? }; the AI answers from the trip data

export default router;
