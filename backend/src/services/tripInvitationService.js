import mongoose from "mongoose";
import tripInvitationRepository from "../repositories/tripInvitationRepository.js";
import tripMemberRepository from "../repositories/tripMemberRepository.js";
import tripPlanRepository from "../repositories/tripPlanRepository.js";
import userRepository from "../repositories/userRepository.js";
import notificationRepository from "../repositories/notificationRepository.js";
import tripChangeService from "./tripChangeService.js";
import HttpError from "../utils/HttpError.js";
import { MEMBER_ROLES } from "../models/TripMember.js";
import { MAX_MEMBERS } from "./tripMemberService.js";
import { INVITATION_STATUSES, INVITATION_TTL_DAYS } from "../models/TripInvitation.js";

// Invitations to a trip (TRIP-002). The owner invites a person (VIEW / EDIT); the person becomes a member only by
// ACCEPTING. They may decline, the owner (or an admin) may revoke, and an unanswered invitation expires after
// INVITATION_TTL_DAYS. `expired` is also derived on read, so a stale "pending" is never shown or accepted.

const DAY_MS = 24 * 60 * 60 * 1000;
const sameId = (a, b) => String(a) === String(b);
const bad = (message, code) => new HttpError(400, message, { code });
const notFound = () => new HttpError(404, "Invitation not found", { code: "INVITATION_NOT_FOUND" });

const cardOf = (user) => ({
    id: String(user._id),
    fullname: user.fullname || user.username || "",
    username: user.username ?? "",
    image: user.image ?? "",
});
const cardsById = async (ids) => {
    const unique = [...new Set(ids.filter(Boolean).map(String))];
    const users = unique.length ? await userRepository.findCardsByIds(unique) : [];
    return new Map(users.map((user) => [String(user._id), cardOf(user)]));
};

const isExpired = (invitation, now = new Date()) => invitation.status === "pending" && new Date(invitation.expiresAt).getTime() <= now.getTime();
// the status a client sees: a pending invitation past its date is "expired" even before anything wrote it
const statusOf = (invitation, now) => (isExpired(invitation, now) ? "expired" : invitation.status);

const toDto = (invitation, people, now) => ({
    id: String(invitation._id),
    tripId: String(invitation.tripId),
    role: invitation.role,
    status: statusOf(invitation, now),
    invitee: people.get(String(invitation.inviteeId)) ?? { id: String(invitation.inviteeId), fullname: "", username: "", image: "" },
    inviter: people.get(String(invitation.inviterId)) ?? null,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
    respondedAt: invitation.respondedAt ?? null,
});

const notify = async (data) => {
    try {
        await notificationRepository.createOnce({ ...data, notificationDate: new Date() });
    } catch (err) {
        console.error(`[trip-invite] ${err?.message ?? err}`);
    }
};

const loadTarget = async (identifier) => {
    const target = await userRepository.findByUsernameOrEmail(identifier, identifier);
    // an unknown, suspended or deleted account looks the same: nothing to tell apart
    if (!target || target.isActive !== "active") {
        throw new HttpError(404, "No active account matches this username or e-mail", { code: "USER_NOT_FOUND" });
    }
    return target;
};

