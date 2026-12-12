import mongoose from "mongoose";
import tripMemberRepository from "../repositories/tripMemberRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import userRepository from "../repositories/userRepository.js";
import tripChangeService from "./tripChangeService.js";
import HttpError from "../utils/HttpError.js";
import { MEMBER_ROLES } from "../models/TripMember.js";

// Members of a trip (TRIP-001): the owner invites people, changes their role (view / edit) and removes
// them; a member may leave. The owner is never a member and nobody can change or remove the owner.
// `trip` is loaded by the access middleware; `actor` is req.user. Ids from the client are only ever
// compared with the trip's own members, never trusted.

export const MAX_MEMBERS = 20;

const sameId = (a, b) => String(a) === String(b);
const bad = (message, code) => new HttpError(400, message, code ? { code } : undefined);

const checkRole = (role) => {
    if (!MEMBER_ROLES.includes(role)) {
        throw bad("The role must be \"view\" or \"edit\"", "INVALID_ROLE");
    }
};

const cardOf = (user) => ({
    id: String(user._id),
    fullname: user.fullname || user.username || "",
    username: user.username ?? "",
    image: user.image ?? "",
});

// Owner + members with their role. Anyone who may open the trip may read the list; no e-mail is exposed.
const list = async (trip, viewerRole, viewerId) => {
    const members = await tripMemberRepository.findByTrip(trip._id);
    const ids = [trip.userId, ...members.map((member) => member.userId)];
    const users = await userRepository.findCardsByIds(ids);
    const byId = new Map(users.map((user) => [String(user._id), cardOf(user)]));
    const unknown = { fullname: "", username: "", image: "" };
    return {
        message: "Get trip members successfully",
        role: viewerRole,
        // the caller's own id: lets a client find its own row (to leave the trip)
        me: viewerId ? String(viewerId) : null,
        owner: { ...(byId.get(String(trip.userId)) ?? { id: String(trip.userId), ...unknown }), role: "owner" },
        members: members.map((member) => ({
            ...(byId.get(String(member.userId)) ?? { id: String(member.userId), ...unknown }),
            role: member.role,
            addedAt: member.createdAt,
        })),
        maxMembers: MAX_MEMBERS,
    };
};

const checkTarget = (trip, userId) => {
    if (!mongoose.isValidObjectId(userId)) {
        throw new HttpError(404, "Member not found", { code: "MEMBER_NOT_FOUND" });
    }
    if (sameId(userId, trip.userId)) {
        throw new HttpError(403, "The role of the trip owner cannot be changed", { code: "OWNER_PROTECTED" });
    }
};

const changeRole = async (trip, actor, userId, role) => {
    checkTarget(trip, userId);
    checkRole(role);
    const current = await tripMemberRepository.findOne(trip._id, userId);
    if (!current) {
        throw new HttpError(404, "Member not found", { code: "MEMBER_NOT_FOUND" });
    }
    if (current.role !== role) {
        await tripMemberRepository.setRole(trip._id, userId, role);
        const [user] = await userRepository.findCardsByIds([userId]);
        await tripChangeService.record({ tripId: trip._id, actor, action: "changeMemberRole", summary: `${user?.username ?? userId}: ${current.role} → ${role}` });
    }
    return { message: "Role updated", userId: String(userId), role };
};

// The owner removes anybody; a member may only remove themself (leave the trip).
const remove = async (trip, actor, actorRole, userId) => {
    checkTarget(trip, userId);
    const leaving = sameId(actor._id, userId);
    if (actorRole !== "owner" && !leaving) {
        throw new HttpError(403, "Only the owner can remove other members", { code: "OWNER_ONLY" });
    }
    const removed = await tripMemberRepository.remove(trip._id, userId);
    if (!removed) {
        throw new HttpError(404, "Member not found", { code: "MEMBER_NOT_FOUND" });
    }
    if (leaving) {
        await tripChangeService.record({ tripId: trip._id, actor, actorRole, action: "leaveTrip", summary: actor.username ?? "" });
    } else {
        const [user] = await userRepository.findCardsByIds([userId]);
        await tripChangeService.record({ tripId: trip._id, actor, action: "removeMember", summary: user?.username ?? String(userId) });
    }
    return { message: leaving ? "You left the trip" : "Member removed", userId: String(userId) };
};

// Trips shared with the user (the trip must still exist), newest invitation first.
const listSharedWithMe = async (userId) => {
    const memberships = await tripMemberRepository.findByUser(userId);
    if (!memberships.length) {
        return { message: "Get shared trips successfully", items: [] };
    }
    const trips = await tripPlanRepository.findActiveByIds(memberships.map((m) => m.tripId));
    const byId = new Map(trips.map((trip) => [String(trip._id), trip]));
    const owners = await userRepository.findCardsByIds([...new Set(trips.map((trip) => String(trip.userId)))]);
    const ownerById = new Map(owners.map((owner) => [String(owner._id), cardOf(owner)]));
    const items = memberships
        .filter((m) => byId.has(String(m.tripId)))
        .map((m) => {
            const trip = byId.get(String(m.tripId));
            return {
                id: String(trip._id),
                nameTrip: trip.nameTrip,
                location: trip.location,
                startDate: trip.startDate,
                endDate: trip.endDate,
                imageUrl: trip.imageUrl ?? "",
                role: m.role,
                owner: ownerById.get(String(trip.userId)) ?? null,
                sharedAt: m.createdAt,
            };
        });
    return { message: "Get shared trips successfully", items };
};

// Admin: every member of a trip, and removing one (no ownership needed)
const adminRemove = async (trip, userId) => {
    if (!mongoose.isValidObjectId(userId)) {
        throw new HttpError(404, "Member not found", { code: "MEMBER_NOT_FOUND" });
    }
    return tripMemberRepository.remove(trip._id, userId);
};

export default { list, changeRole, remove, listSharedWithMe, adminRemove };
