import { rolling30Bounds } from "../utils/dates";
import { uid, roundMoney } from "../utils/misc";
import { fromCents, toCents } from "../utils/money";

// Hand-curated (not a mechanical hue-rotation) so neighbors read as distinct
// colors even within the same hue family - saturation/lightness vary per
// entry on purpose. Same full hue-wheel coverage as before (12 families -
// red, orange, amber, lime, green, teal, cyan, blue, indigo, violet, purple,
// rose - 3 shades each) but tuned to a calmer register: saturation capped in
// the ~40-62% range and lightness kept mid-range, rather than letting some
// entries run up toward pure/neon (e.g. the old FF3B30 at full saturation).
// D2414D and 3E984A anchor the red and green families respectively - every
// other shade was picked to sit in that same "rich, not abrasive" territory.
export const CAT_PALETTE = [
  "#BE2D39", "#D2414D", "#D85A64", "#AE5929", "#CF6A30", "#D68251",
  "#A98A2D", "#C9A436", "#D0AF4E", "#748F32", "#8CAE3D", "#9CBF4A",
  "#327B3C", "#3E984A", "#4AB558", "#308876", "#3AA691", "#4ABFA8",
  "#338599", "#3D9FB8", "#4FADC4", "#3264AE", "#4177C8", "#5988CF",
  "#3C38B2", "#514DC7", "#6764CE", "#6E3DAE", "#8251C2", "#9268CA",
  "#983AA6", "#B04ABF", "#BA60C7", "#B63564", "#CA4978", "#D1618A",
];

// Small stable string hash (not cryptographic - just needs to spread names
// evenly across the palette) used to break ties deterministically instead
// of via Math.random(), so a given name always resolves the same way.
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return hash;
}

// Recolors a top-level category and mirrors the new color onto every sub-expense
// (parentCategoryId) that belongs to it - the single place that logic lives, so
// every caller that changes a category's color (editing it directly, editing it
// from within a budget, or bulk-refreshing every category's color) goes through
// the same rule instead of each re-implementing its own propagation.
export function recolorCategoryAndChildren(categories, categoryId, color) {
  return (categories || []).map((c) => {
    if (c.id === categoryId || c.parentCategoryId === categoryId) return { ...c, color };
    return c;
  });
}

// Picks a color for a new category from CAT_PALETTE, preferring colors that
// aren't already in use by an existing category so categories stay visually
// distinct for as long as possible (up to the palette size). Once every color
// is in use at least once, falls back to picking among the least-used colors,
// breaking ties by hashing the category's name so the same name reliably
// lands on the same color rather than jittering between reloads/edits.
export function nextCategoryColor(existingCategories, name) {
  const counts = new Map(CAT_PALETTE.map((c) => [c, 0]));
  // Sub-items (parentCategoryId set) deliberately inherit their parent's color
  // rather than picking their own, so they aren't a genuine additional "use"
  // of that color - only count top-level categories toward usage.
  for (const c of existingCategories || []) {
    if (c.parentCategoryId) continue;
    if (c.color && counts.has(c.color)) counts.set(c.color, counts.get(c.color) + 1);
  }
  const minCount = Math.min(...counts.values());
  const leastUsed = CAT_PALETTE.filter((c) => counts.get(c) === minCount);
  const hash = hashString(name || "");
  return leastUsed[hash % leastUsed.length];
}

// Reassigns every top-level category's color, shuffled to a fresh arrangement each
// time it's called - not just ones whose color happens to have fallen outside the
// palette (that almost never happens in practice, since categories always get
// their color from the palette to begin with). Unlike nextCategoryColor (used when
// a single new category is created, where a name-based hash keeps its color stable
// across reloads), this deliberately uses real randomness: it shuffles a working
// copy of CAT_PALETTE and hands the colors out in that shuffled order, so repeated
// clicks keep landing on a different layout instead of converging on one
// deterministic "balanced" result and going stale after the first click. Colors
// are still handed out round-robin through the shuffled palette, so usage stays
// even - it's the order that's randomized, not which colors get used how often.
// Sub-expenses always mirror their parent's color rather than choosing their own
// (see nextCategoryColor), so afterward every child is re-synced to its parent's
// freshly shuffled color.
// Returns the updated category list plus how many categories actually ended up
// with a different color than before (informational only - the caller doesn't
// need this to decide whether to apply the update).
export function refreshCategoryColors(categories) {
  let cats = (categories || []).map((c) => ({ ...c }));
  let changedCount = 0;

  const shuffled = [...CAT_PALETTE];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  let nextIdx = 0;
  cats = cats.map((c) => {
    if (c.parentCategoryId) return c;
    const newColor = shuffled[nextIdx % shuffled.length];
    nextIdx++;
    if (newColor !== c.color) changedCount++;
    return { ...c, color: newColor };
  });

  const parentColorById = new Map(cats.filter((c) => !c.parentCategoryId).map((c) => [c.id, c.color]));
  cats = cats.map((c) => {
    if (!c.parentCategoryId) return c;
    const parentColor = parentColorById.get(c.parentCategoryId);
    if (!parentColor || c.color === parentColor) return c;
    changedCount++;
    return { ...c, color: parentColor };
  });

  return { categories: cats, changedCount };
}

