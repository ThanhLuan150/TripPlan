import { describe, expect, it } from "vitest";
import { checkCustom, computeBalances, simplifyDebts, splitEqual } from "../../../src/services/expenseSplit.js";

const total = (shares) => shares.reduce((sum, s) => sum + s.amount, 0);

describe("splitEqual", () => {
    it("divides exactly when the amount is a multiple of the people", () => {
        expect(splitEqual(90000, ["a", "b", "c"])).toEqual([
            { userId: "a", amount: 30000 }, { userId: "b", amount: 30000 }, { userId: "c", amount: 30000 },
        ]);
    });

    it("hands the remainder out one VND at a time to the first people", () => {
        expect(splitEqual(100, ["a", "b", "c"])).toEqual([
            { userId: "a", amount: 34 }, { userId: "b", amount: 33 }, { userId: "c", amount: 33 },
        ]);
        expect(splitEqual(101, ["a", "b", "c"]).map((s) => s.amount)).toEqual([34, 34, 33]);
    });

    it.each([[1, 3], [2, 3], [7, 4], [99999, 7], [100000, 3], [1_000_000_007, 13]])("the shares of %i among %i people always add up to the amount", (amount, people) => {
        const shares = splitEqual(amount, Array.from({ length: people }, (_, i) => `u${i}`));
        expect(total(shares)).toBe(amount);
        const amounts = shares.map((s) => s.amount);
        expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
    });

    it("a single person owes everything", () => {
        expect(splitEqual(500, ["a"])).toEqual([{ userId: "a", amount: 500 }]);
    });

    it("an amount smaller than the number of people leaves some people with 0", () => {
        expect(splitEqual(2, ["a", "b", "c"]).map((s) => s.amount)).toEqual([1, 1, 0]);
    });

    it("ignores a person listed twice and turns ids into strings", () => {
        expect(splitEqual(10, ["a", "a", 5])).toEqual([{ userId: "a", amount: 5 }, { userId: "5", amount: 5 }]);
    });

    it.each([[0, ["a"]], [-1, ["a"]], [10.5, ["a"]], [NaN, ["a"]], ["10", ["a"]], [10, []]])("rejects %j with %j", (amount, ids) => {
        expect(() => splitEqual(amount, ids)).toThrow(RangeError);
    });
});

describe("checkCustom", () => {
    it("accepts shares that add up to the amount", () => {
        expect(checkCustom(100, [{ userId: "a", amount: 70 }, { userId: "b", amount: 30 }])).toEqual([
            { userId: "a", amount: 70 }, { userId: "b", amount: 30 },
        ]);
    });

    it("rejects shares that do not add up", () => {
        expect(() => checkCustom(100, [{ userId: "a", amount: 70 }, { userId: "b", amount: 20 }])).toThrow(/add up to 90/);
        expect(() => checkCustom(100, [{ userId: "a", amount: 70 }, { userId: "b", amount: 40 }])).toThrow(/add up to 110/);
    });

    it.each([[[]], [null], [undefined], ["a"]])("rejects the list %j", (shares) => {
        expect(() => checkCustom(10, shares)).toThrow(RangeError);
    });

    it.each([[0], [-5], [1.5], ["5"], [null]])("rejects the share %j", (amount) => {
        expect(() => checkCustom(10, [{ userId: "a", amount }, { userId: "b", amount: 10 }])).toThrow(/whole number/);
    });

    it("rejects the same person twice", () => {
        expect(() => checkCustom(10, [{ userId: "a", amount: 5 }, { userId: "a", amount: 5 }])).toThrow(/only appear once/);
    });
});

