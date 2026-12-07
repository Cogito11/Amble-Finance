import { describe, expect, it } from "vitest";
import { buildSpendIndex, categoryIncome, categorySpend, categorySpendTransactions, getSpendIndex } from "../Amble/state/categories";
import { toLocalDateStr } from "../Amble/utils/dates";
import { roundMoney } from "../Amble/utils/money";
import { seededRandom } from "./helpers";

// The straightforward "scan every transaction for every category" rules the index replaced. The index must
// give exactly the same answers; these are kept here as the reference.
const isSpend = (t) => t.type === "expense" || (t.type === "transfer" && !!t.categoryId);
const isIncome = (t) => t.type === "income" || (t.type === "transfer" && !!t.categoryId);
function inWindow(dateStr) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 29);
  return dateStr >= toLocalDateStr(cutoff) && dateStr <= toLocalDateStr(new Date());
}
function refSpendTx(category, transactions, budgets, categories) {
  const owner = category.planId ? budgets.find((b) => b.id === category.planId) : null;
  const ids = new Set([category.id, ...categories.filter((c) => c.parentCategoryId === category.id).map((c) => c.id)]);
  let txs = transactions.filter((t) => isSpend(t) && ids.has(t.categoryId));
  if (!(owner && (owner.startDate || owner.endDate))) txs = txs.filter((t) => inWindow(t.date));
  return txs;
}
function refIncome(category, transactions, budgets) {
  const owner = category.planId ? budgets.find((b) => b.id === category.planId) : null;
  let txs = transactions.filter((t) => isIncome(t) && t.categoryId === category.id);
  if (!(owner && (owner.startDate || owner.endDate))) txs = txs.filter((t) => inWindow(t.date));
  return roundMoney(txs.reduce((s, t) => s + t.amount, 0));
}

const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return toLocalDateStr(d); };

function dataset(seed) {
  const rnd = seededRandom(seed);
  const budgets = [
    { id: "dated", startDate: "2020-01-01", endDate: null },
    { id: "endOnly", startDate: null, endDate: "2099-01-01" },
    { id: "undated", startDate: null, endDate: null },
  ];
  const categories = [];
  for (let i = 0; i < 12; i++) {
    const parent = { id: `p${i}`, name: `P${i}`, type: i % 4 === 3 ? "income" : "expense", planId: i % 5 === 4 ? null : budgets[i % 3].id, parentCategoryId: null };
    categories.push(parent);
    if (i % 3 === 0) for (let k = 0; k < 2; k++) categories.push({ id: `c${i}_${k}`, name: "child", type: "expense", planId: parent.planId, parentCategoryId: parent.id });
  }
  const types = ["expense", "expense", "income", "transfer"];
  const transactions = Array.from({ length: 600 }, (_, i) => ({
    id: `t${i}`,
    type: types[Math.floor(rnd() * types.length)],
    amount: Math.floor(rnd() * 100000) / 100,
    date: daysAgo(Math.floor(rnd() * 120)),
    accountId: "a",
    categoryId: rnd() < 0.2 ? null : categories[Math.floor(rnd() * categories.length)].id,
  }));
  return { budgets, categories, transactions };
}

describe("SpendIndex gives the same answers as scanning every transaction", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`spend, income and the transactions behind them (seed ${seed})`, () => {
      const { budgets, categories, transactions } = dataset(seed);
      for (const c of categories) {
        expect(categorySpend(c, transactions, budgets, categories)).toBe(roundMoney(refSpendTx(c, transactions, budgets, categories).reduce((s, t) => s + t.amount, 0)));
        expect(categoryIncome(c, transactions, budgets, categories)).toBe(refIncome(c, transactions, budgets));
        expect(categorySpendTransactions(c, transactions, budgets, categories).map((t) => t.id)).toEqual(refSpendTx(c, transactions, budgets, categories).map((t) => t.id));
      }
    });
  }

  it("is built once per data set and rebuilt when the data changes", () => {
    const { budgets, categories, transactions } = dataset(9);
    expect(getSpendIndex(transactions, categories, budgets)).toBe(getSpendIndex(transactions, categories, budgets));
    const edited = transactions.map((t, i) => (i === 0 ? { ...t, amount: t.amount + 1 } : t));
    expect(getSpendIndex(edited, categories, budgets)).not.toBe(getSpendIndex(transactions, categories, budgets));
    expect(getSpendIndex(transactions, [...categories], budgets)).not.toBe(getSpendIndex(transactions, categories, budgets));
  });

  it("handles empty input", () => {
    const index = buildSpendIndex([], [], []);
    expect(index.spend({ id: "x" })).toBe(0);
    expect(index.income({ id: "x" })).toBe(0);
    expect(index.spendTransactions({ id: "x" })).toEqual([]);
  });
});