// The general (unowned by any budget) starter categories - just the income
// categories. The rest of the starter expense categories live inside the
// seeded Default Budget below.
export function seedCategories() {
  const income = [["Salary", 0], ["Freelance", 0], ["Other Income", 0]];
  return income.map(([name], i) => ({
    id: uid(), name, limit: 0, type: "income", color: CAT_PALETTE[i % CAT_PALETTE.length],
  }));
}

export function budgetCategoryTotal(cat) {
  if (cat.mode === "items") return roundMoney((cat.items || []).reduce((s, i) => s + (Number(i.amount) || 0), 0));
  return Number(cat.bulkAmount) || 0;
}

export function budgetAllocated(budget) {
  return roundMoney((budget.categories || []).reduce((s, c) => s + budgetCategoryTotal(c), 0));
}

// ---------------------------------------------------------------------------------------------
// Spend and income per category.
//
// The rule (unchanged): a category owned by a budget that has a start and/or end date counts every
// transaction ever assigned to it; any other category (an undated budget's, or a general one) counts only
// the trailing 30 days. A parent category also rolls up the spend of its sub-expense categories.
//
// How it's computed: the old code answered "how much was spent in category X?" by scanning EVERY transaction
// once per category (and building two Date objects per transaction to test the window), so a screen showing
// 100 categories made 100 full passes. Now a SpendIndex is built with ONE pass over the transactions, adding
// each one into per-category totals, and every question afterwards is a quick lookup. The index is cached
// against the identity of the lists it was built from, so every screen that asks about the same data shares
// one pass, and it rebuilds automatically the moment the data (or the calendar day) changes.
// Totals are kept in whole cents like everything else that adds money (see utils/money.js).
// ---------------------------------------------------------------------------------------------

// A transaction counts toward category spend if it's a normal expense, or if it's a
// transfer that's been explicitly tagged with a category (e.g. moving money into a
// dedicated savings category). Uncategorized transfers never count as spend.
export function isSpendTx(t) {
  return t.type === "expense" || (t.type === "transfer" && !!t.categoryId);
}

// A transaction counts toward income-category tracking if it's a normal income
// transaction, or a transfer that's been explicitly tagged with that category
// (e.g. an incoming transfer that represents a paycheck deposit). Mirrors
// isSpendTx on the expense side.
export function isIncomeTx(t) {
  return t.type === "income" || (t.type === "transfer" && !!t.categoryId);
}

const addTo = (map, key, cents) => map.set(key, (map.get(key) || 0) + cents);

