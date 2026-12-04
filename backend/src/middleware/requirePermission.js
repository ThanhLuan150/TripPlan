import permissionService from "../services/permissionService.js";
import asyncHandler from "../utils/asyncHandler.js";
import HttpError from "../utils/HttpError.js";

// Permission check, after `authenticate`: the permission of the role as the
// admin set it in "Roles & permissions" (admins always pass).
//   router.use(authenticate, requireRole("user", "admin"), requirePermission("chatAi"))
const requirePermission = (permission) =>
    asyncHandler(async (req, res, next) => {
        if (!(await permissionService.can(req.user, permission))) {
            throw new HttpError(403, "Permission denied");
        }
        next();
    });

export default requirePermission;
