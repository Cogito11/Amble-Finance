import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { describe, expect, it } from "vitest";
import { StatusView } from "../Amble/components/views/StatusView";
import { defaultState } from "../Amble/state/budgets";
import { budgetProgress, budgetTotalSpent, rolling30Expenses } from "../Amble/state/categories";
import { incomeExpenseByMonth } from "../Amble/state/totals";
import { setActiveCurrency, currencySymbol, fmt, fmtCompactMoney, fmtDate } from "../Amble/utils/format";
import { toLocalDateStr } from "../Amble/utils/dates";
import { moveId, newestTransactions, sortTransactionsNewestFirst } from "../Amble/utils/misc";
import { seededRandom } from "./helpers";

const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return toLocalDateStr(d); };

describe("StatusView keeps its state when every section is hidden and shown again", () => {
  it("the spending-breakdown period tab is not reset", () => {
    const s = defaultState();
    const ids = ["activeBudget", "categoryGauges", "spendingBreakdown", "allocatedVsSpent", "budgetCategories", "generalCategories"];
    const hidden = Object.fromEntries(ids.map((i) => [i, false]));
    const shown = { ...hidden, spendingBreakdown: true };
    const noop = () => {};
    const props = { categories: s.categories, transactions: [], onAdd: noop, onEdit: noop, onDelete: noop, budgets: s.plans, onEditBudget: noop, onGoBudgets: noop, sectionOrder: ids, onCustomize: noop };
    let r;
    act(() => { r = TestRenderer.create(<StatusView {...props} sectionVisible={shown} />); });
    const has30 = () => JSON.stringify(r.toJSON()).includes("No expenses logged in the last 30 days");
    expect(has30()).toBe(false);
    act(() => { r.root.findAll((n) => n.type === "button" && n.props.children === "Last 30 days")[0].props.onClick(); });
    expect(has30()).toBe(true);
    act(() => { r.update(<StatusView {...props} sectionVisible={hidden} />); });
    act(() => { r.update(<StatusView {...props} sectionVisible={shown} />); });
    expect(has30()).toBe(true);
  });
});

describe("number and date formatting (cached formatters)", () => {
  it("gives the same text as before, for several currencies", () => {
    setActiveCurrency("USD");
    expect(fmt(1234.5)).toBe("$1,234.50");
    expect(fmt(-0.5)).toBe("-$0.50");
    expect(fmt("nope")).toBe("$0.00");
    setActiveCurrency("EUR");
    expect(fmt(1234.5)).toBe("€1,234.50");
    setActiveCurrency("JPY");
    expect(fmt(1234.5)).toBe("¥1,235");
    setActiveCurrency("USD");
  });
  it("dates, including a damaged one", () => {
    expect(fmtDate("2026-03-09")).toBe("Mar 9, 2026");
    expect(fmtDate("")).toBe("No date");
    expect(fmtDate("garbage")).toBe("No date");
  });
  it("chart-axis labels use the active currency's symbol, not a hardcoded $", () => {
    setActiveCurrency("USD");
    expect(fmtCompactMoney(1500)).toBe("$1.5k");
    expect(fmtCompactMoney(2000)).toBe("$2k");
    expect(fmtCompactMoney(-250)).toBe("-$250");
    setActiveCurrency("EUR");
    expect(currencySymbol()).toBe("€");
    expect(fmtCompactMoney(1500)).toBe("€1.5k");
    setActiveCurrency("USD");
  });
});