export function buildSpendIndex(transactions, categories, budgets) {
  const { start, end } = rolling30Bounds();
  const spendAll = new Map();
  const spendRolling = new Map();
  const incomeAll = new Map();
  const incomeRolling = new Map();
  for (const t of transactions) {
    const id = t.categoryId;
    if (!id) continue; // an uncategorized transaction belongs to no category
    const cents = toCents(t.amount);
    const inWindow = t.date >= start && t.date <= end;
    if (isSpendTx(t)) {
      addTo(spendAll, id, cents);
      if (inWindow) addTo(spendRolling, id, cents);
    }
    if (isIncomeTx(t)) {
      addTo(incomeAll, id, cents);
      if (inWindow) addTo(incomeRolling, id, cents);
    }
  }

  const byId = new Map();
  const childIds = new Map(); // parent category id -> ids of its sub-expense categories
  for (const c of categories) {
    byId.set(c.id, c);
    if (c.parentCategoryId) {
      const list = childIds.get(c.parentCategoryId);
      if (list) list.push(c.id); else childIds.set(c.parentCategoryId, [c.id]);
    }
  }
  const budgetById = new Map(budgets.map((b) => [b.id, b]));
  const hasTimeFrame = (category) => {
    const owner = category.planId ? budgetById.get(category.planId) : null;
    return !!(owner && (owner.startDate || owner.endDate));
  };

  let byCategory = null; // built only if someone asks for the actual transactions behind a category
  const transactionsByCategory = () => {
    if (byCategory) return byCategory;
    byCategory = new Map();
    for (const t of transactions) {
      if (!t.categoryId || !isSpendTx(t)) continue;
      const list = byCategory.get(t.categoryId);
      if (list) list.push(t); else byCategory.set(t.categoryId, [t]);
    }
    return byCategory;
  };

  return {
    byId,
    spend(category) {
      const totals = hasTimeFrame(category) ? spendAll : spendRolling;
      let cents = totals.get(category.id) || 0;
      for (const id of childIds.get(category.id) || []) cents += totals.get(id) || 0;
      return fromCents(cents);
    },
    income(category) {
      const totals = hasTimeFrame(category) ? incomeAll : incomeRolling;
      return fromCents(totals.get(category.id) || 0);
    },
    // The transactions behind spend(category), in their original order.
    spendTransactions(category) {
      const lists = transactionsByCategory();
      const windowed = !hasTimeFrame(category);
      const out = [];
      for (const id of [category.id, ...(childIds.get(category.id) || [])]) {
        for (const t of lists.get(id) || []) if (!windowed || (t.date >= start && t.date <= end)) out.push(t);
      }
      return out.length > 1 && childIds.has(category.id) ? restoreOrder(out, transactions) : out;
    },
  };
}

// A parent's own transactions and its sub-expenses' are gathered list by list; put them back in the
// order they have in the transaction list so callers see the same sequence the old filter produced.
function restoreOrder(subset, transactions) {
  const keep = new Set(subset);
  return transactions.filter((t) => keep.has(t));
}

// One cached index per transaction list (a WeakMap, so a replaced list is simply forgotten). It is reused only
// while the categories, the budgets and the calendar day are the same objects/values it was built from.
const indexCache = new WeakMap();
export function getSpendIndex(transactions, categories, budgets) {
  const cats = categories || [];
  const buds = budgets || [];
  const day = rolling30Bounds().end;
  const hit = indexCache.get(transactions);
  if (hit && hit.categories === cats && hit.budgets === buds && hit.day === day) return hit.index;
  const index = buildSpendIndex(transactions, cats, buds);
  indexCache.set(transactions, { categories: cats, budgets: buds, day, index });
  return index;
}

// The actual transactions that count toward a category's spend - same rule as
// categorySpend (all-time for a category owned by a budget with a start/end date,
// otherwise a rolling 30 days), just returning the matching transactions instead
// of summing them, so callers that need to list them (not just total them) have
// a single source of truth to share with categorySpend below.
export function categorySpendTransactions(category, transactions, budgets, categories) {
  return getSpendIndex(transactions, categories, budgets).spendTransactions(category);
}

// Spend for a category: if it belongs to a budget that has a time frame (a start
// and/or end date set), track every transaction ever assigned to it, all-time -
// gauges for a dated budget shouldn't reset just because the calendar month rolled
// over. If it belongs to a budget with no time frame, or isn't tied to a budget at
// all (a general category), scope it to a rolling 30-day window instead. Also rolls
// up spend from any sub-expense categories (itemized budget line items) so a parent
// category's total reflects money logged against its specific expenses too.
//
// Note: the field linking a category to its budget is still called `planId` on the
// data itself (not renamed, to avoid a data-migration for saved files/backups) -
// only the code-facing names below (`budgets`, `ownerBudget`, etc.) use "budget".
export function categorySpend(category, transactions, budgets, categories) {
  return getSpendIndex(transactions, categories, budgets).spend(category);
}

// Live total tracked for an income category: same time-frame rule as
// categorySpend (all-time for a category owned by a budget with a start/end
// date, otherwise a rolling 30 days) - so a budget-scoped income entry's
// total automatically covers its whole time frame, while a general income
// category behaves like a rolling monthly figure.
export function categoryIncome(category, transactions, budgets, categories) {
  return getSpendIndex(transactions, categories, budgets).income(category);
}

