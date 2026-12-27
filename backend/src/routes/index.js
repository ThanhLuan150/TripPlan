import { Router } from "express";
import authRoutes from "./authRoutes.js";
import userRoutes from "./userRoutes.js";
import chatRoutes from "./chatRoutes.js";
import tripPlanRoutes from "./tripPlanRoutes.js";
import rankingRoutes from "./rankingRoutes.js";
import challengeRoutes from "./challengeRoutes.js";
import uploadRoutes from "./uploadRoutes.js";
import adminRoutes from "./adminRoutes.js";
import contentRoutes from "./contentRoutes.js";
import geoRoutes from "./geoRoutes.js";
import sharedTripRoutes from "./sharedTripRoutes.js";
import publicTripRoutes from "./publicTripRoutes.js";
import destinationRoutes from "./destinationRoutes.js";
import destinationReviewRoutes from "./destinationReviewRoutes.js";
import recentDestinationRoutes from "./recentDestinationRoutes.js";
import searchHistoryRoutes from "./searchHistoryRoutes.js";
import globalSearchRoutes from "./globalSearchRoutes.js";
import i18nRoutes from "./i18nRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import currencyRoutes from "./currencyRoutes.js";
import travelAssistantRoutes from "./travelAssistantRoutes.js";
import { disruptionRouter, tripDisruptionRouter } from "./disruptionRoutes.js";
import foodIntelligenceRoutes from "./foodIntelligenceRoutes.js";
import accessibilityRoutes from "./accessibilityRoutes.js";
import culturalRoutes from "./culturalRoutes.js";
import languageCoachRoutes from "./languageCoachRoutes.js";
import landmarkRoutes from "./landmarkRoutes.js";

// Same base paths as before, so existing clients keep working.
const router = Router();

router.use("/auth", authRoutes);
router.use("/user", userRoutes);
router.use("/chat", chatRoutes);
router.use("/trip-plan", tripPlanRoutes);
router.use("/travel-assistant", travelAssistantRoutes); // AI-008 Live Travel Copilot: the caller's own conversations about a trip they can open
router.use("/trips", tripDisruptionRouter); // AI-009 POST/GET /trips/:id/disruptions
router.use("/disruptions", disruptionRouter); // AI-009 analyze, recovery options, apply, undo
router.use("/food-intelligence", foodIntelligenceRoutes); // AI-010 menu photo analysis, dishes, food preferences, saved dishes (private)
router.use("/accessibility", accessibilityRoutes); // AI-011 accessibility preferences, place analysis, assessments, comparison (private)
router.use("/cultural-intelligence", culturalRoutes); // AI-012 cultural guides, questions and history (private)
router.use("/language-coach", languageCoachRoutes); // AI-013 roleplay scenarios, practice sessions, feedback and progress (private)
router.use("/landmark-recognition", landmarkRoutes); // AI-014 photo recognition, details, questions, history, saved landmarks (private)
router.use("/i18n", i18nRoutes); // GET /i18n/:platform/:lang: app texts translated by the AI (public)
router.use("/destinations", destinationRoutes); // POST /destinations/recommend: AI destination suggestions, nothing saved
router.use("/destination-reviews", destinationReviewRoutes); // reviews (1-5 stars) of a destination: public read, signed-in write
router.use("/recent-destinations", recentDestinationRoutes); // the caller's own recently opened destinations (private)
router.use("/search-history", searchHistoryRoutes); // the caller's own recent Explore search keywords (private)
router.use("/search", globalSearchRoutes); // UX-006 GET /search, /search/suggest, /search/popular: one keyword over trips, posts, people and places (signed-in users)
router.use("/shared", sharedTripRoutes); // GET /shared/:token: public, read only view of a shared trip
router.use("/public-trip", publicTripRoutes); // GET /public-trip/:id: read only view of a public trip, no sign-in
router.use("/notifications", notificationRoutes); // the caller's own reminders: list, badge, read, delete, reminder settings (private)
router.use("/currency", currencyRoutes); // GET /currency/currencies|rate|convert: exchange rates of the provider, cached (signed-in users)
router.use("/rankings", rankingRoutes);
router.use("/challenge", challengeRoutes);
router.use(uploadRoutes); // POST /upload/image, GET /files/:id
router.use("/geo", geoRoutes); // GET /geo/reverse: province of a position
router.use("/admin", adminRoutes); // admin panel (role "admin")
router.use(contentRoutes); // GET /videos, /settings, /announcements; POST /reports

export default router;
