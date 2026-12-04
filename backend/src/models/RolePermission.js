import mongoose from "mongoose";

// Permissions an admin took away from a role (only what the catalog marks as
// editable). No document = the defaults of services/permissionService.js apply.
const RolePermissionSchema = mongoose.Schema({
    role: { type: String, required: true, unique: true },
    denied: { type: [String], default: [] },
    updatedBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    updatedAt: { type: Date, default: Date.now },
});

const RolePermission = mongoose.model("RolePermission", RolePermissionSchema);

export default RolePermission;