// Saves a general (not budget-owned) category together with its line items. As with an itemized budget category,
// each item is a sub-category (linked by parentCategoryId) that a transaction can be filed under. An item keeps its
// id across edits, so transactions stay attached to it. `removedIds` are the sub-categories that no longer exist;
// the caller decides where their transactions go.
export function saveGeneralCategory(categories, category, items = []) {
  const children = categories.filter((c) => c.parentCategoryId === category.id);
  const existing = new Map(children.map((c) => [c.id, c]));
  const nextChildren = items.map((it) => ({
    ...existing.get(it.id),
    id: it.id,
    name: it.name,
    type: "expense",
    limit: it.amount,
    date: it.date || null,
    color: category.color,
    planId: category.planId ?? null,
    parentCategoryId: category.id,
  }));

  // Keep the category where it was in the list, with its items right after it.
  const rest = categories.filter((c) => c.parentCategoryId !== category.id);
  const at = rest.findIndex((c) => c.id === category.id);
  if (at >= 0) rest.splice(at, 1, category, ...nextChildren);
  else rest.push(category, ...nextChildren);

  const kept = new Set(items.map((it) => it.id));
  return { categories: rest, removedIds: children.filter((c) => !kept.has(c.id)).map((c) => c.id) };
}

// Mirrors a budget's categories into the app-wide category list so they can be
// assigned to real transactions. Keeps existing links, creates new categories
// for new budget categories, and deletes ones removed from the budget (their ids
// are returned in removedCategoryIds so callers can also clear that categoryId
// off any transactions that referenced it).
// Itemized categories also mirror each line item as its own sub-category (linked via
// parentCategoryId) so a specific expense, like "Netflix" under "Subscriptions", can be
// selected directly on a transaction.
//
// `budget.id` still gets written into each mirrored category's `planId` field (not
// renamed - see the note on categorySpend above).
export function syncBudgetCategories(budget, categories) {
  let cats = categories.slice();
  const keepIds = new Set();
  const newBudgetCats = (budget.categories || []).map((pc) => {
    const total = budgetCategoryTotal(pc);
    const existingIdx = pc.categoryId ? cats.findIndex((c) => c.id === pc.categoryId) : -1;
    let parentId, parentColor;
    if (existingIdx >= 0) {
      // Color lives on the real category record only - never on the budget's own
      // copy of this row. Leaving `color` out of this update (rather than pulling
      // it from pc.color) means a live color change - from CategoryModal, from a
      // bulk refresh, or from recoloring this same category through another
      // budget - can never be silently overwritten by a stale value this budget
      // happened to be holding onto.
      parentId = pc.categoryId;
      parentColor = cats[existingIdx].color;
      cats[existingIdx] = { ...cats[existingIdx], name: pc.name, limit: total, planId: budget.id, type: "expense", parentCategoryId: null, date: pc.date || null };
      keepIds.add(parentId);
    } else {
      parentId = uid();
      parentColor = pc.color || nextCategoryColor(cats, pc.name);
      cats.push({
        id: parentId, name: pc.name, type: "expense", limit: total,
        color: parentColor, planId: budget.id, parentCategoryId: null, date: pc.date || null,
      });
      keepIds.add(parentId);
    }

    let newItems = pc.items;
    if (pc.mode === "items") {
      newItems = (pc.items || []).map((it) => {
        const itAmount = Number(it.amount) || 0;
        const existingItemIdx = it.categoryId ? cats.findIndex((c) => c.id === it.categoryId) : -1;
        if (existingItemIdx >= 0) {
          cats[existingItemIdx] = { ...cats[existingItemIdx], name: it.name, limit: itAmount, planId: budget.id, type: "expense", parentCategoryId: parentId, date: it.date || null };
          keepIds.add(it.categoryId);
          return it;
        }
        const newItemId = uid();
        cats.push({
          id: newItemId, name: it.name, type: "expense", limit: itAmount,
          color: parentColor, planId: budget.id, parentCategoryId: parentId, date: it.date || null,
        });
        keepIds.add(newItemId);
        return { ...it, categoryId: newItemId };
      });
    }

    // Once a category is linked (has a categoryId), its color belongs solely to
    // the real category record above - strip it here so it's never written back
    // onto the budget itself as a second, driftable copy. This also self-heals
    // budgets saved before this change: the leftover `color` field just gets
    // dropped the next time the budget is saved.
    const { color: _unusedColor, ...pcRest } = pc;
    return { ...pcRest, categoryId: parentId, items: newItems };
  });

  // Income entries set to "track by category" get the exact same mirroring
  // treatment as expense categories above - just simpler, since income
  // entries don't have sub-items. Sharing `keepIds` with the expense loop
  // means a single removedCategoryIds pass below cleanly covers both.
  const newIncomeItems = (budget.incomeItems || []).map((it) => {
    if (it.mode !== "category") return it;
    const existingIdx = it.categoryId ? cats.findIndex((c) => c.id === it.categoryId) : -1;
    let categoryId;
    if (existingIdx >= 0) {
      categoryId = it.categoryId;
      cats[existingIdx] = { ...cats[existingIdx], name: it.name, type: "income", planId: budget.id, parentCategoryId: null };
      keepIds.add(categoryId);
    } else {
      categoryId = uid();
      cats.push({
        id: categoryId, name: it.name, type: "income", limit: 0,
        color: nextCategoryColor(cats, it.name), planId: budget.id, parentCategoryId: null,
      });
      keepIds.add(categoryId);
    }
    return { ...it, categoryId };
  });

  const removedCategoryIds = cats
    .filter((c) => c.planId === budget.id && !keepIds.has(c.id))
    .map((c) => c.id);
  cats = cats.filter((c) => !(c.planId === budget.id && !keepIds.has(c.id)));
  return { categories: cats, budget: { ...budget, categories: newBudgetCats, incomeItems: newIncomeItems }, removedCategoryIds };
}

