import { describe, expect, it } from "vitest";
import {
  nextTopTempOrder, resolveOriginal, sortedTempAccounts, sortedUsage, tempDateStatus, tempDirection, tempProgress, tempProgressInfo, tempTotals, withAutoSettle,
} from "../Amble/state/tempAccounts";
import { checkTempAccountForm, checkUsageEntry } from "../Amble/state/inputs";
import { validateState, parseBackupText } from "../Amble/state/validate";
import { mergeStates } from "../Amble/state/merge";
import { defaultState } from "../Amble/state/budgets";
import { accountTotals } from "../Amble/state/totals";
import { computeBalances } from "../Amble/state/accounts";

const rec = (over = {}) => ({ id: "t1", name: "Card", type: "giftcard", who: "", amount: 50, originalAmount: 50, usage: [], dueDate: null, settled: false, order: 0, ...over });
const fmtDate = (d) => `on ${d}`;

describe("tempDirection", () => {
  it("gift cards are money you hold, and debts run the way they say", () => {
    expect(tempDirection(rec())).toBe("hold");
    expect(tempDirection(rec({ type: "owed" }))).toBe("owed");
    expect(tempDirection(rec({ type: "owe" }))).toBe("owe");
  });
});

describe("tempTotals", () => {
  it("adds up open records by direction in exact cents and skips settled ones", () => {
    const list = [
      rec({ id: "a", amount: 0.1 }), rec({ id: "b", amount: 0.2 }),
      rec({ id: "c", type: "owed", amount: 10.05 }), rec({ id: "d", type: "owe", amount: 3 }),
      rec({ id: "e", type: "owe", amount: 99, settled: true }),
      rec({ id: "f", type: "owed", amount: 1 }),
    ];
    const t = tempTotals(list);
    expect(t.hold).toBe(0.3); // not 0.30000000000000004
    expect(t.owed).toBe(11.05);
    expect(t.owe).toBe(3);
    expect(t.counts).toEqual({ hold: 2, owed: 2, owe: 1 });
  });
  it("copes with no list", () => {
    expect(tempTotals(undefined)).toMatchObject({ hold: 0, owed: 0, owe: 0 });
  });
});

describe("progress", () => {
  it("a gift card drains as it is spent", () => {
    expect(tempProgress(rec({ amount: 12.5, originalAmount: 50 }))).toBe(0.25);
    expect(tempProgressInfo(rec({ amount: 12.5, originalAmount: 50 }))).toMatchObject({ fraction: 0.25, amount: 12.5, of: 50, word: "left" });
  });
  it("money owed fills as it is paid back", () => {
    expect(tempProgressInfo(rec({ type: "owed", amount: 30, originalAmount: 120 }))).toMatchObject({ fraction: 0.75, amount: 90, of: 120, word: "paid back" });
    expect(tempProgressInfo(rec({ type: "owe", amount: 200, originalAmount: 300 }))).toMatchObject({ amount: 100, word: "paid off" });
  });
  it("has no bar without an original amount, and never leaves 0-1", () => {
    expect(tempProgress(rec({ originalAmount: 0 }))).toBeNull();
    expect(tempProgressInfo(rec({ originalAmount: undefined }))).toBeNull();
    expect(tempProgress(rec({ amount: 80, originalAmount: 50 }))).toBe(1);
  });
});

describe("tempDateStatus", () => {
  const today = "2026-12-15";
  it("returns null without a date", () => expect(tempDateStatus(rec(), today, fmtDate)).toBeNull());
  it("an expired gift card is red; late money says Late (owed to you) or Overdue (you owe)", () => {
    expect(tempDateStatus(rec({ dueDate: "2026-12-01" }), today, fmtDate)).toMatchObject({ tone: "rust", text: "Expired · on 2026-12-01" });
    expect(tempDateStatus(rec({ type: "owed", dueDate: "2026-12-01" }), today, fmtDate).text).toMatch(/^Late/);
    expect(tempDateStatus(rec({ type: "owe", dueDate: "2026-12-01" }), today, fmtDate).text).toMatch(/^Overdue/);
  });
  it("warns in amber within 30 days, and counts days correctly", () => {
    expect(tempDateStatus(rec({ dueDate: "2026-12-15" }), today, fmtDate)).toMatchObject({ tone: "amber", text: "Expires today" });
    expect(tempDateStatus(rec({ dueDate: "2026-12-16" }), today, fmtDate).text).toBe("Expires in 1 day");
    expect(tempDateStatus(rec({ type: "owed", dueDate: "2027-01-14" }), today, fmtDate)).toMatchObject({ tone: "amber", text: "Expected in 30 days" });
    expect(tempDateStatus(rec({ type: "owe", dueDate: "2027-01-01" }), today, fmtDate).text).toBe("Due in 17 days");
  });
  it("a far-off date is just shown quietly", () => {
    expect(tempDateStatus(rec({ dueDate: "2027-03-01" }), today, fmtDate)).toMatchObject({ tone: "muted", text: "Expires on 2027-03-01" });
  });
  it("a finished record never nags, even if its date has passed", () => {
    expect(tempDateStatus(rec({ dueDate: "2026-01-01", settled: true }), today, fmtDate).tone).toBe("muted");
    expect(tempDateStatus(rec({ dueDate: "2026-01-01", amount: 0 }), today, fmtDate).tone).toBe("muted");
  });
});

