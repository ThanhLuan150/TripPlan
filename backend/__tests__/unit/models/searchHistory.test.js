import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import SearchHistory, { MAX_SEARCH_HISTORY } from "../../../src/models/SearchHistory.js";

const id = () => new mongoose.Types.ObjectId();

describe("SearchHistory", () => {
    it("requires a user, a keyword and a key", () => {
        const { errors } = new SearchHistory({}).validateSync();

        expect(errors.userId).toBeDefined();
        expect(errors.keyword).toBeDefined();
        expect(errors.key).toBeDefined();
    });

    it("is valid with all three and gets a search date", () => {
        const row = new SearchHistory({ userId: id(), keyword: "Đà Lạt", key: "da lat" });

        expect(row.validateSync()).toBeUndefined();
        expect(row.searchedAt).toBeInstanceOf(Date);
    });

    it("refuses a keyword longer than 100 characters", () => {
        const row = new SearchHistory({ userId: id(), keyword: "a".repeat(101), key: "a" });

        expect(row.validateSync().errors.keyword).toBeDefined();
    });

    it("has a unique (user, key) index so a keyword is never stored twice", () => {
        const unique = SearchHistory.schema.indexes().find(([fields]) => fields.userId && fields.key);

        expect(unique[1].unique).toBe(true);
    });

    it("indexes (user, newest first) and caps the history", () => {
        expect(SearchHistory.schema.indexes().some(([fields]) => fields.userId === 1 && fields.searchedAt === -1)).toBe(true);
        expect(MAX_SEARCH_HISTORY).toBe(20);
    });
});
