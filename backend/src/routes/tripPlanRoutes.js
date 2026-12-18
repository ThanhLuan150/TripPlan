import { Router } from "express";
import tripPlanController from "../controllers/tripPlanController.js";
import tripPostController from "../controllers/tripPostController.js";
import tripNoteController from "../controllers/tripNoteController.js";
import tripExpenseController from "../controllers/tripExpenseController.js";
import tripSplitController from "../controllers/tripSplitController.js";
import tripPackingController from "../controllers/tripPackingController.js";
import tripWeatherController from "../controllers/tripWeatherController.js";
import tripCurrencyController from "../controllers/tripCurrencyController.js";
import tripInvitationController from "../controllers/tripInvitationController.js";
import tripMemberController from "../controllers/tripMemberController.js";
import tripBudgetController from "../controllers/tripBudgetController.js";
import tripRouteController from "../controllers/tripRouteController.js";
import tripDayRegenerateController from "../controllers/tripDayRegenerateController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import recordChange from "../middleware/recordChange.js";
import { editTrip, ownExpense, ownNote, ownTrip, validTripId, viewTrip } from "../middleware/ownership.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

router.use(authenticate, requireRole("user", "admin"), requirePermission("planTrips")); // an admin can switch this permission off for "user"

router.post("/", tripPlanController.generatePlans);                      // role: user|admin — AI suggestions, nothing saved
router.post("/save-trip", logActivity("createTrip", (req) => req.body?.nameTrip), tripPlanController.saveTrip);                  // role: user|admin — saves the chosen plan for req.user
router.get("/get-trip", tripPlanController.listTrips);                   // role: user|admin — own trips
router.get("/get-trip/:id", viewTrip, tripPlanController.getTripDetail);  // role: user|admin + owner of the trip
router.get("/shared-with-me", tripMemberController.listSharedWithMe); // role: user|admin — trips other people shared with the caller (view / edit)
router.get("/invitations", tripInvitationController.listMine);           // role: user|admin — pending invitations sent to the caller
router.get("/invitations/count", tripInvitationController.countMine);    // role: user|admin — { count } of pending invitations (badge)
router.post("/invitations/:invitationId/accept", tripInvitationController.accept);   // role: user|admin + the invited person — becomes a member with the invited role
router.post("/invitations/:invitationId/decline", tripInvitationController.decline); // role: user|admin + the invited person
router.get("/favorites", tripPlanController.listFavoriteTrips);          // role: user|admin — own favorite trips (deleted trips left out)
router.post("/:id/favorite", ownTrip, tripPlanController.addFavoriteTrip);  // role: user|admin + owner of the trip — idempotent
router.delete("/:id/favorite", validTripId, tripPlanController.removeFavoriteTrip); // role: user|admin — removes only the caller's own favorite
router.post("/:id/duplicate", ownTrip, logActivity("createTrip", (req) => `${req.trip?.nameTrip} (duplicate)`), tripPlanController.duplicateTrip); // role: user|admin + owner of the trip — copy owned by req.user
router.get("/:id/export-pdf", viewTrip, tripPlanController.exportTripPdf); // role: user|admin + owner of the trip — read only, PDF download
router.get("/:id/share", ownTrip, tripPlanController.getShareStatus);    // role: user|admin + owner of the trip
router.post("/:id/share", ownTrip, tripPlanController.enableShare);      // role: user|admin + owner of the trip — idempotent
router.delete("/:id/share", ownTrip, tripPlanController.disableShare);   // role: user|admin + owner of the trip — revokes the link
router.get("/:id/members", viewTrip, tripMemberController.list);           // role: user|admin + owner or member — owner and members with their roles
router.post("/:id/members", ownTrip, tripMemberController.invite);          // role: user|admin + owner of the trip — { identifier: username | e-mail, role?: "view" | "edit" }
router.get("/:id/invitations", ownTrip, tripInvitationController.listForTrip);   // role: user|admin + owner of the trip — invitations with their status
router.post("/:id/invitations", ownTrip, tripInvitationController.invite);          // role: user|admin + owner of the trip — { identifier, role? }; sends a pending invitation (7 days)
router.delete("/:id/invitations/:invitationId", ownTrip, tripInvitationController.revoke); // role: user|admin + owner of the trip — revokes a pending invitation
router.patch("/:id/members/:userId", ownTrip, tripMemberController.changeRole); // role: user|admin + owner of the trip — { role: "view" | "edit" }; the owner can never be changed
router.delete("/:id/members/:userId", viewTrip, tripMemberController.remove);   // role: user|admin + owner (anybody) or member (only themself = leave the trip)
router.get("/:id/history", ownTrip, tripMemberController.history);          // role: user|admin + owner of the trip — change history, newest first (?page &limit)
router.get("/:id/visibility", ownTrip, tripPlanController.getVisibility);   // role: user|admin + owner of the trip
router.put("/:id/description", ownTrip, tripPlanController.setDescription); // role: user|admin + owner of the trip — { description }: text up to 500 characters, blank removes it (400 if longer / not text); searched by the global search
router.put("/:id/visibility", ownTrip, tripPlanController.setVisibility);   // role: user|admin + owner of the trip — { visibility: "public" | "private" }
router.get("/:id/post", ownTrip, tripPostController.getPost);              // role: user|admin + owner of the trip — is the trip shared as a post, and its introduction
router.post("/:id/post", ownTrip, tripPostController.sharePost); // role: user|admin + owner of the trip — { content? }; makes the trip public as a post (idempotent)
router.put("/:id/post/audience", ownTrip, tripPostController.setAudience); // role: user|admin + owner of the trip — { audience: "public" | "followers" | "only_me" }; who sees the post
router.delete("/:id/post", ownTrip, tripPostController.removePost);        // role: user|admin + owner of the trip — removes the post: the trip goes private (idempotent)
router.get("/:id/notes", ownTrip, tripNoteController.listNotes);         // role: user|admin + owner of the trip — only the caller's own notes
router.post("/:id/notes", ownTrip, tripNoteController.createNote);       // role: user|admin + owner of the trip — { content }
router.put("/:id/notes/:noteId", ownTrip, ownNote, tripNoteController.updateNote);    // role: user|admin + owner of the trip and of the note — { content }
router.delete("/:id/notes/:noteId", ownTrip, ownNote, tripNoteController.deleteNote); // role: user|admin + owner of the trip and of the note
router.post("/:id/places", editTrip, recordChange("addPlace", (req) => req.body?.name), tripPlanController.addPlace);              // role: user|admin + owner of the trip — { name, dayId, province?, summary? }; adds one place to a day
router.post("/:id/ai-edit", editTrip, tripPlanController.proposeAiEdit);         // role: user|admin + owner of the trip — { instruction }; AI proposal, NOTHING is saved
router.post("/:id/ai-edit/apply", editTrip, recordChange("applyAiEdit"), tripPlanController.applyAiEdit);     // role: user|admin + owner of the trip — { proposalId }; saves the stored proposal the user accepted
router.delete("/:id/ai-edit/:proposalId", editTrip, tripPlanController.discardAiEdit); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.post("/:id/route-optimization", editTrip, tripRouteController.propose);          // role: user|admin + owner of the trip — { dayId }; proposed visiting order of one day, NOTHING is saved
router.post("/:id/route-optimization/apply", editTrip, recordChange("applyRoute"), tripRouteController.apply);      // role: user|admin + owner of the trip — { proposalId }; saves the stored order the user accepted
router.delete("/:id/route-optimization/:proposalId", editTrip, tripRouteController.discard); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.post("/:id/day-regeneration", editTrip, tripDayRegenerateController.propose);          // role: user|admin + owner of the trip — { dayId, instruction? }; AI replacement of ONE day, NOTHING is saved
router.post("/:id/day-regeneration/apply", editTrip, recordChange("applyDayRegeneration"), tripDayRegenerateController.apply);      // role: user|admin + owner of the trip — { proposalId }; saves the stored day the user accepted (that day only)
router.delete("/:id/day-regeneration/:proposalId", editTrip, tripDayRegenerateController.discard); // role: user|admin + owner of the trip — Reject: forgets the proposal
router.get("/:id/budget-estimate", ownTrip, tripBudgetController.getEstimate);  // role: user|admin + owner of the trip — the saved AI estimate or null
router.post("/:id/budget-estimate", ownTrip, tripBudgetController.estimate);     // role: user|admin + owner of the trip — { travelers?, spendingLevel? }; AI estimate, saved as an estimate (never an expense)
router.put("/:id/budget-estimate", ownTrip, tripBudgetController.updateEstimate); // role: user|admin + owner of the trip — { categories: [{ key, amount }] }; total recomputed
router.get("/:id/expenses", ownTrip, tripExpenseController.listExpenses);     // role: user|admin + owner of the trip — ?from=&to=&category=; the caller's own expenses + their total
router.get("/:id/expenses/summary", ownTrip, tripExpenseController.summary);   // role: user|admin + owner of the trip — spent vs the AI budget (read only), by category and by day
router.get("/:id/expenses/export-pdf", ownTrip, tripExpenseController.exportPdf); // role: user|admin + owner of the trip — ?lang=; PDF report, read only
router.post("/:id/expenses", ownTrip, tripExpenseController.createExpense);    // role: user|admin + owner of the trip — { name, amount, category, date, location?, note? }; never touches the AI estimate
router.put("/:id/expenses/:expenseId", ownTrip, ownExpense, tripExpenseController.updateExpense);    // role: user|admin + owner of the trip and of the expense — same body as create
router.delete("/:id/expenses/:expenseId", ownTrip, ownExpense, tripExpenseController.deleteExpense); // role: user|admin + owner of the trip and of the expense
// TRIP-003 group expense splitting: every member of the trip (owner, edit, view) takes part; a stranger gets 404
router.get("/:id/split/expenses", viewTrip, tripSplitController.listExpenses);          // role: user|admin + owner or member — group expenses with who paid and the shares
router.post("/:id/split/expenses", viewTrip, tripSplitController.createExpense);        // role: user|admin + owner or member — { name, amount, category, date, splitType: "equal"|"custom", paidBy?, participants? }
router.get("/:id/split/expenses/:expenseId", viewTrip, tripSplitController.getExpense); // role: user|admin + owner or member — one group expense with its shares
router.put("/:id/split/expenses/:expenseId", viewTrip, tripSplitController.updateExpense);    // role: user|admin + the author of the expense or the trip owner — same body as create
router.delete("/:id/split/expenses/:expenseId", viewTrip, tripSplitController.deleteExpense); // role: user|admin + the author of the expense or the trip owner
router.get("/:id/split/balances", viewTrip, tripSplitController.overview);              // role: user|admin + owner or member — paid / owed per person and who owes whom
router.get("/:id/split/settlements", viewTrip, tripSplitController.listSettlements);    // role: user|admin + owner or member — settlement history
router.post("/:id/split/settlements", viewTrip, tripSplitController.createSettlement); // role: user|admin + the debtor, the creditor or the owner — { from, to, amount?, note? }; marks a debt as paid
router.post("/:id/split/settlements/:settlementId/void", viewTrip, tripSplitController.voidSettlement); // role: user|admin + the two people or the owner — undoes a payment (kept in the history)
// TRIP-006 multi-currency: the default currency of the trip (new expenses start with it); expenses keep their original currency
router.get("/:id/currency", viewTrip, tripCurrencyController.get);   // role: user|admin + owner or member — { currency, decimals, ledgerCurrency }
router.put("/:id/currency", ownTrip, tripCurrencyController.set);    // role: user|admin + owner of the trip — { currency }; recorded expenses are never changed
// TRIP-005 weather forecast: read only for anybody who can open the trip; the AI suggestion only PROPOSES (saved through /day-regeneration/apply)
router.get("/:id/weather", viewTrip, tripWeatherController.getTrip);                 // role: user|admin + owner or member — forecast of the destination for each trip day, with the real forecast range of the provider
router.get("/:id/weather/days/:dayId", viewTrip, tripWeatherController.getDay);       // role: user|admin + owner or member — one day: destination + each place of the day
router.post("/:id/weather/ai-suggestion", editTrip, logActivity("useAi", (req) => `weather: ${req.trip?.nameTrip ?? ""}`), tripWeatherController.suggest); // role: user|admin + owner or EDIT member — { dayId }; AI proposal for that day because of its weather, NOTHING is saved (same proposal as /day-regeneration)

