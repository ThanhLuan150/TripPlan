import { Router } from "express";
import adminController from "../controllers/adminController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import { apiLimiter } from "../middleware/rateLimit.js";

const router = Router();

// rate limited before anything else (sign-in checks, database access)
router.use(apiLimiter);

// Everything here is for administrators only.
router.use(authenticate, requireRole("admin"));

router.get("/dashboard", adminController.dashboard);
router.get("/alerts", adminController.alerts);
router.get("/analytics", requirePermission("viewReports"), adminController.analytics); // ?from=YYYY-MM-DD&to=YYYY-MM-DD&granularity=day|week|month (UTC days, default last 30, max 366; day up to 92 days, default picks one): summary + previous period, series per day/week/month, reports by status/reason/type

router.get("/users", adminController.listUsers);                       // 1000 newest accounts
router.post("/users", adminController.createUser);                      // { fullname, username, email, password, phone?, role? } — active account
router.post("/users/bulk-status", adminController.bulkUpdateUsers);   // { ids, status, suspendReason? }: skips what cannot change
router.get("/users/:id", adminController.getUser);                     // account + trips, challenges, activity
router.patch("/users/:id", adminController.updateUser);                // { fullname?, email?, phone?, role?, status?, suspendReason? } — not your own account
router.post("/users/:id/suspend", adminController.suspendUser);        // { reason, days? } — days empty = indefinite (1..3650); never yourself (403), admins / non-active accounts 409; sessions end, data is kept
router.post("/users/:id/restore", adminController.restoreUser);        // { note? } — back to active; suspended (or deleted) accounts only
router.get("/users/:id/suspensions", adminController.userSuspensions); // moderation history, newest first: [{ kind: suspend|restore|expire, reason, until, days, actor, at }]
router.patch("/users/:id/role", adminController.changeUserRole);       // { role: "user" | "admin" } — never your own account (403), same role 409, logged "old → new"
router.delete("/users/:id",adminController.deleteUser);               // soft delete: the account can no longer sign in

router.get("/translations", adminController.listTranslations);                 // AI translations of the app texts already stored
router.delete("/translations/:platform/:lang", adminController.removeTranslation); // removes a bad one: it is made again when the language is opened

router.get("/trips", adminController.listTrips);
router.get("/trips/:id", adminController.getTrip);                      // trip + its days
router.get("/trips/:id/members", adminController.listTripMembers);       // the owner and the members (view / edit) of a trip
router.get("/invitations/stats", adminController.invitationStats);        // { total, byStatus: { pending, accepted, declined, revoked, expired }, acceptRate }
router.get("/trips/:id/invitations", adminController.listTripInvitations);  // invitations of a trip with their status (pending / accepted / declined / revoked / expired)
router.delete("/trips/:id/invitations/:invitationId", adminController.revokeTripInvitation); // revokes a pending invitation; logged
router.get("/split/stats", adminController.splitStats);                      // { groupExpenses, settlements, voidedSettlements, settledAmount } (counts only)
router.get("/trips/:id/split", adminController.tripSplit);                   // dispute view: balances, group expenses and settlement history of a trip
router.delete("/trips/:id/split/expenses/:expenseId", adminController.removeGroupExpense);   // removes a wrong / abusive group expense; logged
router.post("/trips/:id/split/settlements/:settlementId/void", adminController.voidSettlement); // undoes a disputed payment (kept in the history); logged
router.delete("/trips/:id/members/:userId", adminController.removeTripMember); // removes a member (never the owner); logged
router.get("/trips/:id/history", adminController.getTripHistory);        // change history of a trip (?page &limit)
router.delete("/trips/:id/share", adminController.revokeShare);       // turns the share link of a trip off (the old link stops working)
router.post("/export/pdf", adminController.exportPdf);                 // { title, subtitle?, columns[], rows[][], lang? } -> PDF of that table
router.post("/trips/:id/unpublish", adminController.unpublishTrip);    // takes a community post down: the trip goes back to private (kept, share link revoked)
router.get("/reviews", adminController.listReviews);                   // destination reviews, 1000 newest
router.delete("/reviews/:id", adminController.deleteReview);           // removes a review that breaks the rules (logged)
router.delete("/trips/:id", adminController.deleteTrip);               // soft delete: gone from the user's list too

router.get("/challenges", adminController.listChallenges);
router.patch("/challenges/:id", adminController.updateChallenge);      // { nameLocation?, challengeSummary?, points? }