describe("computeBalances", () => {
    const byId = (balances) => Object.fromEntries(balances.map((b) => [b.userId, b]));

    it("adds what each person paid and what they owe", () => {
        const expenses = [
            { amount: 300, paidBy: "a", shares: splitEqual(300, ["a", "b", "c"]) },
            { amount: 90, paidBy: "b", shares: splitEqual(90, ["b", "c"]) },
        ];
        const b = byId(computeBalances(expenses));
        expect(b.a).toMatchObject({ paid: 300, owed: 100, net: 200 });
        expect(b.b).toMatchObject({ paid: 90, owed: 145, net: -55 });
        expect(b.c).toMatchObject({ paid: 0, owed: 145, net: -145 });
    });

    it("the nets of everybody always add up to zero", () => {
        const expenses = [
            { amount: 1000, paidBy: "a", shares: splitEqual(1000, ["a", "b", "c"]) },
            { amount: 777, paidBy: "c", shares: [{ userId: "a", amount: 700 }, { userId: "b", amount: 77 }] },
        ];
        const balances = computeBalances(expenses, [{ fromUserId: "b", toUserId: "a", amount: 100 }]);
        expect(balances.reduce((sum, p) => sum + p.net, 0)).toBe(0);
    });

    it("a payment lowers the debtor's debt and the creditor's credit", () => {
        const expenses = [{ amount: 100, paidBy: "a", shares: [{ userId: "b", amount: 100 }] }];
        const b = byId(computeBalances(expenses, [{ fromUserId: "b", toUserId: "a", amount: 40 }]));
        expect(b.a.net).toBe(60);
        expect(b.b.net).toBe(-60);
    });

    it("a person who only appears in a payment is still listed; no expenses means no balances", () => {
        expect(byId(computeBalances([], [{ fromUserId: "x", toUserId: "y", amount: 5 }])).x.net).toBe(5);
        expect(computeBalances([])).toEqual([]);
    });
});

describe("simplifyDebts", () => {
    const apply = (balances, debts) => {
        const net = Object.fromEntries(balances.map((b) => [b.userId, b.net]));
        for (const d of debts) {
            net[d.from] += d.amount;
            net[d.to] -= d.amount;
        }
        return net;
    };

    it("one debtor pays one creditor", () => {
        const balances = computeBalances([{ amount: 100, paidBy: "a", shares: [{ userId: "a", amount: 50 }, { userId: "b", amount: 50 }] }]);
        expect(simplifyDebts(balances)).toEqual([{ from: "b", to: "a", amount: 50 }]);
    });

    it("uses fewer payments than the raw debts and clears everybody", () => {
        // a paid 300 for a, b, c and b paid 200 for b, c: raw debts are b->a 100, c->a 100, c->b 100, but b is square
        const expenses = [
            { amount: 300, paidBy: "a", shares: splitEqual(300, ["a", "b", "c"]) },
            { amount: 200, paidBy: "b", shares: splitEqual(200, ["b", "c"]) },
        ];
        const balances = computeBalances(expenses);
        const debts = simplifyDebts(balances);
        expect(debts).toEqual([{ from: "c", to: "a", amount: 200 }]);
        expect(Object.values(apply(balances, debts)).every((n) => n === 0)).toBe(true);
    });

    it("is deterministic and never produces a zero or negative payment", () => {
        const balances = [
            { userId: "d", net: -30 }, { userId: "c", net: -30 }, { userId: "b", net: 30 }, { userId: "a", net: 30 },
        ];
        const first = simplifyDebts(balances);
        expect(simplifyDebts([...balances].reverse())).toEqual(first);
        expect(first.every((d) => d.amount > 0)).toBe(true);
        expect(Object.values(apply(balances, first)).every((n) => n === 0)).toBe(true);
    });

    it("nobody owes anything when everything is settled", () => {
        expect(simplifyDebts([{ userId: "a", net: 0 }, { userId: "b", net: 0 }])).toEqual([]);
        expect(simplifyDebts([])).toEqual([]);
    });

    it("a payment of the whole debt settles it", () => {
        const expenses = [{ amount: 100, paidBy: "a", shares: [{ userId: "b", amount: 100 }] }];
        const balances = computeBalances(expenses, [{ fromUserId: "b", toUserId: "a", amount: 100 }]);
        expect(simplifyDebts(balances)).toEqual([]);
    });
});