describe("small shared helpers", () => {
  it("newestTransactions matches sorting everything and taking the first N", () => {
    const rnd = seededRandom(7);
    for (let run = 0; run < 50; run++) {
      const list = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, date: daysAgo(Math.floor(rnd() * 6)) }));
      for (const n of [0, 1, 6, 40, 100]) {
        expect(newestTransactions(list, n).map((t) => t.id)).toEqual(sortTransactionsNewestFirst(list).slice(0, n).map((t) => t.id));
      }
    }
  });
  it("moveId moves an id to where another sits, and ignores unknown ids", () => {
    expect(moveId(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(moveId(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    const same = ["a", "b"];
    expect(moveId(same, "a", "zzz")).toBe(same);
  });
  it("incomeExpenseByMonth totals each month in one pass and ignores transfers and other months", () => {
    const rows = incomeExpenseByMonth([
      { type: "income", amount: 10.1, date: "2026-05-02" }, { type: "income", amount: 0.2, date: "2026-05-03" },
      { type: "expense", amount: 4, date: "2026-05-04" }, { type: "transfer", amount: 99, date: "2026-05-05" },
      { type: "expense", amount: 1, date: "2026-06-01" }, { type: "expense", amount: 500, date: "2025-01-01" },
    ], ["2026-05", "2026-06"]);
    expect(rows.get("2026-05")).toEqual({ income: 10.3, expense: 4 });
    expect(rows.get("2026-06")).toEqual({ income: 0, expense: 1 });
  });
  it("rolling30Expenses groups the last 30 days by top-level category and counts uncategorized", () => {
    const categories = [
      { id: "food", name: "Food", color: "#111", type: "expense" },
      { id: "pizza", name: "Pizza", color: "#222", type: "expense", parentCategoryId: "food" },
      { id: "fun", name: "Fun", color: "#333", type: "expense" },
    ];
    const tx = [
      { id: "1", type: "expense", amount: 10, date: daysAgo(1), categoryId: "food" },
      { id: "2", type: "expense", amount: 5.5, date: daysAgo(2), categoryId: "pizza" },
      { id: "3", type: "expense", amount: 3, date: daysAgo(3), categoryId: "fun" },
      { id: "4", type: "expense", amount: 7, date: daysAgo(4), categoryId: null },
      { id: "5", type: "expense", amount: 100, date: daysAgo(90), categoryId: "fun" }, // too old
      { id: "6", type: "income", amount: 100, date: daysAgo(1), categoryId: "fun" },   // not an expense
    ];
    const r = rolling30Expenses(categories, tx);
    expect(r.byCategory.map((x) => [x.id, x.spent])).toEqual([["food", 15.5], ["fun", 3]]);
    expect(r.uncategorized).toBe(7);
    expect(r.total).toBe(25.5);
    expect(r.transactions.map((t) => t.id)).toEqual(["1", "2", "3", "4"]);
  });
  it("budgetProgress picks the same colour thresholds the Dashboard and Status page always used", () => {
    const cats = [{ id: "c", name: "C", type: "expense", planId: "b" }];
    const budget = { id: "b", startDate: "2020-01-01", categories: [{ id: "x", categoryId: "c", mode: "bulk", bulkAmount: 100, items: [] }] };
    const withSpend = (amount) => budgetProgress(budget, [{ id: "t", type: "expense", amount, date: "2026-01-01", categoryId: "c" }], [budget], cats);
    expect(withSpend(50)).toMatchObject({ budgeted: 100, spent: 50, remaining: 50, pct: 0.5, tone: "teal" });
    expect(withSpend(90).tone).toBe("amber");
    expect(withSpend(120)).toMatchObject({ remaining: -20, tone: "rust" });
    expect(budgetTotalSpent(budget, [], [budget], cats)).toBe(0);
  });
});

import { computeBalance, computeBalances } from "../Amble/state/accounts";

describe("computeBalances (all accounts in one pass)", () => {
  it("matches computeBalance for each account on random data, including transfers, unknown ids and repeated ids", () => {
    const rnd = seededRandom(11);
    for (let run = 0; run < 30; run++) {
      const accounts = Array.from({ length: 6 }, (_, i) => ({ id: i === 5 ? "a0" : `a${i}`, startingBalance: Math.floor(rnd() * 100000) / 100 })); // a5 repeats a0's id
      const types = ["income", "expense", "transfer"];
      const transactions = Array.from({ length: 200 }, () => ({
        type: types[Math.floor(rnd() * 3)], amount: Math.floor(rnd() * 50000) / 100,
        accountId: `a${Math.floor(rnd() * 7)}`, toAccountId: `a${Math.floor(rnd() * 7)}`,
      }));
      const all = computeBalances(accounts, transactions);
      // The result is keyed by id, so (as in the app before) the last account with a repeated id wins.
      const expected = {};
      for (const a of accounts) expected[a.id] = computeBalance(a, transactions);
      expect(all).toEqual(expected);
    }
  });
});