router.delete("/challenges/:id", adminController.deleteChallenge);    // removes the challenge and its progress
router.get("/roles", adminController.roles);                          // { roles, members: { user, admin }, permissions: [{ permission, roles, editable }] }
router.get("/roles/:role/permissions", adminController.getRolePermissions); // { role, members, permissions: [{ permission, editable, allowed }] }
router.put("/roles/:role/permissions", adminController.updateRolePermissions); // { permissions: [...], confirm? } — "user" only, editable ones only; 409 CONFIRMATION_REQUIRED + impact when it takes rights from members
router.get("/ai", adminController.aiOverview);
// AI-008 Live Travel Copilot: usage and settings only. Counts, never a conversation, a message or a trip (they are private to their user)
router.get("/travel-assistant", requirePermission("viewReports"), adminController.travelAssistantOverview); // ?days=7|14|30 — settings, provider (never the key), requests / failure rate / latency, per day, failure codes, heaviest users
router.put("/travel-assistant/settings", requirePermission("manageSettings"), adminController.updateTravelAssistantSettings); // { enabled?, hourlyLimit?, dailyLimit?, timeoutSeconds?, preferredModel? } — the quota of each person, the switch, the provider timeout and the model tried first; logged
// AI-009 disruption assistant: counts and settings only, never a description, a trip or an analysis
router.get("/disruptions", requirePermission("viewReports"), adminController.disruptionOverview); // ?days=7|14|30 — requests, provider failures, categories, statuses, per day
router.put("/disruptions/settings", requirePermission("manageSettings"), adminController.updateDisruptionSettings); // { enabled?, hourlyLimit?, dailyLimit?, timeoutSeconds? }; logged
// AI-010 food & menu intelligence: counts and settings only, never a photo, a dish or a preference
router.get("/food-intelligence", requirePermission("viewReports"), adminController.foodOverview); // ?days=7|14|30 — requests, errors, processing time, per day, stored photos
router.put("/food-intelligence/settings", requirePermission("manageSettings"), adminController.updateFoodSettings); // { enabled?, hourlyLimit?, dailyLimit?, timeoutSeconds?, maxImageMb?, retentionDays?, preferredModel? }; logged
// AI-013 language coach: scenarios, languages, levels, limits and counts; never a conversation
router.get("/language-coach", requirePermission("viewReports"), adminController.languageOverview); // ?days=7|14|30
router.put("/language-coach/settings", requirePermission("manageSettings"), adminController.updateLanguageSettings); // { enabled?, targetLanguages?, levels?, hourlyLimit?, dailyLimit?, timeoutSeconds?, maxTurns?, preferredModel? }
router.get("/language-coach/scenarios", requirePermission("manageSettings"), adminController.languageScenarios);
router.post("/language-coach/scenarios", requirePermission("manageSettings"), adminController.createLanguageScenario); // { name, category, promptTemplate, difficulty?, supportedLanguages?, nameVi?, description?, descriptionVi?, isActive? }
router.patch("/language-coach/scenarios/:id", requirePermission("manageSettings"), adminController.updateLanguageScenario);
router.delete("/language-coach/scenarios/:id", requirePermission("manageSettings"), adminController.deleteLanguageScenario); // added ones only
// AI-014 landmark recognition: provider, limits, trusted sources, counts and error codes; never a photo or who asked
router.get("/landmarks", requirePermission("viewReports"), adminController.landmarkOverview); // ?days=7|14|30
router.put("/landmarks/settings", requirePermission("manageSettings"), adminController.updateLandmarkSettings); // { enabled?, wikipediaEnabled?, hourlyLimit?, dailyLimit?, timeoutSeconds?, maxImageMb?, retentionDays?, maxCandidates?, preferredModel? }
router.get("/landmarks/sources", requirePermission("manageSettings"), adminController.landmarkSources);
router.post("/landmarks/sources", requirePermission("manageSettings"), adminController.createLandmarkSource); // { name, landmarks[], information, url?, publisher? }
router.patch("/landmarks/sources/:id", requirePermission("manageSettings"), adminController.updateLandmarkSource); // status "revoked" stops backing statements
router.delete("/landmarks/sources/:id", requirePermission("manageSettings"), adminController.deleteLandmarkSource);
// AI-012 cultural intelligence: approved sources, moderation settings, generated content and counts; never whose it is
router.get("/cultural", requirePermission("viewReports"), adminController.culturalOverview); // ?days=7|14|30
router.put("/cultural/settings", requirePermission("manageSettings"), adminController.updateCulturalSettings); // { enabled?, showUnsourced?, blockedTerms?, hourlyLimit?, dailyLimit?, timeoutSeconds?, cacheDays?, preferredModel? }
router.get("/cultural/sources", requirePermission("manageSettings"), adminController.culturalSources);
router.post("/cultural/sources", requirePermission("manageSettings"), adminController.createCulturalSource); // { name, information, kind?, url?, publisher?, countryCode?, categories? }
router.patch("/cultural/sources/:id", requirePermission("manageSettings"), adminController.updateCulturalSource); // status "revoked" stops backing statements
router.delete("/cultural/sources/:id", requirePermission("manageSettings"), adminController.deleteCulturalSource);
router.get("/cultural/content", requirePermission("moderate"), adminController.culturalContent); // ?filter=all|flagged|hidden
router.get("/cultural/guides/:id", requirePermission("moderate"), adminController.culturalGuide);
router.patch("/cultural/guides/:id", requirePermission("moderate"), adminController.moderateCulturalGuide); // { status: "visible"|"hidden" }
router.delete("/cultural/guides/:id", requirePermission("moderate"), adminController.deleteCulturalGuide);
router.delete("/cultural/answers/:id", requirePermission("moderate"), adminController.deleteCulturalAnswer);
// AI-011 accessibility assistant: counts, settings, categories, verified sources and public places; never a person's needs
router.get("/accessibility", requirePermission("viewReports"), adminController.accessibilityOverview); // ?days=7|14|30
router.put("/accessibility/settings", requirePermission("manageSettings"), adminController.updateAccessibilitySettings); // { enabled?, openDataEnabled?, hourlyLimit?, dailyLimit?, timeoutSeconds?, cacheDays?, preferredModel? }
router.get("/accessibility/categories", requirePermission("manageSettings"), adminController.accessibilityCategories);
router.post("/accessibility/categories", requirePermission("manageSettings"), adminController.createAccessibilityCategory); // { labelEn, labelVi, order? }
router.patch("/accessibility/categories/:key", requirePermission("manageSettings"), adminController.updateAccessibilityCategory); // { enabled?, order?, labelEn?, labelVi? }
router.delete("/accessibility/categories/:key", requirePermission("manageSettings"), adminController.deleteAccessibilityCategory); // added ones only
router.get("/accessibility/sources", requirePermission("manageSettings"), adminController.accessibilitySources);
router.post("/accessibility/sources", requirePermission("manageSettings"), adminController.createAccessibilitySource); // { name, publisher?, url?, validForDays? }
router.patch("/accessibility/sources/:id", requirePermission("manageSettings"), adminController.updateAccessibilitySource); // status "revoked" stops its facts
router.delete("/accessibility/sources/:id", requirePermission("manageSettings"), adminController.deleteAccessibilitySource); // unused ones only
router.get("/accessibility/destinations", requirePermission("manageSettings"), adminController.accessibilityDestinations); // ?q=
router.post("/accessibility/destinations", requirePermission("manageSettings"), adminController.createAccessibilityDestination); // { name, province? }
router.put("/accessibility/destinations/:id/facts", requirePermission("manageSettings"), adminController.saveAccessibilityFacts); // { facts: [{ category, status, note?, sourceId, verifiedAt? }] }
router.delete("/accessibility/destinations/:id", requirePermission("manageSettings"), adminController.deleteAccessibilityDestination);
router.delete("/currency/cache", adminController.clearCurrencyCache);      // empties the stored exchange rates and the provider's cool down; the next conversion asks the provider again (recorded expenses keep their own rate)
router.delete("/weather/cache", adminController.clearWeatherCache);       // empties the stored forecasts / locations and the provider's cool down; the next view asks the provider again
router.get("/reports", adminController.reports);                       // ?period=7d|30d|90d
router.get("/logs", adminController.listLogs);