// TRIP-004 packing list and travel checklist: each person who can open the trip (owner, edit, view) has a list of their own; a stranger gets 404
router.get("/:id/packing", viewTrip, tripPackingController.get);                 // role: user|admin + owner or member — the caller's own packing list with its items and progress (packing: null when none yet)
router.post("/:id/packing", viewTrip, tripPackingController.create);              // role: user|admin + owner or member — creates the (empty) list; 201, or 200 when it already exists
router.delete("/:id/packing", viewTrip, tripPackingController.remove);            // role: user|admin + owner or member — deletes the caller's list and items (idempotent)
router.post("/:id/packing/generate", viewTrip, logActivity("useAi", (req) => `packing: ${req.trip?.nameTrip ?? ""}`), tripPackingController.generate); // role: user|admin + owner or member — { tripType?, notes? }; AI suggestions put on the list (what the user added or packed stays)
router.post("/:id/packing/items", viewTrip, tripPackingController.addItem);       // role: user|admin + owner or member — { name, category?, quantity?, note? }; adds an item by hand
router.put("/:id/packing/items/:itemId", viewTrip, tripPackingController.updateItem);        // role: user|admin + owner or member — { name?, category?, quantity?, note? }
router.patch("/:id/packing/items/:itemId/packed", viewTrip, tripPackingController.setPacked); // role: user|admin + owner or member — { packed: true | false }; marks / unmarks
router.delete("/:id/packing/items/:itemId", viewTrip, tripPackingController.removeItem);     // role: user|admin + owner or member
router.post("/:id/packing/categories", viewTrip, tripPackingController.addCategory);          // role: user|admin + owner or member — { name }; an own category (max 10)
router.put("/:id/packing/categories/:categoryId", viewTrip, tripPackingController.renameCategory);    // role: user|admin + owner or member — { name }
router.delete("/:id/packing/categories/:categoryId", viewTrip, tripPackingController.removeCategory); // role: user|admin + owner or member — its items move to "other"
router.delete("/:id", ownTrip, tripPlanController.deleteTrip);           // role: user|admin + owner of the trip — soft delete
router.get("/location/:id", viewTrip, tripPlanController.getTripLocations); // role: user|admin + owner of the trip

export default router;
