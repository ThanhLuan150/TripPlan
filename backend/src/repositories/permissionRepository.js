import RolePermission from "../models/RolePermission.js";

// Queries over the permissions an admin took away from a role.

const getDenied = async (role) => {
    const doc = await RolePermission.findOne({ role }).lean();
    return doc?.denied ?? [];
};

const setDenied = (role, denied, updatedBy) =>
    RolePermission.findOneAndUpdate(
        { role },
        { $set: { denied, updatedBy, updatedAt: new Date() } },
        { upsert: true, new: true },
    ).lean();

export default { getDenied, setDenied };
