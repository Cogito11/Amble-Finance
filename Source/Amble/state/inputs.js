import { MAX_MONEY, checkMoneyInput, fromCents, toCents } from "../utils/money";
import { isValidDateStr } from "../utils/dates";

// Pure validation for the add/edit forms. Each checker returns:
//   { valid, hint, kind, ...parsedValues }
// - `hint` is a short sentence explaining why Save is disabled ("" when valid)
// - `kind` is "empty" (not filled in yet - shown quietly) or "invalid" (something typed is
//   wrong - shown in red), or null when valid
// - the parsed values (amounts already rounded to cents) are what the form should save, so
//   a form never persists text it merely *looked* like a number.
// Keeping this out of the components is what lets it be tested without a browser, and keeps
// all five forms agreeing on what a valid amount or date is.

const ok = (extra = {}) => ({ valid: true, hint: "", kind: null, ...extra });
const empty = (hint) => ({ valid: false, hint, kind: "empty" });
const invalid = (hint) => ({ valid: false, hint, kind: "invalid" });

const POSITIVE = { min: 0.01 };
const NON_NEGATIVE = { min: 0 };
const ANY_SIGN = { min: -MAX_MONEY };

function moneyProblem(error, options) {
  if (error === "empty") return empty("Enter an amount.");
  if (error === "invalid") return invalid("That isn't a valid amount.");
  if (error === "too_large") return invalid("That amount is too large.");
  return invalid(options === NON_NEGATIVE ? "Amount can't be negative." : "Amount must be greater than zero.");
}

// An amount field: checkMoney(text, POSITIVE) -> { problem } or { value }.
function checkMoney(text, options) {
  const { value, error } = checkMoneyInput(text, options);
  return error ? { problem: moneyProblem(error, options) } : { value };
}

function dateProblem(value, { required }) {
  if (!value) return required ? empty("Choose a date.") : null;
  return isValidDateStr(value) ? null : invalid("That isn't a valid date.");
}

// Line items of a category or a transaction. A blank amount means 0; anything typed must be a usable
// non-negative amount. Returns { items, total } with the parsed values, or { problem }.
function checkLineItems(items, fallbackName) {
  const parsed = [];
  let cents = 0;
  for (const it of items) {
    const name = String(it.name || "").trim();
    let value = 0;
    if (String(it.amount ?? "").trim() !== "") {
      const amt = checkMoney(it.amount, NON_NEGATIVE);
      if (amt.problem) return { problem: invalid(`${name || fallbackName}: ${amt.problem.hint}`) };
      value = amt.value;
    }
    cents += toCents(value);
    parsed.push({ ...it, name: name || fallbackName, amount: value });
  }
  return { items: parsed, total: fromCents(cents) };
}

// What a transaction's line items add up to, ignoring anything not (yet) a valid amount.
export function lineItemsTotal(items) {
  return fromCents((items || []).reduce((sum, it) => sum + toCents(moneyOrZero(it.amount)), 0));
}

// `items` is the optional itemization. The transaction's own amount is what was actually paid, so the items may
// add up to less than it (tax, or things not worth listing) but never to more.
export function checkTransactionForm({ type, date, amount, accountId, toAccountId, items = [] }) {
  const amt = checkMoney(amount, POSITIVE);
  if (amt.problem) return amt.problem;
  const dateIssue = dateProblem(date, { required: true });
  if (dateIssue) return dateIssue;
  if (!accountId) return empty("Choose an account.");
  if (type === "transfer") {
    if (!toAccountId) return empty("Choose the account to transfer to.");
    if (toAccountId === accountId) return invalid("Choose two different accounts.");
  }
  // Rows left completely blank are just dropped.
  const filled = items.filter((it) => String(it.name || "").trim() !== "" || String(it.amount ?? "").trim() !== "");
  const lines = checkLineItems(filled, "Untitled item");
  if (lines.problem) return lines.problem;
  if (toCents(lines.total) > toCents(amt.value)) return invalid("The items add up to more than the transaction amount.");
  return ok({ amount: amt.value, items: lines.items });
}

// A bill's amount is optional: leave it blank for a bill whose amount isn't known yet (a utility bill that varies,
// say) and it is saved as 0, which the Plan tab shows as "-". Anything typed still has to be a real positive amount.
export function checkBillForm({ name, amount, accountId, dueDate, recurring, hasEndDate, endDate }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  let billAmount = 0;
  if (String(amount ?? "").trim() !== "") {
    const amt = checkMoney(amount, POSITIVE);
    if (amt.problem) return amt.problem;
    billAmount = amt.value;
  }
  if (!accountId) return empty("Choose an account.");
  const dueIssue = dateProblem(dueDate, { required: true });
  if (dueIssue) return dueIssue;
  if (recurring && hasEndDate) {
    const endIssue = dateProblem(endDate, { required: false });
    if (endIssue) return endIssue;
  }
  return ok({ amount: billAmount });
}

// `balanceInput` is "what you have" for assets and "what you owe" for credit/loan accounts.
export function checkAccountForm({ name, balanceInput, interestRateInput }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  const bal = checkMoney(balanceInput, ANY_SIGN);
  if (bal.problem) return bal.problem;
  let interestRate = null;
  if (String(interestRateInput ?? "").trim() !== "") {
    const rate = checkMoneyInput(interestRateInput, { min: 0, max: 1000 });
    if (rate.error) return invalid("Interest rate must be between 0 and 1000.");
    interestRate = rate.value;
  }
  return ok({ balance: bal.value, interestRate });
}

