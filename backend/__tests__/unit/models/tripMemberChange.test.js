import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import TripMember, { MEMBER_ROLES } from "../../../src/models/TripMember.js";
import TripChange, { CHANGE_ACTIONS } from "../../../src/models/TripChange.js";
import { NOTIFICATION_TYPES } from "../../../src/models/Notification.js";
import { LOG_ACTIONS } from "../../../src/models/ActivityLog.js";

const id = () => new mongoose.Types.ObjectId();

describe("TripMember", () => {
    it("has exactly the VIEW and EDIT roles", () => {
        expect(MEMBER_ROLES).toEqual(["view", "edit"]);
    });

    it("requires a trip and a user, and defaults to view", () => {
        const { errors } = new TripMember({}).validateSync();
        expect(errors.tripId).toBeDefined();
        expect(errors.userId).toBeDefined();
        expect(new TripMember({ tripId: id(), userId: id() }).role).toBe("view");
    });

    it("rejects a role that is not view / edit (an owner role cannot be stored)", () => {
        expect(new TripMember({ tripId: id(), userId: id(), role: "owner" }).validateSync().errors.role).toBeDefined();
        expect(new TripMember({ tripId: id(), userId: id(), role: "edit" }).validateSync()).toBeUndefined();
    });

    it("is unique per trip and person", () => {
        const unique = TripMember.schema.indexes().find(([fields]) => fields.tripId === 1 && fields.userId === 1);
        expect(unique[1].unique).toBe(true);
    });
});

describe("TripChange", () => {
    it("requires a trip and a known action", () => {
        const { errors } = new TripChange({ action: "hack" }).validateSync();
        expect(errors.tripId).toBeDefined();
        expect(errors.action).toBeDefined();
        expect(new TripChange({ tripId: id(), actorId: id(), action: CHANGE_ACTIONS[0] }).validateSync()).toBeUndefined();
    });
});

describe("shared enums", () => {
    it("know the invitation notification and the admin member removal log", () => {
        expect(NOTIFICATION_TYPES).toContain("trip_invite");
        expect(LOG_ACTIONS).toContain("removeMember");
    });
});
