import { Router } from "express";
import notificationController from "../controllers/notificationController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();
const own = [authenticate, requireRole("user", "admin")];

router.use(apiLimiter);

// all of them concern the CALLER's own notifications only (never an id of someone else)
router.get("/", ...own, notificationController.list);                       // role: user|admin — own community activity (post_like, post_comment, comment_reply, comment_like, new_follower, mention, post_save) + reminders, newest first: ?page &limit (max 50) &unread=true &type -> { items (each with commentId, actor), page, limit, total, unreadCount }
router.get("/unread-count", ...own, notificationController.unreadCount);    // role: user|admin — the badge number
router.get("/reminder-settings", ...own, notificationController.getReminderSettings);  // role: user|admin — own reminder settings (+ defaults)
router.put("/reminder-settings", ...own, notificationController.saveReminderSettings); // role: user|admin — { timezone?, tripTime?, tripStart?: { enabled?, daysBefore? }, tripEnd?: {...}, daily?: { enabled?, time? } }
router.post("/read-all", ...own, notificationController.markAllRead);       // role: user|admin — mark all own as read
router.delete("/", ...own, notificationController.clear);                   // role: user|admin — delete all own
router.patch("/:id/read", ...own, notificationController.markRead);         // role: user|admin — mark one as read
router.patch("/:id/unread", ...own, notificationController.markUnread);     // role: user|admin — mark one as unread
router.delete("/:id", ...own, notificationController.remove);               // role: user|admin — delete one

export default router;
