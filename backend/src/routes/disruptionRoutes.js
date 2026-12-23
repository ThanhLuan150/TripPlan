import { Router } from "express";
import disruptionController from "../controllers/disruptionController.js";
import authenticate from "../middleware/auth.js";
import requireRole from "../middleware/requireRole.js";
import requirePermission from "../middleware/requirePermission.js";
import logActivity from "../middleware/logActivity.js";
import { editDisruption, viewDisruption } from "../middleware/disruptionAccess.js";
import { editTrip, viewTrip } from "../middleware/ownership.js";
import { apiLimiter } from "../middleware/rateLimit.js";

// AI-009 AI Travel Disruption Recovery Assistant. Same permission as the trips: an admin can switch "planTrips" off.
const guard = [authenticate, requireRole("user", "admin"), requirePermission("planTrips")];

// mounted at /trips
export const tripDisruptionRouter = Router();
// rate limited before anything else (sign-in checks, database access)
tripDisruptionRouter.use(apiLimiter);
tripDisruptionRouter.post("/:id/disruptions", guard, editTrip, disruptionController.report); // role: user|admin + owner or "edit" member — { category, customCategory?, description, affectedActivityIds?, date?, expectedDelayMinutes?, attachments? }
tripDisruptionRouter.get("/:id/disruptions", guard, viewTrip, disruptionController.list);    // role: user|admin + owner or any member — newest first

// mounted at /disruptions
export const disruptionRouter = Router();
disruptionRouter.use(apiLimiter);
disruptionRouter.get("/:id", guard, viewDisruption, disruptionController.get); // role: user|admin + owner or any member — report, analysis, options with previews, history
disruptionRouter.post("/:id/analyze", guard, editDisruption, logActivity("useAi", () => "disruption analysis"), disruptionController.analyze);                  // AI impact analysis; changes no trip
disruptionRouter.post("/:id/recovery-options", guard, editDisruption, logActivity("useAi", () => "disruption recovery"), disruptionController.recoveryOptions); // AI scenarios; changes no trip
disruptionRouter.post("/:id/apply", guard, editDisruption, disruptionController.apply); // { suggestionId, confirm: true } — the only way a scenario changes the trip
disruptionRouter.post("/:id/undo", guard, editDisruption, disruptionController.undo);   // { confirm: true } — puts the original days back
