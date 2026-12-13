import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Trash2, ListPlus
} from "lucide-react";
import { Modal } from "../common/Modal";
import { FormHint } from "../common/FormHint";
import { LineItemsEditor } from "../common/LineItemsEditor";
import { checkTransactionForm, lineItemsTotal } from "../../state/inputs";
import { categoryIncome, categorySpend } from "../../state/categories";
import { isValidDateStr, todayStr } from "../../utils/dates";
import { fmt } from "../../utils/format";
import { fromCents, toCents } from "../../utils/money";
import { blurOnWheel, uid } from "../../utils/misc";

/* ---------------------------------- modals ---------------------------------- */
export function TransactionModal({ initial, accounts, categories, budgets, transactions, onSave, onClose, onDelete }) {
  const isEdit = !!initial.id;
  const [type, setType] = useState(initial.type || "expense");
  // A new transaction starts on today. An existing one that somehow has no valid date (saved before
  // dates were validated) starts blank instead: pre-filling today would quietly give it a date the
  // person never chose, so they pick the real one (Save stays disabled until they do).
  const [date, setDate] = useState(initial.id ? (isValidDateStr(initial.date) ? initial.date : "") : (initial.date || todayStr()));
  const [description, setDescription] = useState(initial.description || "");
  const [amount, setAmount] = useState(initial.amount ?? "");
  // Closed accounts shouldn't be offered as a default for a brand-new transaction,
  // but an existing transaction that already points at one (from before it was
  // closed) still needs to keep working, so it's handled separately below.
  const openAccounts = accounts.filter((a) => !a.closed);
  const [accountId, setAccountId] = useState(initial.accountId || openAccounts[0]?.id || accounts[0]?.id || "");
  const [toAccountId, setToAccountId] = useState(initial.toAccountId || "");
  const [categoryId, setCategoryId] = useState(initial.categoryId || "");
  const [notes, setNotes] = useState(initial.notes || "");
  // Optional line items (what was actually bought). Opened from the list's itemize button, start with a blank row.
  const [items, setItems] = useState(() => {
    if (initial.items && initial.items.length) return initial.items.map((it) => ({ ...it }));
    return initial.startItemizing ? [{ id: uid(), name: "", amount: "" }] : [];
  });
  // Tracks whether the user has manually typed into the description box - either just now,
  // or already (editing a transaction that already has a description). Once true, category
  // changes stop touching the description entirely; only our own autofill leaves it false.
  const userTypedDescRef = useRef(!!initial.description);

  // A category that's mirrored from a budget (planId set) should only be pickable
  // while that budget is the active one - once a budget is deactivated its
  // categories stay in state (so existing transactions still resolve their name),
  // but they shouldn't keep showing up as choices for new/edited transactions.
  const activeBudgetId = (budgets || []).find((b) => b.active)?.id;
  const isSelectable = (c) => !c.planId || c.planId === activeBudgetId;

  // The currently selected category might itself be a specific expense (a sub-category);
  // resolve which parent it belongs to so both dropdowns stay in sync.
  const selectedCategory = categoryId ? categories.find((c) => c.id === categoryId) : null;
  const selectedParentId = selectedCategory ? (selectedCategory.parentCategoryId || selectedCategory.id) : "";
  const subCategories = selectedParentId ? categories.filter((c) => c.parentCategoryId === selectedParentId) : [];

  // Top-level categories selectable for this transaction type. Transfers aren't
  // inherently income or expense, so any top-level category can be used to tag them.
  // A category from an inactive budget is kept in the list if it's the one already
  // assigned to this transaction (same as closed accounts, below) - so editing an
  // older transaction still shows its real category name instead of falling back
  // to "Uncategorized" just because that budget isn't active anymore. It still
  // can't be newly picked for anything else, since it's excluded by isSelectable
  // once it's no longer the current selection.
  const parentCategories = categories.filter((c) => (type === "transfer" ? true : c.type === type) && !c.parentCategoryId && (isSelectable(c) || c.id === selectedParentId));

  // "General <parent>" isn't a selectable specific expense - if the chosen category has
  // sub-items, the transaction must point at one of them, so default to the first as soon
  // as the current selection isn't one (e.g. right after picking a parent that has items).
  // The exception is a saved transaction filed on the category before it was itemized: editing
  // something else about it must not quietly move it to the first item.
  const filedOnParent = !!initial.id && !!initial.categoryId && initial.categoryId === selectedParentId;
  useEffect(() => {
    if (filedOnParent && categoryId === initial.categoryId) return;
    if (subCategories.length > 0 && !subCategories.some((c) => c.id === categoryId)) {
      const firstSub = subCategories[0];
      setCategoryId(firstSub.id);
      if (!userTypedDescRef.current) setDescription(firstSub.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedParentId, subCategories.length]);

  // If the transaction type changes (e.g. expense -> income) after a category was
  // already picked, that category may no longer be valid for the new type (income
  // categories shouldn't end up on expense transactions and vice versa). Clear it so
  // the dropdown falls back to "Uncategorized" instead of silently saving a mismatched,
  // now-invisible category selection.
  useEffect(() => {
    if (!categoryId || type === "transfer") return;
    const cat = categories.find((c) => c.id === categoryId);
    const parent = cat ? (cat.parentCategoryId ? categories.find((c) => c.id === cat.parentCategoryId) : cat) : null;
    if (!parent || parent.type !== type) setCategoryId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  // Picking a category is a strong signal of what the transaction is - default the
  // description to the category's name, and keep it in sync as the user switches
  // categories, but only until they've typed something of their own into the box.
  // If the picked category has sub-expenses, its own name is just a placeholder
  // ("General X") - leave the naming to the effect above, which resolves it to the
  // actual sub-expense once one is selected.
  const handleCategoryChange = (newCategoryId) => {
    setCategoryId(newCategoryId);
    if (!newCategoryId || userTypedDescRef.current) return;
    const hasSubs = categories.some((c) => c.parentCategoryId === newCategoryId);
    if (hasSubs) return;
    const cat = categories.find((c) => c.id === newCategoryId);
    if (cat) setDescription(cat.name);
  };

  const isIncomeCategory = selectedCategory && selectedCategory.type === "income";

  // A live preview of a category's total with this transaction's current (possibly unsaved) type/date/amount
  // swapped in, so the number follows whatever is typed. Spending adds up transaction by transaction, so the
  // preview is the total of every OTHER transaction (worked out once and remembered while this dialog is open)
  // plus whatever the draft on its own contributes - using the very same categorySpend/categoryIncome rules, so
  // an old-dated draft is excluded from a rolling-30-day category just like any other old transaction.
  // (It used to copy the entire transaction list and re-total it on every keystroke.)
  const otherTransactions = useMemo(() => transactions.filter((t) => t.id !== initial.id), [transactions, initial.id]);
  const draftTransactions = (() => {
    const typedAmount = parseFloat(amount);
    if (!(typedAmount > 0)) return [];
    return [{ id: initial.id || "__draft__", type, date, amount: typedAmount, categoryId: categoryId || null }];
  })();
  const previewTotal = (totalOf) => fromCents(toCents(totalOf(selectedCategory, otherTransactions, budgets, categories)) + toCents(totalOf(selectedCategory, draftTransactions, budgets, categories)));

  // Status line shown above the footer: the remaining balance for whichever category
  // (or, if picked, its specific sub-expense) is currently selected - not just its
  // saved-so-far spend, but a live preview that reflects whatever's currently typed
  // in the form, so the number updates as the user adjusts date/amount/type.
  const categoryStatus = (() => {
    if (!selectedCategory || type === "income" || isIncomeCategory) return null;
    const spent = previewTotal(categorySpend);
    const hasLimit = (selectedCategory.limit || 0) > 0;
    return {
      name: selectedCategory.name,
      spent,
      limit: selectedCategory.limit || 0,
      hasLimit,
      remaining: hasLimit ? selectedCategory.limit - spent : null,
    };
  })();

  // Same idea as categoryStatus above, but for a category tracked on the income
  // side (see BudgetModal's "Category" income mode) - just a running total, since
  // income entries don't carry a limit the way expense categories can.
  const incomeCategoryStatus = (() => {
    if (!selectedCategory || !isIncomeCategory) return null;
    const tracked = previewTotal(categoryIncome);
    return { name: selectedCategory.name, tracked };
  })();

  // Validates the amount (finite, positive, rounded to cents), the date (required, a real calendar
  // date) and the accounts. The form saves the parsed values, not whatever text happened to be typed.
  const check = checkTransactionForm({ type, date, amount, accountId, toAccountId, items });
  const canSave = check.valid;
  const itemsTotal = lineItemsTotal(items);
  const unitemizedCents = toCents(parseFloat(amount) || 0) - toCents(itemsTotal);

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: initial.id || uid(),
      type, date, description: description.trim(),
      amount: check.amount,
      accountId,
      toAccountId: type === "transfer" ? toAccountId : null,
      categoryId: categoryId || null,
      // Optional: left off the transaction entirely when empty, so older data and clearing look the same.
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(check.items.length ? { items: check.items.map(({ id, name, amount: value }) => ({ id, name, amount: value })) } : {}),
    });
  };

  return (
    <Modal title={isEdit ? "Edit transaction" : "Add transaction"} onClose={onClose}>
      <div className="modal-body">
        <div className="seg">
          {["expense", "income", "transfer"].map((t) => (
            <button key={t} className={`seg-btn ${type === t ? "active" : ""}`} onClick={() => setType(t)}>{t}</button>
          ))}
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Date</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Amount</label>
            <input type="number" min="0" step="0.01" placeholder="0.00" className="input mono" value={amount} onChange={(e) => setAmount(e.target.value)} onWheel={blurOnWheel} />
          </div>
        </div>
        <div className="form-group">
          <label>Description</label>
          <input className="input" placeholder="e.g. Trader Joe's" value={description} onChange={(e) => { userTypedDescRef.current = true; setDescription(e.target.value); }} />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>{type === "transfer" ? "From account" : "Account"}</label>
            <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.filter((a) => !a.closed || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}{a.closed ? " (Closed)" : ""}</option>)}
            </select>
          </div>
          {type === "transfer" ? (
            <div className="form-group">
              <label>To account</label>
              <select className="select" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                <option value="">Select account</option>
                {accounts.filter((a) => a.id !== accountId && (!a.closed || a.id === toAccountId)).map((a) => <option key={a.id} value={a.id}>{a.name}{a.closed ? " (Closed)" : ""}</option>)}
              </select>
            </div>
          ) : (
            <div className="form-group">
              <label>Category</label>
              <select className="select" value={selectedParentId} onChange={(e) => handleCategoryChange(e.target.value)}>
                <option value="">Uncategorized</option>
                {parentCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
        </div>
        {type === "transfer" && (
          <div className="form-group">
            <label>Category (optional)</label>
            <select className="select" value={selectedParentId} onChange={(e) => handleCategoryChange(e.target.value)}>
              <option value="">Uncategorized</option>
              {parentCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {subCategories.length > 0 && (
          <div className="form-group">
            <label>Specific expense</label>
            <select className="select" value={categoryId} onChange={(e) => handleCategoryChange(e.target.value)}>
              {filedOnParent && <option value={selectedParentId}>No specific expense</option>}
              {subCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        {items.length === 0 ? (
          <button type="button" className="btn btn-ghost btn-sm tx-itemize-btn" onClick={() => setItems([{ id: uid(), name: "", amount: "" }])}>
            <ListPlus size={13} /> Itemize
          </button>
        ) : (
          <div className="form-group">
            <div className="tx-items-header">
              <label>Items</label>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setItems([])}>Remove itemization</button>
            </div>
            <LineItemsEditor
              items={items}
              onChange={setItems}
              namePlaceholder="Item (e.g. Paper towels)"
              addLabel="Add item"
              removeLabel="Remove item"
              summary={(
                <div className="budget-cat-subtotal muted">
                  Items: {fmt(itemsTotal)}
                  {unitemizedCents > 0 && <> · Not itemized: {fmt(fromCents(unitemizedCents))}</>}
                  {unitemizedCents < 0 && <span className="tone-rust"> · Over by {fmt(fromCents(-unitemizedCents))}</span>}
                </div>
              )}
            />
            {/* Only offered when there's no usable amount yet, or the items overshoot it. Items that add up to
                less are normal (tax), and replacing the amount paid then would be a mistake. */}
            {itemsTotal > 0 && (unitemizedCents < 0 || !(parseFloat(amount) > 0)) && (
              <button type="button" className="btn btn-ghost btn-sm tx-itemize-btn" onClick={() => setAmount(itemsTotal.toFixed(2))}>
                Set amount to {fmt(itemsTotal)}
              </button>
            )}
          </div>
        )}
        <div className="form-group">
          <label>Notes <span className="muted">· optional</span></label>
          <textarea className="input" rows={2} placeholder="Details you want to remember. Split with Sam, receipt in the glovebox..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {categoryStatus && (
          <div className="modal-status-card">
            {categoryStatus.hasLimit ? (
              <>
                <span className={`modal-status-amount ${categoryStatus.remaining < 0 ? "tone-rust" : "tone-teal"}`}>{fmt(categoryStatus.remaining)}</span>
                <span>/</span>
                <span className="modal-status-amount">{fmt(categoryStatus.limit)}</span>
                <span>remaining for</span>
                <strong>{categoryStatus.name}</strong>
              </>
            ) : (
              <>
                <span className="modal-status-amount">{fmt(categoryStatus.spent)}</span>
                <span>spent for</span>
                <strong>{categoryStatus.name}</strong>
                <span>· no budget set</span>
              </>
            )}
          </div>
        )}
        {incomeCategoryStatus && (
          <div className="modal-status-card">
            <span className="modal-status-amount tone-teal">{fmt(incomeCategoryStatus.tracked)}</span>
            <span>tracked for</span>
            <strong>{incomeCategoryStatus.name}</strong>
          </div>
        )}
        <FormHint check={check} />
      </div>
      <div className="modal-footer">
        {isEdit ? <button className="btn btn-ghost tone-rust" onClick={() => onDelete(initial.id)}><Trash2 size={14} /> Delete</button> : <span />}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!canSave} onClick={submit}>Save transaction</button>
        </div>
      </div>
    </Modal>
  );
}
