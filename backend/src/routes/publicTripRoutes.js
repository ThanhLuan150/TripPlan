import { Router } from "express";
import publicTripController from "../controllers/publicTripController.js";
import postLikeController from "../controllers/postLikeController.js";
import tripPostController from "../controllers/tripPostController.js";
import postCommentController from "../controllers/postCommentController.js";
import savedPostController from "../controllers/savedPostController.js";
import authenticate from "../middleware/auth.js";
import optionalAuth from "../middleware/optionalAuth.js";
import requireRole from "../middleware/requireRole.js";
import logActivity from "../middleware/logActivity.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// limited per IP before touching the database (the readers are not signed in)
router.use(apiLimiter);

router.get("/", optionalAuth, publicTripController.listPublicTrips);   // no sign-in: cards of public trips (+ likesCount, liked when signed in), ?page&limit
router.get("/:id", optionalAuth, publicTripController.getPublicTrip);  // no sign-in: public trips only, read only (+ likesCount, liked when signed in)
router.post("/:id/copy", authenticate, requireRole("user", "admin"), logActivity("createTrip", (req) => `copy of public trip ${req.params.id}`), publicTripController.copyPublicTrip); // role: user|admin — private copy owned by req.user

router.post("/:id/like", authenticate, requireRole("user", "admin"), postLikeController.like);     // role: user|admin — like a public post (no duplicate, idempotent)
router.delete("/:id/like", authenticate, requireRole("user", "admin"), postLikeController.unlike); // role: user|admin — remove the caller's own like (idempotent)

router.get("/:id/reactions", optionalAuth, postLikeController.listReactions);                                                  // no sign-in: who reacted to a public post (name + photo + type), newest first, ?type&page&limit

router.post("/:id/save", authenticate, requireRole("user", "admin"), savedPostController.save);     // role: user|admin — save a public post to read later (no duplicate, idempotent)
router.delete("/:id/save", authenticate, requireRole("user", "admin"), savedPostController.unsave); // role: user|admin — remove the caller's own saved post (idempotent)

router.get("/:id/comments", optionalAuth, postCommentController.list);                                              // no sign-in: comments of a post the viewer may read, ?page&limit&sort=oldest|newest|relevant (canEdit / canDelete / liked when signed in)
router.post("/:id/comments", authenticate, requireRole("user", "admin"), postCommentController.add);                // role: user|admin — { content, parentId? }; comment on a post (parentId: reply to a comment)
router.delete("/:id/comments/:commentId", authenticate, requireRole("user", "admin"), postCommentController.remove); // role: user|admin — the comment's writer, the post's owner or an admin
router.get("/:id/mention-suggestions", authenticate, requireRole("user", "admin"), postCommentController.mentionSuggestions); // role: user|admin — ?q= (what follows the @): active accounts to @mention, [{ id, username, fullname, image }]
router.post("/:id/comments/:commentId/report", authenticate, requireRole("user", "admin"), postCommentController.report);      // role: user|admin — { reason, description? }; report a comment (one per user, never your own)
router.get("/:id/comments/:commentId/replies", optionalAuth, postCommentController.listReplies);                                // no sign-in: the replies of a comment, oldest first, ?page&limit
router.put("/:id/comments/:commentId", authenticate, requireRole("user", "admin"), postCommentController.edit);                   // role: user|admin — { content }; only the comment's writer
router.post("/:id/comments/:commentId/like", authenticate, requireRole("user", "admin"), postCommentController.like);              // role: user|admin — like a comment (idempotent)
router.delete("/:id/comments/:commentId/like", authenticate, requireRole("user", "admin"), postCommentController.unlike);          // role: user|admin — remove the caller's like of a comment (idempotent)

router.post("/:id/report", authenticate, requireRole("user", "admin"), tripPostController.reportPost); // role: user|admin — { reason, description? }; report a public post (one per user, never your own)

export default router;