// Applies the removedCategoryIds from syncBudgetCategories to a transactions list,
// clearing categoryId on any transaction that pointed at a category which no
// longer exists so it falls back to "uncategorized" instead of dangling.
export function clearRemovedCategoryRefs(transactions, removedCategoryIds) {
  if (!removedCategoryIds || !removedCategoryIds.length) return transactions;
  const removedSet = new Set(removedCategoryIds);
  return transactions.map((t) => (removedSet.has(t.categoryId) ? { ...t, categoryId: null } : t));
}

// Total actual spend logged against a budget, across all its categories (and, for itemized categories, their
// line-item sub-categories, via the spend index's own child-category rollup). The Dashboard, the Status page and
// the Budgets page all show this figure, so it lives here once.
export function budgetTotalSpent(budget, transactions, budgets, categories) {
  const index = getSpendIndex(transactions, categories, budgets);
  let cents = 0;
  for (const c of budget.categories || []) {
    const category = c.categoryId ? index.byId.get(c.categoryId) : null;
    if (category) cents += toCents(index.spend(category));
  }
  return fromCents(cents);
}

// The "spent vs. budgeted" figures behind the budget progress bar. The thresholds and colors are the same
// everywhere it's shown (Dashboard and Status): over 100% is rust, over 85% is amber, otherwise teal.
export function budgetProgress(budget, transactions, budgets, categories) {
  const budgeted = budgetAllocated(budget);
  const spent = budgetTotalSpent(budget, transactions, budgets, categories);
  const pct = budgeted > 0 ? spent / budgeted : 0;
  const tone = pct > 1 ? "rust" : pct > 0.85 ? "amber" : "teal";
  return { budgeted, spent, remaining: budgeted - spent, pct, tone };
}

// Everything spent in the trailing 30 days, grouped by top-level category (a sub-expense rolls up into its
// parent). Used by the Dashboard's pie and the Status page's "Last 30 days" breakdown, which used to each
// build this themselves (and look every category up with a linear search per transaction).
//   transactions:  the rolling-30-day expense transactions themselves
//   byCategory:    [{ id, name, color, spent }] in first-seen order, categorized spend only
//   uncategorized: spend with no category
//   total:         everything
export function rolling30Expenses(categories, transactions) {
  const { start, end } = rolling30Bounds();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const rolling = transactions.filter((t) => t.type === "expense" && t.date >= start && t.date <= end);
  const centsByTop = new Map();
  let uncategorizedCents = 0;
  let totalCents = 0;
  for (const t of rolling) {
    const cents = toCents(t.amount);
    totalCents += cents;
    if (!t.categoryId) { uncategorizedCents += cents; continue; }
    const cat = byId.get(t.categoryId);
    const top = cat ? (cat.parentCategoryId ? byId.get(cat.parentCategoryId) : cat) : null;
    if (!top) continue;
    centsByTop.set(top.id, (centsByTop.get(top.id) || 0) + cents);
  }
  return {
    transactions: rolling,
    byCategory: [...centsByTop].map(([id, cents]) => {
      const cat = byId.get(id);
      return { id, name: cat.name, color: cat.color, spent: fromCents(cents) };
    }),
    uncategorized: fromCents(uncategorizedCents),
    total: fromCents(totalCents),
  };
}