router.get("/comments/reported", adminController.listReportedComments);         // ?filter=all|pending|hidden — reported comments with reasons, counts and moderation history
router.post("/comments/:id/hide", adminController.hideComment);                  // { note? } — hides a comment (its text is no longer shown; replies stay)
router.post("/comments/:id/restore", adminController.restoreComment);            // { note? } — shows a hidden comment again

router.get("/moderation", adminController.listModeration);
router.get("/moderation/history", adminController.listModerationHistory);     // ?status=approved|rejected&from=&to= (date of the decision): decided reports, who decided and when
router.get("/moderation/history/:id", adminController.getModerationHistoryItem); // one decided report + what its decision wrote to the activity log
router.patch("/moderation/:id", adminController.decideModeration);     // { status: "approved" | "rejected" }

router.get("/videos", adminController.listVideos);
router.post("/videos", adminController.createVideo);
router.patch("/videos/:id", adminController.updateVideo);
router.delete("/videos/:id", adminController.deleteVideo);

router.get("/showcase", adminController.listShowcase);                // pictures of the home page of the app
router.post("/showcase", adminController.createShowcase);               // { kind: "banner"|"suggestion", imageUrl, title?, location?, status?, sortOrder? }
router.patch("/showcase/:id", adminController.updateShowcase);
router.delete("/showcase/:id", adminController.deleteShowcase);

router.get("/announcements", adminController.listAnnouncements);
router.post("/announcements", adminController.createAnnouncement);
router.patch("/announcements/:id", adminController.updateAnnouncement);
router.delete("/announcements/:id", adminController.deleteAnnouncement);

router.get("/settings", adminController.getSettings);
router.put("/settings", adminController.saveSettings);                 // { appName?, supportEmail?, hotline? }

export default router;