describe("withAutoSettle", () => {
  it("settles when the amount is brought down to 0", () => {
    expect(withAutoSettle(rec({ amount: 5 }), rec({ amount: 0 })).settled).toBe(true);
  });
  it("leaves a reopened $0 record open, and a new $0 record open", () => {
    expect(withAutoSettle(rec({ amount: 0, settled: true }), rec({ amount: 0, settled: false })).settled).toBe(false);
    expect(withAutoSettle(undefined, rec({ amount: 0 })).settled).toBe(false);
  });
  it("doesn't touch a record that still has something left", () => {
    const next = rec({ amount: 1 });
    expect(withAutoSettle(rec({ amount: 5 }), next)).toBe(next);
  });
});

describe("resolveOriginal", () => {
  it("defaults to the amount and never goes below it", () => {
    expect(resolveOriginal(40, null)).toBe(40);
    expect(resolveOriginal(40, 100)).toBe(100);
    expect(resolveOriginal(150, 100)).toBe(150); // borrowed more: the bar can't overflow
  });
});

describe("ordering", () => {
  it("new records go to the top and sorting follows order", () => {
    const list = [rec({ id: "a", order: 0 }), rec({ id: "b", order: 1 })];
    expect(nextTopTempOrder(list)).toBe(-1);
    expect(sortedTempAccounts([...list, rec({ id: "c", order: -1 })]).map((t) => t.id)).toEqual(["c", "a", "b"]);
  });
});

describe("checkTempAccountForm", () => {
  const ok = { name: "Card", amount: "25", originalInput: "", dueDate: "" };
  it("needs a name and an amount", () => {
    expect(checkTempAccountForm({ ...ok, name: "  " })).toMatchObject({ valid: false, kind: "empty" });
    expect(checkTempAccountForm({ ...ok, amount: "" })).toMatchObject({ valid: false, kind: "empty" });
  });
  it("accepts 0 (a used-up card) but not negatives or nonsense", () => {
    expect(checkTempAccountForm({ ...ok, amount: "0" })).toMatchObject({ valid: true, amount: 0 });
    expect(checkTempAccountForm({ ...ok, amount: "-5" })).toMatchObject({ valid: false, kind: "invalid" });
    expect(checkTempAccountForm({ ...ok, amount: "abc" })).toMatchObject({ valid: false, kind: "invalid" });
    expect(checkTempAccountForm({ ...ok, amount: "1e999" }).valid).toBe(false);
  });
  it("rounds to cents, and the original amount and date are optional but checked when given", () => {
    expect(checkTempAccountForm({ ...ok, amount: "10.456" })).toMatchObject({ valid: true, amount: 10.46, original: null });
    expect(checkTempAccountForm({ ...ok, originalInput: "50" })).toMatchObject({ valid: true, original: 50 });
    expect(checkTempAccountForm({ ...ok, originalInput: "x" }).valid).toBe(false);
    expect(checkTempAccountForm({ ...ok, dueDate: "2026-02-31" }).valid).toBe(false);
    expect(checkTempAccountForm({ ...ok, dueDate: "2026-12-31" }).valid).toBe(true);
  });
});