// identifier: the username or the e-mail of an active account
const invite = async (trip, actor, body = {}) => {
    const identifier = typeof body.identifier === "string" ? body.identifier.trim().toLowerCase() : "";
    if (!identifier || identifier.length > 120) {
        throw bad("Please enter the username or e-mail of the person to invite", "IDENTIFIER_REQUIRED");
    }
    const role = body.role === undefined ? "view" : body.role;
    if (!MEMBER_ROLES.includes(role)) {
        throw bad("The role must be \"view\" or \"edit\"", "INVALID_ROLE");
    }
    const target = await loadTarget(identifier);
    if (sameId(target._id, trip.userId)) {
        throw bad("You already own this trip", "CANNOT_INVITE_OWNER");
    }
    if (await tripMemberRepository.findOne(trip._id, target._id)) {
        throw new HttpError(409, "This person is already a member of the trip", { code: "ALREADY_MEMBER" });
    }
    const now = new Date();
    const open = await tripInvitationRepository.findPending(trip._id, target._id);
    if (open) {
        if (!isExpired(open, now)) {
            throw new HttpError(409, "This person already has a pending invitation", { code: "ALREADY_INVITED" });
        }
        // the old one ran out: close it so a fresh invitation can be sent
        await tripInvitationRepository.transition(open._id, "expired");
    }
    const taken = (await tripMemberRepository.countByTrip(trip._id)) + (await tripInvitationRepository.countOpenByTrip(trip._id, now));
    if (taken >= MAX_MEMBERS) {
        throw new HttpError(409, `A trip can have at most ${MAX_MEMBERS} members`, { code: "MEMBER_LIMIT" });
    }

    let invitation;
    try {
        invitation = await tripInvitationRepository.create({
            tripId: trip._id,
            inviteeId: target._id,
            inviterId: actor._id,
            role,
            expiresAt: new Date(now.getTime() + INVITATION_TTL_DAYS * DAY_MS),
        });
    } catch (err) {
        if (err?.code === 11000) {
            throw new HttpError(409, "This person already has a pending invitation", { code: "ALREADY_INVITED" });
        }
        throw err;
    }

    // always delivered (it is not one of the optional notification types)
    await notify({
        userId: target._id,
        type: "trip_invite",
        actorId: actor._id,
        tripId: trip._id,
        dedupeKey: `trip_invite:${invitation._id}`,
        data: { tripName: trip.nameTrip ?? "", role, invitationId: String(invitation._id) },
    });
    await tripChangeService.record({ tripId: trip._id, actor, action: "inviteMember", summary: `${target.username}: ${role}` });
    return {
        message: "Invitation sent",
        invitation: toDto(invitation, new Map([[String(target._id), cardOf(target)]]), now),
    };
};

// every invitation of a trip, newest first (owner / admin); pending ones past their date show as expired
const listForTrip = async (trip) => {
    const now = new Date();
    const rows = await tripInvitationRepository.listByTrip(trip._id);
    const people = await cardsById(rows.flatMap((row) => [row.inviteeId, row.inviterId]));
    return { message: "Get trip invitations successfully", items: rows.map((row) => toDto(row, people, now)) };
};

// The owner (or an admin) takes a pending invitation back.
const revoke = async (trip, actor, invitationId, actorRole = "owner") => {
    const invitation = await tripInvitationRepository.findById(invitationId);
    // an invitation of another trip never matches: the trip in the URL is the one that counts
    if (!invitation || !sameId(invitation.tripId, trip._id)) {
        throw notFound();
    }
    if (invitation.status !== "pending" || isExpired(invitation)) {
        throw new HttpError(409, "Only a pending invitation can be revoked", { code: "INVITATION_NOT_PENDING" });
    }
    const updated = await tripInvitationRepository.transition(invitation._id, "revoked");
    if (!updated) {
        throw new HttpError(409, "Only a pending invitation can be revoked", { code: "INVITATION_NOT_PENDING" });
    }
    const [invitee] = await userRepository.findCardsByIds([invitation.inviteeId]);
    await tripChangeService.record({ tripId: trip._id, actor, actorRole, action: "revokeInvitation", summary: invitee?.username ?? String(invitation.inviteeId) });
    return { message: "Invitation revoked", id: String(invitation._id), status: "revoked" };
};

// ---- the invited person ----------------------------------------------------------

// Pending, still valid invitations of the caller whose trip still exists, newest first.
const listMine = async (userId) => {
    const now = new Date();
    const rows = (await tripInvitationRepository.listPendingByInvitee(userId)).filter((row) => !isExpired(row, now));
    if (!rows.length) {
        return { message: "Get invitations successfully", items: [] };
    }
    const trips = await tripPlanRepository.findActiveByIds(rows.map((row) => row.tripId));
    const tripById = new Map(trips.map((trip) => [String(trip._id), trip]));
    const people = await cardsById(rows.map((row) => row.inviterId));
    const items = rows
        .filter((row) => tripById.has(String(row.tripId)))
        .map((row) => {
            const trip = tripById.get(String(row.tripId));
            return {
                id: String(row._id),
                role: row.role,
                status: "pending",
                inviter: people.get(String(row.inviterId)) ?? null,
                expiresAt: row.expiresAt,
                createdAt: row.createdAt,
                trip: {
                    id: String(trip._id),
                    nameTrip: trip.nameTrip,
                    location: trip.location,
                    startDate: trip.startDate,
                    endDate: trip.endDate,
                    imageUrl: trip.imageUrl ?? "",
                },
            };
        });
    return { message: "Get invitations successfully", items };
};

const countMine = async (userId) => ({ count: await tripInvitationRepository.countPendingByInvitee(userId) });

