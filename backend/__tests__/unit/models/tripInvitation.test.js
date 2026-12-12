import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import TripInvitation, { INVITATION_STATUSES, INVITATION_TTL_DAYS } from "../../../src/models/TripInvitation.js";
import { NOTIFICATION_TYPES } from "../../../src/models/Notification.js";
import { CHANGE_ACTIONS } from "../../../src/models/TripChange.js";
import { LOG_ACTIONS } from "../../../src/models/ActivityLog.js";

const id = () => new mongoose.Types.ObjectId();
const valid = () => ({ tripId: id(), inviteeId: id(), inviterId: id(), expiresAt: new Date() });

describe("TripInvitation", () => {
    it("has the five statuses and a 7 day lifetime", () => {
        expect(INVITATION_STATUSES).toEqual(["pending", "accepted", "declined", "revoked", "expired"]);
        expect(INVITATION_TTL_DAYS).toBe(7);
    });

    it("requires trip, invitee, inviter and an expiry; defaults to a pending view invitation", () => {
        const { errors } = new TripInvitation({}).validateSync();
        for (const field of ["tripId", "inviteeId", "inviterId", "expiresAt"]) {
            expect(errors[field]).toBeDefined();
        }
        const invitation = new TripInvitation(valid());
        expect(invitation.status).toBe("pending");
        expect(invitation.role).toBe("view");
        expect(invitation.validateSync()).toBeUndefined();
    });

    it("rejects an unknown status or a role that is not view / edit", () => {
        expect(new TripInvitation({ ...valid(), status: "maybe" }).validateSync().errors.status).toBeDefined();
        expect(new TripInvitation({ ...valid(), role: "owner" }).validateSync().errors.role).toBeDefined();
    });

    it("allows only one PENDING invitation per person per trip", () => {
        const unique = TripInvitation.schema.indexes().find(([fields]) => fields.tripId === 1 && fields.inviteeId === 1);
        expect(unique[1]).toMatchObject({ unique: true, partialFilterExpression: { status: "pending" } });
    });

    it("adds the notification types, history actions and log action", () => {
        expect(NOTIFICATION_TYPES).toEqual(expect.arrayContaining(["trip_invite", "trip_invite_accepted", "trip_invite_declined"]));
        expect(CHANGE_ACTIONS).toEqual(expect.arrayContaining(["revokeInvitation", "acceptInvitation", "declineInvitation"]));
        expect(LOG_ACTIONS).toContain("revokeInvitation");
    });
});
