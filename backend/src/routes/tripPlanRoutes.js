import { Router } from "express";
import tripPlanController from "../controllers/tripPlanController.js";
import tripPostController from "../controllers/tripPostController.js";
import tripNoteController from "../controllers/tripNoteController.js";
import tripExpenseController from "../controllers/tripExpenseController.js";
import tripBudgetController from "../controllers/tripBudgetController.js";
import tripRouteController from "../controllers/tripRouteController.js";
import tripDayRegenerateController from "../controllers/tripDayRegenerateController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { ownExpense, ownNote, ownTrip, validTripId } from "../middleware/ownership.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips")); // an admin can switch this permission off for "user"

router.post("/", tripPlanController.generatePlans);                      // role: user|admin — AI suggestions, nothing saved
router.post("/save-trip", logActivity("createTrip", (req) => req.body?.nameTrip), tripPlanController.saveTrip);                  // role: user|admin — saves the chosen plan for req.user
router.get("/get-trip", tripPlanController.listTrips);                   // role: user|admin — own trips
router.get("/get-trip/:id", ownTrip, tripPlanController.getTripDetail);  // role: user|admin + owner of the trip
router.get("/favorites", tripPlanController.listFavoriteTrips);          // role: user|admin — own favorite trips (deleted trips left out)
router.post("/:id/favorite", ownTrip, tripPlanController.addFavoriteTrip);  // role: user|admin + owner of the trip — idempotent
router.delete("/:id/favorite", validTripId, tripPlanController.removeFavoriteTrip); // role: user|admin — removes only the caller's own favorite
router.post("/:id/duplicate", ownTrip, logActivity("createTrip", (req) => `${req.trip?.nameTrip} (duplicate)`), tripPlanController.duplicateTrip); // role: user|admin + owner of the trip — copy owned by req.user
router.get("/:id/export-pdf", ownTrip, tripPlanController.exportTripPdf); // role: user|admin + owner of the trip — read only, PDF download
router.get("/:id/share", ownTrip, tripPlanController.getShareStatus);    // role: user|admin + owner of the trip
router.post("/:id/share", ownTrip, tripPlanController.enableShare);      // role: user|admin + owner of the trip — idempotent
router.delete("/:id/share", ownTrip, tripPlanController.disableShare);   // role: user|admin + owner of the trip — revokes the link
router.get("/:id/visibility", ownTrip, tripPlanController.getVisibility);   // role: user|admin + owner of the trip
router.put("/:id/visibility", ownTrip, tripPlanController.setVisibility);   // role: user|admin + owner of the trip — { visibility: "public" | "private" }
router.get("/:id/post", ownTrip, tripPostController.getPost);              // role: user|admin + owner of the trip — is the trip shared as a post, and its introduction
router.post("/:id/post", ownTrip, tripPostController.sharePost); // role: user|admin + owner of the trip — { content? }; makes the trip public as a post (idempotent)
router.put("/:id/post/audience", ownTrip, tripPostController.setAudience); // role: user|admin + owner of the trip — { audience: "public" | "followers" | "only_me" }; who sees the post
router.delete("/:id/post", ownTrip, tripPostController.removePost);        // role: user|admin + owner of the trip — removes the post: the trip goes private (idempotent)
router.get("/:id/notes", ownTrip, tripNoteController.listNotes);         // role: user|admin + owner of the trip — only the caller's own notes
router.post("/:id/notes", ownTrip, tripNoteController.createNote);       // role: user|admin + owner of the trip — { content }
router.put("/:id/notes/:noteId", ownTrip, ownNote, tripNoteController.updateNote);    // role: user|admin + owner of the trip and of the note — { content }
router.delete("/:id/notes/:noteId", ownTrip, ownNote, tripNoteController.deleteNote); // role: user|admin + owner of the trip and of the note
router.post("/:id/places", ownTrip, tripPlanController.addPlace);              // role: user|admin + owner of the trip — { name, dayId, province?, summary? }; adds one place to a day
router.post("/:id/ai-edit", ownTrip, tripPlanController.proposeAiEdit);         // role: user|admin + owner of the trip — { instruction }; AI proposal, NOTHING is saved
router.post("/:id/ai-edit/apply", ownTrip, tripPlanController.applyAiEdit);     // role: user|admin + owner of the trip — { proposalId }; saves the stored proposal the user accepted
router.delete("/:id/ai-edit/:proposalId", ownTrip, tripPlanController.discardAiEdit); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.post("/:id/route-optimization", ownTrip, tripRouteController.propose);          // role: user|admin + owner of the trip — { dayId }; proposed visiting order of one day, NOTHING is saved
router.post("/:id/route-optimization/apply", ownTrip, tripRouteController.apply);      // role: user|admin + owner of the trip — { proposalId }; saves the stored order the user accepted
router.delete("/:id/route-optimization/:proposalId", ownTrip, tripRouteController.discard); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.post("/:id/day-regeneration", ownTrip, tripDayRegenerateController.propose);          // role: user|admin + owner of the trip — { dayId, instruction? }; AI replacement of ONE day, NOTHING is saved
router.post("/:id/day-regeneration/apply", ownTrip, tripDayRegenerateController.apply);      // role: user|admin + owner of the trip — { proposalId }; saves the stored day the user accepted (that day only)
router.delete("/:id/day-regeneration/:proposalId", ownTrip, tripDayRegenerateController.discard); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.get("/:id/budget-estimate", ownTrip, tripBudgetController.getEstimate);  // role: user|admin + owner of the trip — the saved AI estimate or null
router.post("/:id/budget-estimate", ownTrip, tripBudgetController.estimate);     // role: user|admin + owner of the trip — { travelers?, spendingLevel? }; AI estimate, saved as an estimate (never an expense)
router.put("/:id/budget-estimate", ownTrip, tripBudgetController.updateEstimate); // role: user|admin + owner of the trip — { categories: [{ key, amount }] }; total recomputed
router.get("/:id/expenses", ownTrip, tripExpenseController.listExpenses);     // role: user|admin + owner of the trip — ?from=&to=&category=; the caller's own expenses + their total
router.get("/:id/expenses/summary", ownTrip, tripExpenseController.summary);   // role: user|admin + owner of the trip — spent vs the AI budget (read only), by category and by day
router.get("/:id/expenses/export-pdf", ownTrip, tripExpenseController.exportPdf); // role: user|admin + owner of the trip — ?lang=; PDF report, read only
router.post("/:id/expenses", ownTrip, tripExpenseController.createExpense);    // role: user|admin + owner of the trip — { name, amount, category, date, location?, note? }; never touches the AI estimate
router.put("/:id/expenses/:expenseId", ownTrip, ownExpense, tripExpenseController.updateExpense);    // role: user|admin + owner of the trip and of the expense — same body as create
router.delete("/:id/expenses/:expenseId", ownTrip, ownExpense, tripExpenseController.deleteExpense); // role: user|admin + owner of the trip and of the expense
router.delete("/:id", ownTrip, tripPlanController.deleteTrip);           // role: user|admin + owner of the trip — soft delete
router.get("/location/:id", ownTrip, tripPlanController.getTripLocations); // role: user|admin + owner of the trip

export default router;