export function checkGoalForm({ name, targetAmount, trackingMode, accountId, manualAmount, targetDate }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  const target = checkMoney(targetAmount, POSITIVE);
  if (target.problem) return target.problem;
  if (trackingMode === "account" && !accountId) return empty("Choose an account to track.");
  let manual = 0;
  if (trackingMode === "manual" && String(manualAmount ?? "").trim() !== "") {
    const m = checkMoney(manualAmount, NON_NEGATIVE);
    if (m.problem) return m.problem;
    manual = m.value;
  }
  const dateIssue = dateProblem(targetDate, { required: false });
  if (dateIssue) return dateIssue;
  return ok({ targetAmount: target.value, manualAmount: manual });
}

// A temporary account (gift card, IOU...). Only the name and amount are required; the amount may be 0 (a card that
// has been used up). `originalInput` is optional: blank means "the same as the amount".
export function checkTempAccountForm({ name, amount, originalInput, dueDate }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  const amt = checkMoney(amount, NON_NEGATIVE);
  if (amt.problem) return amt.problem;
  let original = null;
  if (String(originalInput ?? "").trim() !== "") {
    const o = checkMoney(originalInput, NON_NEGATIVE);
    if (o.problem) return invalid(`Original amount: ${o.problem.hint}`);
    original = o.value;
  }
  const dateIssue = dateProblem(dueDate, { required: false });
  if (dateIssue) return dateIssue;
  return ok({ amount: amt.value, original });
}

// The "add usage" row on a temporary account: an amount (positive, and no more than what is left) and a date.
// Returns { valid, amount } - amount is null while the row isn't ready to add.
export function checkUsageEntry({ amount, date, left }) {
  const { value } = checkMoneyInput(amount, POSITIVE);
  if (value === null) return { valid: false, amount: null, hint: "" };
  if (!isValidDateStr(date)) return { valid: false, amount: null, hint: "Choose a date." };
  if (toCents(value) > toCents(left ?? 0)) return { valid: false, amount: null, hint: "That's more than what's left." };
  return { valid: true, amount: value, hint: "" };
}

// Category form: the monthly limit is optional (blank = no limit); income categories have none.
// An itemized expense category's limit is the sum of its items instead of a typed number.
export function checkCategoryForm({ name, type, limit, mode, items = [] }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  if (type === "expense" && mode === "items") {
    const lines = checkLineItems(items, "Untitled expense");
    if (lines.problem) return lines.problem;
    if (items.some((it) => dateProblem(it.date, { required: false }))) return invalid("An item's date isn't valid.");
    return ok({ limit: lines.total, items: lines.items });
  }
  let limitValue = 0;
  if (type === "expense" && String(limit ?? "").trim() !== "") {
    const l = checkMoney(limit, NON_NEGATIVE);
    if (l.problem) return invalid(`Monthly budget limit: ${l.problem.hint}`);
    limitValue = l.value;
  }
  return ok({ limit: limitValue, items: [] });
}

// The quick "add amount saved" box on a manual goal card. Returns the amount to add, or null.
export function parseContribution(text) {
  const { value } = checkMoneyInput(text, POSITIVE);
  return value;
}

// Budget forms have many amount boxes. Blank is fine (means 0); anything typed must be a
// usable non-negative amount. Only the boxes that are actually used count: a category in
// "items" mode ignores its bulk amount, and an income row tracked by category ignores its
// typed amount, so stale text left in those hidden boxes can't block saving.
export function checkBudgetForm({ name, startDate, endDate, incomeItems, cats }) {
  if (!String(name || "").trim()) return empty("Enter a name.");
  for (const [label, value] of [["start", startDate], ["end", endDate]]) {
    const issue = dateProblem(value, { required: false });
    if (issue) return invalid(`The ${label} date isn't valid.`);
  }
  const blankOrMoney = (text) => (String(text ?? "").trim() === "" ? { value: 0 } : checkMoney(text, NON_NEGATIVE));
  for (const it of incomeItems || []) {
    if (it.mode === "category") continue;
    const r = blankOrMoney(it.amount);
    if (r.problem) return invalid(`Income "${(it.name || "Income").trim() || "Income"}": ${r.problem.hint}`);
  }
  for (const c of cats || []) {
    const label = (c.name || "").trim() || "Untitled category";
    if (c.mode === "items") {
      for (const i of c.items || []) {
        const r = blankOrMoney(i.amount);
        if (r.problem) return invalid(`${label} › ${(i.name || "").trim() || "Untitled expense"}: ${r.problem.hint}`);
        if (dateProblem(i.date, { required: false })) return invalid(`${label}: a due date isn't valid.`);
      }
    } else {
      const r = blankOrMoney(c.bulkAmount);
      if (r.problem) return invalid(`${label}: ${r.problem.hint}`);
    }
    if (dateProblem(c.date, { required: false })) return invalid(`${label}: the date isn't valid.`);
  }
  return ok();
}

// A budget amount field's value for saving: blank/invalid -> 0, otherwise rounded to cents.
// (checkBudgetForm has already rejected invalid text by the time anything is saved.)
export function moneyOrZero(text) {
  const { value } = checkMoneyInput(text, NON_NEGATIVE);
  return value ?? 0;
}

// Last line of defence in App.saveTransaction, for any caller that bypasses the form.
export function isSavableTransaction(t) {
  return !!t && isValidDateStr(t.date) && Number.isFinite(t.amount) && t.amount > 0 && Math.abs(t.amount) <= MAX_MONEY;
}