// The invitation must be the caller's own: anybody else gets 404 (its existence is not revealed).
const loadOwn = async (user, invitationId) => {
    const invitation = await tripInvitationRepository.findById(invitationId);
    if (!invitation || !sameId(invitation.inviteeId, user._id)) {
        throw notFound();
    }
    if (invitation.status !== "pending") {
        throw new HttpError(409, `This invitation was already ${invitation.status}`, { code: "INVITATION_NOT_PENDING", invitationStatus: invitation.status });
    }
    if (isExpired(invitation)) {
        await tripInvitationRepository.transition(invitation._id, "expired");
        throw new HttpError(410, "This invitation has expired", { code: "INVITATION_EXPIRED" });
    }
    const trip = await tripPlanRepository.findById(invitation.tripId);
    if (!trip || trip.status === "delete") {
        throw new HttpError(404, "This trip no longer exists", { code: "TRIP_NOT_FOUND" });
    }
    return { invitation, trip };
};

const accept = async (user, invitationId) => {
    const { invitation, trip } = await loadOwn(user, invitationId);
    if (await tripMemberRepository.findOne(trip._id, user._id)) {
        // already a member (should not happen): just close the invitation
        await tripInvitationRepository.transition(invitation._id, "accepted");
        throw new HttpError(409, "You are already a member of this trip", { code: "ALREADY_MEMBER" });
    }
    if ((await tripMemberRepository.countByTrip(trip._id)) >= MAX_MEMBERS) {
        throw new HttpError(409, `A trip can have at most ${MAX_MEMBERS} members`, { code: "MEMBER_LIMIT" });
    }
    // the atomic switch decides a double click / two devices: only the winner creates the membership
    const won = await tripInvitationRepository.transition(invitation._id, "accepted");
    if (!won) {
        throw new HttpError(409, "This invitation was already answered", { code: "INVITATION_NOT_PENDING" });
    }
    try {
        await tripMemberRepository.create({ tripId: trip._id, userId: user._id, role: invitation.role, invitedBy: invitation.inviterId });
    } catch (err) {
        if (err?.code !== 11000) {
            throw err;
        }
    }
    await notify({
        userId: trip.userId,
        type: "trip_invite_accepted",
        actorId: user._id,
        tripId: trip._id,
        dedupeKey: `trip_invite_accepted:${invitation._id}`,
        data: { tripName: trip.nameTrip ?? "", role: invitation.role, invitationId: String(invitation._id) },
    });
    await tripChangeService.record({ tripId: trip._id, actor: user, actorRole: invitation.role, action: "acceptInvitation", summary: user.username ?? "" });
    return { message: "Invitation accepted", id: String(invitation._id), status: "accepted", tripId: String(trip._id), role: invitation.role };
};

const decline = async (user, invitationId) => {
    const { invitation, trip } = await loadOwn(user, invitationId);
    const won = await tripInvitationRepository.transition(invitation._id, "declined");
    if (!won) {
        throw new HttpError(409, "This invitation was already answered", { code: "INVITATION_NOT_PENDING" });
    }
    await notify({
        userId: trip.userId,
        type: "trip_invite_declined",
        actorId: user._id,
        tripId: trip._id,
        dedupeKey: `trip_invite_declined:${invitation._id}`,
        data: { tripName: trip.nameTrip ?? "", role: invitation.role, invitationId: String(invitation._id) },
    });
    await tripChangeService.record({ tripId: trip._id, actor: user, actorRole: "user", action: "declineInvitation", summary: user.username ?? "" });
    return { message: "Invitation declined", id: String(invitation._id), status: "declined" };
};

// Admin: revoke one pending invitation of any trip
const adminRevoke = async (trip, actor, invitationId) => {
    if (!mongoose.isValidObjectId(invitationId)) {
        throw notFound();
    }
    return revoke(trip, actor, invitationId, "admin");
};

// Admin: how many invitations there are per status, and the share that was answered with "accepted"
const stats = async () => {
    const counts = await tripInvitationRepository.countByStatus();
    const byStatus = Object.fromEntries(INVITATION_STATUSES.map((status) => [status, counts[status] ?? 0]));
    const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
    const answered = byStatus.accepted + byStatus.declined;
    return { message: "Get invitation statistics successfully", total, byStatus, acceptRate: answered ? Math.round((byStatus.accepted / answered) * 100) : null };
};

// Background cleanup (see invitationExpiryScheduler): marks the invitations past their date as expired
const expireDue = () => tripInvitationRepository.expireDue(new Date());

export default { stats, expireDue, invite, listForTrip, revoke, listMine, countMine, accept, decline, adminRevoke };