describe("checkUsageEntry", () => {
  const ok = { amount: "12.5", date: "2026-12-15", left: 50 };
  it("accepts a positive amount with a date, up to what is left", () => {
    expect(checkUsageEntry(ok)).toMatchObject({ valid: true, amount: 12.5 });
    expect(checkUsageEntry({ ...ok, amount: "50" }).valid).toBe(true); // spending it all is fine
  });
  it("isn't ready until there is an amount, and says nothing while it is blank", () => {
    expect(checkUsageEntry({ ...ok, amount: "" })).toMatchObject({ valid: false, hint: "" });
    expect(checkUsageEntry({ ...ok, amount: "0" }).valid).toBe(false);
    expect(checkUsageEntry({ ...ok, amount: "-1" }).valid).toBe(false);
    expect(checkUsageEntry({ ...ok, amount: "abc" }).valid).toBe(false);
  });
  it("needs a real date", () => {
    expect(checkUsageEntry({ ...ok, date: "" })).toMatchObject({ valid: false, hint: "Choose a date." });
    expect(checkUsageEntry({ ...ok, date: "2026-02-31" }).valid).toBe(false);
  });
  it("can't use more than what is left, down to the cent", () => {
    expect(checkUsageEntry({ ...ok, amount: "50.01" })).toMatchObject({ valid: false, hint: "That's more than what's left." });
    expect(checkUsageEntry({ ...ok, amount: "0.31", left: 0.3 }).valid).toBe(false);
    expect(checkUsageEntry({ ...ok, amount: "0.3", left: 0.1 + 0.2 }).valid).toBe(true);
  });
});

describe("sortedUsage", () => {
  it("lists the newest date first, and for the same day the one added last", () => {
    const u = [{ id: "a", amount: 1, date: "2026-12-01" }, { id: "b", amount: 1, date: "2026-12-10" }, { id: "c", amount: 1, date: "2026-12-10" }, { id: "d", amount: 1, date: "2026-11-30" }];
    expect(sortedUsage(u).map((e) => e.id)).toEqual(["c", "b", "a", "d"]);
    expect(u.map((e) => e.id)).toEqual(["a", "b", "c", "d"]); // the stored order is untouched
    expect(sortedUsage(undefined)).toEqual([]);
  });
});

describe("loading and importing temporary accounts", () => {
  const withTemps = (tempAccounts) => ({ ...defaultState(), tempAccounts });

  it("a fresh install and data from before this feature both load with an empty list", () => {
    expect(defaultState().tempAccounts).toEqual([]);
    const old = { ...defaultState() };
    delete old.tempAccounts;
    const r = validateState(old);
    expect(r.ok).toBe(true);
    expect(r.state.tempAccounts).toEqual([]);
    expect(r.report.repairedCount).toBe(0);
  });

  it("clean records pass through untouched", () => {
    const list = [rec({ who: "Target", notes: "PIN 1234", usage: [{ id: "u1", amount: 5, date: "2026-12-01" }] }), rec({ id: "t2", type: "owe", order: 1 })];
    const r = validateState(withTemps(list));
    expect(r.state.tempAccounts).toEqual(list);
    expect(r.report.repairedCount).toBe(0);
    expect(r.report.counts.tempAccounts).toBe(2);
  });

  it("repairs damaged records instead of losing them", () => {
    const r = validateState(withTemps([
      { id: "a", name: "Text amount", type: "owed", amount: "12.50", originalAmount: "20", order: 0 },
      { id: "b", name: 5, type: "mystery", amount: "nope" },
      { id: "c", name: "Negative", type: "giftcard", amount: -4, dueDate: "not a date", settled: "yes", who: { x: 1 } },
      { id: "a", name: "Duplicate id", type: "giftcard", amount: 1 },
    ]));
    const [a, b, c, d] = r.state.tempAccounts;
    expect(a).toMatchObject({ amount: 12.5, originalAmount: 20, type: "owed" });
    expect(b).toMatchObject({ name: "5", type: "giftcard", amount: 0, originalAmount: 0 });
    expect(c).toMatchObject({ amount: 0, dueDate: null, settled: true, who: "" });
    expect(d.id).not.toBe("a");
    expect(r.state.tempAccounts.every((t) => typeof t.order === "number")).toBe(true);
    expect(r.report.repairedCount).toBeGreaterThan(0);
    expect(r.report.quarantinedCount).toBe(0);
  });

  it("an original amount below what is left is raised to match", () => {
    const r = validateState(withTemps([rec({ amount: 80, originalAmount: 50 })]));
    expect(r.state.tempAccounts[0].originalAmount).toBe(80);
  });

  it("records saved with the short-lived Other type become the kind their direction said", () => {
    const r = validateState(withTemps([
      { ...rec({ id: "a" }), type: "other", direction: "owe" },
      { ...rec({ id: "b" }), type: "other", direction: "owed" },
      { ...rec({ id: "c" }), type: "other", direction: "hold" },
      { ...rec({ id: "d" }), type: "other" },
    ]));
    expect(r.state.tempAccounts.map((t) => t.type)).toEqual(["owe", "owed", "giftcard", "owed"]);
    expect(r.state.tempAccounts.every((t) => t.direction === undefined)).toBe(true);
    expect(r.report.quarantinedCount).toBe(0);
  });

  it("older records with no usage list get an empty one", () => {
    const old = rec();
    delete old.usage;
    expect(validateState(withTemps([old])).state.tempAccounts[0].usage).toEqual([]);
  });

  it("usage entries are kept, repaired where unambiguous, and set aside when unusable", () => {
    const r = validateState(withTemps([rec({ usage: [
      { id: "ok", amount: 5, date: "2026-12-01" },
      { id: "text", amount: "7.5", date: "2026-12-02" },
      { id: "nodate", amount: 1, date: "someday" },
      { id: "ok", amount: 2, date: "2026-12-03" },
      { id: "zero", amount: 0, date: "2026-12-04" },
      "junk",
      null,
    ] })]));
    const u = r.state.tempAccounts[0].usage;
    expect(u.map((e) => e.amount)).toEqual([5, 7.5, 1, 2]);
    expect(u[2].date).toBe("");
    expect(new Set(u.map((e) => e.id)).size).toBe(4); // the duplicate id was replaced
    expect(r.report.quarantinedCount).toBe(3);
  });

  it("a usage list that isn't a list is set aside whole", () => {
    const r = validateState(withTemps([rec({ usage: "lots" })]));
    expect(r.state.tempAccounts[0].usage).toEqual([]);
    expect(r.report.quarantinedCount).toBe(1);
  });

  it("non-record entries are set aside, never discarded", () => {
    const r = validateState(withTemps([null, 7, rec()]));
    expect(r.state.tempAccounts).toHaveLength(1);
    expect(r.report.quarantinedCount).toBe(2);
  });

  it("round-trips through a backup file", () => {
    const text = JSON.stringify({ app: "amble-finance", version: 1, data: withTemps([rec()]) });
    expect(parseBackupText(text).state.tempAccounts).toEqual([rec()]);
  });

  it("a backup made before temporary accounts existed still imports", () => {
    const data = defaultState();
    delete data.tempAccounts;
    const r = parseBackupText(JSON.stringify({ app: "amble-finance", version: 1, data }));
    expect(r.ok).toBe(true);
    expect(r.state.tempAccounts).toEqual([]);
  });
});

