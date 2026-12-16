import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import PackingList, { PACKING_CATEGORIES } from "../../../src/models/PackingList.js";
import PackingItem, { PACKING_SOURCES } from "../../../src/models/PackingItem.js";

const id = () => new mongoose.Types.ObjectId();
const item = (extra = {}) => ({ listId: id(), tripId: id(), userId: id(), name: "Jacket", category: "clothing", ...extra });

describe("PackingList", () => {
    it("has the seven standard categories", () => {
        expect(PACKING_CATEGORIES).toEqual(["clothing", "toiletries", "medical", "documents", "electronics", "accessories", "other"]);
    });

    it("needs a trip and a person, starts empty and gets its dates", () => {
        const { errors } = new PackingList({}).validateSync();
        expect(errors.tripId).toBeDefined();
        expect(errors.userId).toBeDefined();

        const list = new PackingList({ tripId: id(), userId: id() });
        expect(list.validateSync()).toBeUndefined();
        expect(list.customCategories).toHaveLength(0);
        expect(list.aiNotes).toHaveLength(0);
        expect(list.aiGeneratedAt).toBeUndefined();
        expect(list.createdAt).toBeInstanceOf(Date);
    });

    it("trims a custom category and limits its name to 40 characters", () => {
        const list = new PackingList({ tripId: id(), userId: id(), customCategories: [{ name: "  Beach " }] });
        expect(list.customCategories[0].name).toBe("Beach");
        expect(list.customCategories[0]._id).toBeDefined();
        expect(new PackingList({ tripId: id(), userId: id(), customCategories: [{ name: "n".repeat(41) }] }).validateSync()).toBeDefined();
        expect(new PackingList({ tripId: id(), userId: id(), customCategories: [{}] }).validateSync()).toBeDefined();
    });

    it("allows one list per person and trip", () => {
        const unique = PackingList.schema.indexes().find(([fields]) => fields.tripId === 1 && fields.userId === 1);
        expect(unique[1]).toMatchObject({ unique: true });
    });
});

describe("PackingItem", () => {
    it("needs a list, a trip, a person, a name and a category", () => {
        const { errors } = new PackingItem({}).validateSync();
        for (const field of ["listId", "tripId", "userId", "name", "category"]) {
            expect(errors[field]).toBeDefined();
        }
    });

    it("is valid with the basics: one piece, not packed, added by hand", () => {
        const doc = new PackingItem(item({ name: "  Jacket " }));
        expect(doc.validateSync()).toBeUndefined();
        expect(doc).toMatchObject({ name: "Jacket", quantity: 1, packed: false, note: "", source: "manual" });
        expect(doc.packedAt).toBeUndefined();
    });

    it("limits the name, the note and the quantity, and knows two sources", () => {
        expect(PACKING_SOURCES).toEqual(["ai", "manual"]);
        expect(new PackingItem(item({ name: "n".repeat(81) })).validateSync().errors.name).toBeDefined();
        expect(new PackingItem(item({ note: "n".repeat(201) })).validateSync().errors.note).toBeDefined();
        expect(new PackingItem(item({ quantity: 0 })).validateSync().errors.quantity).toBeDefined();
        expect(new PackingItem(item({ quantity: 100 })).validateSync().errors.quantity).toBeDefined();
        expect(new PackingItem(item({ source: "robot" })).validateSync().errors.source).toBeDefined();
    });

    it("indexes the items of a list", () => {
        expect(PackingItem.schema.indexes().find(([fields]) => fields.listId === 1)).toBeDefined();
    });
});
