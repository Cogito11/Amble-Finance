import { describe, expect, it } from "vitest";
import { categorySpend, saveGeneralCategory } from "../Amble/state/categories";
import { checkCategoryForm, checkTransactionForm, lineItemsTotal } from "../Amble/state/inputs";
import { validateState } from "../Amble/state/validate";
import { todayStr } from "../Amble/utils/dates";

const parent = { id: "pet", name: "Pet Care", type: "expense", limit: 60, color: "#3E984A", planId: null };
const items = [{ id: "food", name: "Food", amount: 40, date: "" }, { id: "vet", name: "Vet", amount: 20, date: "2026-10-01" }];

describe("itemized general categories", () => {
  it("saves items as sub-categories right after their category, in order", () => {
    const before = [{ id: "a", name: "A" }, parent, { id: "z", name: "Z" }];
    const { categories, removedIds } = saveGeneralCategory(before, parent, items);
    expect(categories.map((c) => c.id)).toEqual(["a", "pet", "food", "vet", "z"]);
    expect(categories[2]).toMatchObject({ parentCategoryId: "pet", limit: 40, type: "expense", color: parent.color, planId: null, date: null });
    expect(removedIds).toEqual([]);
  });

  it("keeps item ids across edits and reports the ones removed", () => {
    const first = saveGeneralCategory([parent], parent, items).categories;
    const { categories, removedIds } = saveGeneralCategory(first, { ...parent, color: "#BE2D39" }, [{ ...items[1], name: "Vet visits" }]);
    expect(categories.map((c) => c.id)).toEqual(["pet", "vet"]);
    expect(categories[1]).toMatchObject({ name: "Vet visits", color: "#BE2D39" });
    expect(removedIds).toEqual(["food"]);
  });

  it("rolls item spending up into the category", () => {
    const { categories } = saveGeneralCategory([parent], parent, items);
    const tx = [{ id: "1", type: "expense", amount: 12.5, date: todayStr(), categoryId: "food" }, { id: "2", type: "expense", amount: 7, date: todayStr(), categoryId: "pet" }];
    expect(categorySpend(categories[0], tx, [], categories)).toBe(19.5);
  });

  it("the form's limit is the sum of the items", () => {
    const check = checkCategoryForm({ name: "Pet Care", type: "expense", limit: "999", mode: "items", items: [{ id: "1", name: "Food", amount: "40.10" }, { id: "2", name: "", amount: "0.20" }] });
    expect(check).toMatchObject({ valid: true, limit: 40.3 });
    expect(check.items[1].name).toBe("Untitled expense");
    expect(checkCategoryForm({ name: "x", type: "expense", mode: "items", items: [{ id: "1", name: "Food", amount: "-1" }] }).valid).toBe(false);
  });
});

describe("itemized transactions", () => {
  const form = { type: "expense", date: "2026-10-01", amount: "10.00", accountId: "a" };

  it("allows items up to the amount, compared in whole cents", () => {
    const exact = checkTransactionForm({ ...form, amount: "0.30", items: [{ id: "1", name: "a", amount: "0.10" }, { id: "2", name: "b", amount: "0.20" }] });
    expect(exact.valid).toBe(true);
    expect(checkTransactionForm({ ...form, items: [{ id: "1", name: "a", amount: "4" }] }).valid).toBe(true);
    expect(checkTransactionForm({ ...form, items: [{ id: "1", name: "a", amount: "10.01" }] }).hint).toContain("more than the transaction amount");
  });

  it("drops blank rows and names unnamed ones", () => {
    const check = checkTransactionForm({ ...form, items: [{ id: "1", name: " ", amount: "" }, { id: "2", name: "", amount: "3" }] });
    expect(check.items).toEqual([{ id: "2", name: "Untitled item", amount: 3 }]);
  });

  it("totals only the amounts that are valid so far", () => {
    expect(lineItemsTotal([{ amount: "1.25" }, { amount: "" }, { amount: "abc" }, { amount: 2 }])).toBe(3.25);
  });

  it("loading keeps good items untouched and repairs or sets aside bad ones", () => {
    const tx = { id: "t", type: "expense", amount: 10, date: "2026-10-01", description: "", accountId: "a", categoryId: null };
    const good = { ...tx, items: [{ id: "i", name: "Milk", amount: 4 }] };
    expect(validateState({ accounts: [], categories: [], transactions: [good] }).state.transactions[0]).toBe(good);

    const bad = validateState({ accounts: [], categories: [], transactions: [{ ...tx, items: [{ name: { x: 1 }, amount: "4.50" }, null] }] });
    expect(bad.state.transactions[0].items).toEqual([{ id: expect.any(String), name: "Untitled item", amount: 4.5 }]);
    expect(bad.report.quarantinedCount).toBe(1);

    const notAList = validateState({ accounts: [], categories: [], transactions: [{ ...tx, items: "milk" }] });
    expect(notAList.state.transactions[0].items).toBeUndefined();
    expect(notAList.report.quarantinedCount).toBe(1);
  });
});
