import { fromCents, roundMoney, toCents } from "../utils/money";
import { nextTopAccountOrder, sortedAccountsList } from "./accounts";

// Temporary accounts: a place to keep track of money that doesn't live in a real account - a gift card,
// a friend who owes you lunch, an IOU you still have to pay.
//
// They are deliberately NOT part of the ledger. They have no transactions, never touch an account balance,
// and are left out of net worth, so a $25 coffee card can't distort the real numbers. They exist so the
// person can see these things in one place and not lose track of them.
//
// Every record is { id, name, type, who, amount, originalAmount, usage, dueDate, notes, settled, order, dateCreated }:
//   amount          what is left right now (the gift card's balance, what is still owed)
//   originalAmount  what it started at; only used for the progress bar (always >= amount)
//   usage           every purchase or payment taken off it: [{ id, amount, date }]
//   dueDate         optional: when a gift card expires, or when money is due or expected
//   settled         finished with (used up, paid back); hidden from the main list but kept

export const TEMP_TYPES = ["giftcard", "owed", "owe"];

// Which way the money runs, for the summary at the top of the section.
//   hold  - value you have and can spend (gift card)
//   owed  - money coming to you
//   owe   - money you have to pay
export function tempDirection(t) {
  if (t.type === "owed") return "owed";
  if (t.type === "owe") return "owe";
  return "hold";
}

// The words each kind of record uses, so a gift card says "Expires" and a debt says "Due".
export const TEMP_COPY = {
  giftcard: { whoLabel: "Store or brand", whoPlaceholder: "e.g. Target, Amazon", namePlaceholder: "e.g. Birthday gift card", amountLabel: "Balance left", dateLabel: "Expires", dateVerb: "Expires", usageTitle: "Usage history", usageEmpty: "No usage yet.", addLabel: "Add usage", addButton: "Add Usage", settleLabel: "Mark as used up" },
  owed: { whoLabel: "Who owes you", whoPlaceholder: "e.g. Sam", namePlaceholder: "e.g. Concert tickets", amountLabel: "Amount still owed to you", dateLabel: "Expected by", dateVerb: "Expected", usageTitle: "Payments received", usageEmpty: "No payments yet.", addLabel: "Add a payment", addButton: "Add Payment", settleLabel: "Mark as paid back" },
  owe: { whoLabel: "Who you owe", whoPlaceholder: "e.g. Jordan", namePlaceholder: "e.g. Borrowed for rent", amountLabel: "Amount you still owe", dateLabel: "Due", dateVerb: "Due", usageTitle: "Payments made", usageEmpty: "No payments yet.", addLabel: "Add a payment", addButton: "Add Payment", settleLabel: "Mark as paid off" },
};

export const sortedTempAccounts = sortedAccountsList;
export const nextTopTempOrder = nextTopAccountOrder;

// A record's usage, newest first (same-day entries: the one added last on top).
export function sortedUsage(usage) {
  return (usage || [])
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (a.entry.date < b.entry.date ? 1 : a.entry.date > b.entry.date ? -1 : b.index - a.index))
    .map(({ entry }) => entry);
}

// What the progress bar shows. Money you have drains as you spend it ("$30 of $50 left"); money that is owed fills
// as it is paid back ("$20 of $50 paid back"). Returns null when there is no original amount to compare with.
export function tempProgressInfo(t) {
  const original = Number(t.originalAmount);
  if (!Number.isFinite(original) || original <= 0) return null;
  const direction = tempDirection(t);
  const left = fromCents(toCents(t.amount));
  if (direction === "hold") return { fraction: tempProgress(t), amount: left, of: original, word: "left" };
  const paid = Math.max(0, fromCents(toCents(original) - toCents(left)));
  return { fraction: 1 - tempProgress(t), amount: paid, of: original, word: direction === "owed" ? "paid back" : "paid off" };
}

// How much of the original amount is left, as a number from 0 to 1 (null when there is no original to compare to).
export function tempProgress(t) {
  const original = Number(t.originalAmount);
  if (!Number.isFinite(original) || original <= 0) return null;
  const left = toCents(t.amount) / toCents(original);
  return Math.min(1, Math.max(0, left));
}

const DAY_MS = 86400000;
const SOON_DAYS = 30;

// Where a record's date stands relative to today: { tone, text } or null when it has no date.
// A gift card that is past its date has "Expired"; money that is past its date is "Overdue"/"Late".
export function tempDateStatus(t, today, formatDate) {
  if (!t.dueDate) return null;
  const due = new Date(`${t.dueDate}T00:00:00`);
  const now = new Date(`${today}T00:00:00`);
  if (Number.isNaN(due.getTime()) || Number.isNaN(now.getTime())) return null;
  const days = Math.round((due - now) / DAY_MS);
  const copy = TEMP_COPY[t.type] || TEMP_COPY.giftcard;
  const label = copy.dateLabel;
  const done = t.settled || toCents(t.amount) === 0;
  if (done) return { tone: "muted", text: `${label} ${formatDate(t.dueDate)}`, days };
  if (days < 0) {
    const word = t.type === "giftcard" ? "Expired" : tempDirection(t) === "owed" ? "Late" : "Overdue";
    return { tone: "rust", text: `${word} · ${formatDate(t.dueDate)}`, days };
  }
  if (days === 0) return { tone: "amber", text: `${copy.dateVerb} today`, days };
  if (days <= SOON_DAYS) return { tone: "amber", text: `${copy.dateVerb} in ${days} day${days === 1 ? "" : "s"}`, days };
  return { tone: "muted", text: `${label} ${formatDate(t.dueDate)}`, days };
}

// Totals of everything that is still open (settled records don't count), in exact cents.
export function tempTotals(list) {
  const cents = { hold: 0, owed: 0, owe: 0 };
  const counts = { hold: 0, owed: 0, owe: 0 };
  for (const t of list || []) {
    if (t.settled) continue;
    const d = tempDirection(t);
    cents[d] += toCents(t.amount);
    counts[d] += 1;
  }
  return {
    hold: fromCents(cents.hold), owed: fromCents(cents.owed), owe: fromCents(cents.owe),
    counts,
  };
}

// A record that has just been brought down to nothing (the gift card is spent, the debt is paid) is finished,
// so it settles itself. Only the moment it reaches 0 counts: reopening a $0 record keeps it open.
export function withAutoSettle(previous, next) {
  const wasLeft = previous && toCents(previous.amount) > 0;
  if (wasLeft && toCents(next.amount) === 0 && !next.settled) return { ...next, settled: true };
  return next;
}

// What a record's original amount should be once its amount is known: never less than what is left.
export function resolveOriginal(amount, originalInput) {
  const base = originalInput === null || originalInput === undefined ? amount : originalInput;
  return roundMoney(Math.max(base, amount));
}
