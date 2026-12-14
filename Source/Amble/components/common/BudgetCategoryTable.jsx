import { useState } from "react";
import { ExpandSlot } from "./ExpandSlot";
import { budgetCategoryTotal, getSpendIndex } from "../../state/categories";
import { fmt, fmtDate } from "../../utils/format";

// Renders a budget's categories as a table with Name / Date / Spent / Budgeted /
// Remaining columns. Bulk categories are a single row; itemized categories get a
// summary row (click to expand) plus one row per sub-expense, each with its own
// optional renewal date, spent, budgeted amount, and remaining balance.
// `categories` here is the budget's own category descriptors (bulkAmount/items/date),
// not the app-wide category list - `allCategories` and `budgets` are the app-wide
// lists, needed so each row can resolve real spend, which is what applies the
// all-time-vs-rolling-30-days rule based on whether the budget this category belongs
// to has a time frame set.
//
// Lives here (rather than in a view file) because both the Budgets page and the Status page use it.
export function BudgetCategoryTable({ categories: budgetCategories, transactions, budgets, allCategories }) {
  return (
    <table className="table budget-cat-table">
      <thead>
        <tr>
          <th><span className="name-cell"><ExpandSlot />Name</span></th>
          <th>Date</th>
          <th className="col-center">Spent</th>
          <th className="col-center">Budgeted</th>
          <th className="col-center">Remaining</th>
        </tr>
      </thead>
      <tbody>
        {budgetCategories.map((c) => (
          <BudgetCategoryRows key={c.id} category={c} transactions={transactions} budgets={budgets} allCategories={allCategories} />
        ))}
      </tbody>
    </table>
  );
}

function BudgetCategoryRows({ category, transactions, budgets, allCategories }) {
  const [expanded, setExpanded] = useState(false);
  const index = getSpendIndex(transactions, allCategories, budgets);
  const spendForId = (categoryId) => {
    const cat = categoryId ? index.byId.get(categoryId) : null;
    return cat ? index.spend(cat) : 0;
  };
  const budgeted = budgetCategoryTotal(category);
  const items = category.items || [];
  const isItemized = category.mode === "items" && items.length > 0;

  // Itemized expenses are their own selectable sub-categories, so the parent's spend rolls up from both direct
  // transactions and any of its item sub-categories (the index's child rollup handles that), and it follows the
  // all-time-vs-rolling-30-days rule of the owning budget, matching every other place spend is shown.
  const catObj = category.categoryId ? index.byId.get(category.categoryId) : null;
  const spent = catObj ? index.spend(catObj) : null;
  const remaining = spent !== null ? budgeted - spent : null;
  const over = remaining !== null && remaining < 0;

  if (!isItemized) {
    return (
      <tr>
        <td><span className="name-cell"><ExpandSlot />{category.name}</span></td>
        <td className="muted">{category.date ? fmtDate(category.date) : "—"}</td>
        <td className="amount col-center">{spent !== null ? fmt(spent) : "—"}</td>
        <td className="amount col-center">{fmt(budgeted)}</td>
        <td className={`amount col-center ${over ? "tone-rust" : ""}`}>{remaining !== null ? fmt(remaining) : "—"}</td>
      </tr>
    );
  }

  return (
    <>
      <tr className="budget-cat-parent-row" onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}>
        <td>
          <span className="budget-cat-expand-cell">
            <ExpandSlot expandable expanded={expanded} />
            {category.name}
          </span>
        </td>
        <td className="muted">—</td>
        <td className="amount col-center">{spent !== null ? fmt(spent) : "—"}</td>
        <td className="amount col-center">{fmt(budgeted)}</td>
        <td className={`amount col-center ${over ? "tone-rust" : ""}`}>{remaining !== null ? fmt(remaining) : "—"}</td>
      </tr>
      {expanded && items.map((it) => {
        const itBudget = Number(it.amount) || 0;
        const itSpent = spendForId(it.categoryId);
        const itRemaining = itBudget - itSpent;
        const itOver = itRemaining < 0;
        return (
          <tr key={it.id} className="budget-cat-item-subrow">
            <td className="budget-cat-item-name-cell">{it.name}</td>
            <td className="muted">{it.date ? fmtDate(it.date) : "—"}</td>
            <td className="amount col-center">{fmt(itSpent)}</td>
            <td className="amount col-center">{fmt(itBudget)}</td>
            <td className={`amount col-center ${itOver ? "tone-rust" : ""}`}>{fmt(itRemaining)}</td>
          </tr>
        );
      })}
    </>
  );
}
