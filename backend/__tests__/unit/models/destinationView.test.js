import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import DestinationView, { MAX_RECENT_DESTINATIONS } from "../../../src/models/DestinationView.js";

const id = () => new mongoose.Types.ObjectId();

describe("DestinationView", () => {
    it("requires a user and a destination", () => {
        const { errors } = new DestinationView({}).validateSync();

        expect(errors.userId).toBeDefined();
        expect(errors.destination).toBeDefined();
    });

    it("is valid with both and gets a visit date", () => {
        const view = new DestinationView({ userId: id(), destination: "Đà Nẵng" });

        expect(view.validateSync()).toBeUndefined();
        expect(view.viewedAt).toBeInstanceOf(Date);
    });

    it("has a unique (user, destination) index so a place is never stored twice", () => {
        const unique = DestinationView.schema.indexes().find(([fields]) => fields.userId && fields.destination);

        expect(unique[1].unique).toBe(true);
    });

    it("indexes (user, newest visit first) and caps the history", () => {
        expect(DestinationView.schema.indexes().some(([fields]) => fields.userId === 1 && fields.viewedAt === -1)).toBe(true);
        expect(MAX_RECENT_DESTINATIONS).toBe(20);
    });
});