describe("merging two windows", () => {
  const base = { tempAccounts: [rec({ id: "a" }), rec({ id: "b", amount: 10, originalAmount: 10 })] };
  it("keeps an addition from each window and each window's edit to a different record", () => {
    const local = { tempAccounts: [rec({ id: "a", amount: 20 }), base.tempAccounts[1], rec({ id: "x" })] };
    const remote = { tempAccounts: [base.tempAccounts[0], rec({ id: "b", amount: 3, originalAmount: 10 }), rec({ id: "y" })] };
    const merged = mergeStates(base, local, remote).tempAccounts;
    expect(merged.map((t) => t.id).sort()).toEqual(["a", "b", "x", "y"]);
    expect(merged.find((t) => t.id === "a").amount).toBe(20);
    expect(merged.find((t) => t.id === "b").amount).toBe(3);
  });
  it("a deletion in one window sticks unless the other edited that record", () => {
    const deleted = { tempAccounts: [base.tempAccounts[1]] };
    expect(mergeStates(base, deleted, base).tempAccounts.map((t) => t.id)).toEqual(["b"]);
    const edited = { tempAccounts: [rec({ id: "a", amount: 1 }), base.tempAccounts[1]] };
    expect(mergeStates(base, deleted, edited).tempAccounts.map((t) => t.id).sort()).toEqual(["a", "b"]);
  });
});

describe("they are kept out of the real numbers", () => {
  it("never change an account balance or net worth", () => {
    const accounts = [{ id: "a", name: "Checking", type: "checking", startingBalance: 100, order: 0 }];
    const before = accountTotals(accounts, computeBalances(accounts, []));
    const state = { ...defaultState(), accounts, tempAccounts: [rec({ amount: 500 }), rec({ id: "o", type: "owed", amount: 900 })] };
    const after = accountTotals(state.accounts, computeBalances(state.accounts, state.transactions));
    expect(after).toEqual(before);
    expect(after.netWorth).toBe(100);
  });
});
