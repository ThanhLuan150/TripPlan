// TRIP-003: the arithmetic of group expense splitting. Pure functions, no database: money is always a
// whole number of VND, so every division is exact and the parts ALWAYS add up to the whole.

const idOf = (value) => String(value);

// The amount divided equally among `userIds`. The remainder (amount % n) is handed out one VND at a
// time to the first participants, so the shares differ by 1 VND at most and add up to `amount`.
//   splitEqual(100, ["a", "b", "c"]) -> a: 34, b: 33, c: 33
export const splitEqual = (amount, userIds) => {
    const ids = [...new Set(userIds.map(idOf))];
    if (!Number.isInteger(amount) || amount < 1 || ids.length === 0) {
        throw new RangeError("amount must be a whole number >= 1 and at least one participant is needed");
    }
    const base = Math.floor(amount / ids.length);
    const extra = amount - base * ids.length;
    return ids.map((userId, index) => ({ userId, amount: base + (index < extra ? 1 : 0) }));
};

// Checks custom shares: [{ userId, amount }], every amount a whole number >= 1, nobody twice, and the sum
// equal to the amount. Returns the shares normalized (ids as strings) or throws a RangeError.
export const checkCustom = (amount, shares) => {
    if (!Array.isArray(shares) || shares.length === 0) {
        throw new RangeError("at least one participant is needed");
    }
    const seen = new Set();
    let sum = 0;
    const result = shares.map((share) => {
        const userId = idOf(share?.userId);
        if (seen.has(userId)) {
            throw new RangeError("a participant can only appear once");
        }
        seen.add(userId);
        if (!Number.isInteger(share?.amount) || share.amount < 1) {
            throw new RangeError("every share must be a whole number >= 1");
        }
        sum += share.amount;
        return { userId, amount: share.amount };
    });
    if (sum !== amount) {
        throw new RangeError(`the shares add up to ${sum} but the expense is ${amount}`);
    }
    return result;
};

// What every person paid, owes and has already settled.
//   expenses:    [{ amount, paidBy, shares: [{ userId, amount }] }]
//   settlements: [{ fromUserId, toUserId, amount }]  (only the "paid" ones)
// net > 0: the group owes this person; net < 0: this person owes the group.
// A settlement is money that moved from `from` to `to`: it raises the debtor's net and lowers the creditor's.
export const computeBalances = (expenses, settlements = []) => {
    const people = new Map();
    const of = (id) => {
        const key = idOf(id);
        if (!people.has(key)) {
            people.set(key, { userId: key, paid: 0, owed: 0, sent: 0, received: 0 });
        }
        return people.get(key);
    };
    for (const expense of expenses) {
        of(expense.paidBy).paid += expense.amount;
        for (const share of expense.shares ?? []) {
            of(share.userId).owed += share.amount;
        }
    }
    for (const settlement of settlements) {
        of(settlement.fromUserId).sent += settlement.amount;
        of(settlement.toUserId).received += settlement.amount;
    }
    return [...people.values()].map((p) => ({ ...p, net: p.paid - p.owed + p.sent - p.received }));
};

// The fewest payments that clear every balance: the biggest debtor pays the biggest creditor, and so on.
// Deterministic (ties are broken by id). The payments add up to what is owed and nobody is left with a debt.
export const simplifyDebts = (balances) => {
    const creditors = balances.filter((b) => b.net > 0).map((b) => ({ userId: b.userId, left: b.net })).sort((a, b) => b.left - a.left || a.userId.localeCompare(b.userId));
    const debtors = balances.filter((b) => b.net < 0).map((b) => ({ userId: b.userId, left: -b.net })).sort((a, b) => b.left - a.left || a.userId.localeCompare(b.userId));
    const debts = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
        const amount = Math.min(debtors[i].left, creditors[j].left);
        debts.push({ from: debtors[i].userId, to: creditors[j].userId, amount });
        debtors[i].left -= amount;
        creditors[j].left -= amount;
        if (debtors[i].left === 0) {
            i += 1;
        }
        if (creditors[j].left === 0) {
            j += 1;
        }
    }
    return debts;
};
