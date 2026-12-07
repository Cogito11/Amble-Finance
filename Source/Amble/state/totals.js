import { isAssetAccount, isDebtAccount } from "./accounts";
import { monthKeyOf, toLocalDateStr, todayStr } from "../utils/dates";
import { fromCents, sumMoney, sumMoneyBy, toCents } from "../utils/money";

// Aggregates shared by the footer metric (App) and the Dashboard, which used to
// each re-implement them with raw floating point sums. Everything here adds in
// whole cents (see utils/money.js) so a card paid off to the cent is exactly 0,
// not 1e-16, and two views can never disagree by a rounding crumb.

const CASH_TYPES = ["checking", "savings", "cash"];

export function accountTotals(accounts, balances) {
  const bal = (a) => balances[a.id] || 0;
  return {
    netWorth: sumMoneyBy(accounts, bal),
    totalAssets: sumMoneyBy(accounts.filter(isAssetAccount), bal),
    totalDebt: sumMoneyBy(accounts.filter(isDebtAccount), (a) => Math.max(0, -bal(a))),
    cash: sumMoneyBy(accounts.filter((a) => CASH_TYPES.includes(a.type)), bal),
  };
}

// Sum of `amount` over a list of transactions.
export const sumAmounts = (transactions) => sumMoneyBy(transactions, (t) => t.amount);

export const sumAmountsOfType = (transactions, type) => sumAmounts(transactions.filter((t) => t.type === type));

// Net worth as of the end of each date in `dates` ("YYYY-MM-DD" strings, in any order): the sum of every
// account's balance counting only the transactions dated on or before that date. The result has one
// number per date, in the same order as `dates`.
//
// This gives exactly the same numbers as replaying the transactions through computeBalance once per
// date, but does it in a single pass over the transactions (sorted once) instead of one full replay per
// date per account, so it stays fast with years of history. Like computeBalance it works in whole cents,
// and it mirrors its rules: income and expense hit the transaction's account, a transfer takes from its
// account and adds to its toAccountId, and a transaction naming an account that isn't in `accounts`
// is ignored. A transaction with a blank date ("") counts as earlier than every date, as it does when
// compared as text; one whose date isn't text at all is never counted.
export function netWorthAtDates(accounts, transactions, dates) {
  const cents = accounts.map((a) => toCents(a.startingBalance));
  // Account id -> position(s) in `accounts`. Normally one; if a damaged file repeats an id, every
  // account carrying it receives the transaction, exactly as computeBalance would give each of them.
  const slots = new Map();
  accounts.forEach((a, i) => {
    const list = slots.get(a.id);
    if (list) list.push(i);
    else slots.set(a.id, [i]);
  });
  const add = (accountId, delta) => {
    const list = slots.get(accountId);
    if (list) for (const i of list) cents[i] += delta;
  };

  const byDate = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const apply = (t) => {
    const amount = toCents(t.amount);
    if (t.type === "income") add(t.accountId, amount);
    else if (t.type === "expense") add(t.accountId, -amount);
    else if (t.type === "transfer") {
      add(t.accountId, -amount);
      add(t.toAccountId, amount);
    }
  };

  // Every transaction on or before the EARLIEST requested date is part of every answer, so those are simply
  // added up (no sorting). Only the later ones - typically just the last few months of a long history - need
  // to be put in date order and applied as the walk passes each requested date.
  let earliest = null;
  for (const d of dates) if (earliest === null || d < earliest) earliest = d;
  const later = [];
  for (const t of transactions) {
    if (typeof t.date !== "string") continue;
    if (earliest !== null && t.date <= earliest) apply(t);
    else later.push(t);
  }
  later.sort((a, b) => byDate(a.date, b.date));
  const order = dates.map((_, i) => i).sort((x, y) => byDate(dates[x], dates[y]));

  const result = new Array(dates.length);
  let next = 0;
  for (const k of order) {
    const date = dates[k];
    for (; next < later.length && later[next].date <= date; next++) apply(later[next]);
    let total = 0;
    for (const c of cents) total += c;
    result[k] = fromCents(total);
  }
  return result;
}

// Income minus expenses for one "YYYY-MM" month (transfers don't count).
export function netForMonth(transactions, monthKey) {
  const inMonth = transactions.filter((t) => monthKeyOf(t.date) === monthKey);
  return sumMoney([sumAmountsOfType(inMonth, "income"), -sumAmountsOfType(inMonth, "expense")]);
}

// Income and expenses for each of the given "YYYY-MM" months, from ONE pass over the transactions (the
// Dashboard used to filter the whole list once per month, then again per total). Transfers don't count.
// Returns a Map of monthKey -> { income, expense } in dollars.
export function incomeExpenseByMonth(transactions, monthKeys) {
  const rows = new Map(monthKeys.map((key) => [key, { income: 0, expense: 0 }]));
  for (const t of transactions) {
    const row = rows.get(monthKeyOf(t.date));
    if (!row) continue;
    if (t.type === "income") row.income += toCents(t.amount);
    else if (t.type === "expense") row.expense += toCents(t.amount);
  }
  return new Map([...rows].map(([key, r]) => [key, { income: fromCents(r.income), expense: fromCents(r.expense) }]));
}

// Everything the Dashboard's "Net worth, last 6 months" chart needs: one point for the 1st of each of the last
// 6 months (so a quiet month still has something to hover) plus one for every date in that window that has a
// transaction, ending on today's actual net worth; the x-axis ticks; and a y-axis range that hugs the data
// instead of starting at 0 (which would flatten a large net worth into a straight line).
export function netWorthTrend({ accounts, transactions, netWorth, monthsBack = 6 }) {
  const dateToTs = (isoDate) => new Date(`${isoDate}T00:00:00`).getTime();
  const today = todayStr();
  const monthStarts = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    monthStarts.push(toLocalDateStr(d));
  }
  const windowStart = monthStarts[0];
  const datesInWindow = new Set(monthStarts);
  for (const t of transactions) if (t.date >= windowStart && t.date <= today) datesInWindow.add(t.date);
  const dates = [...datesInWindow].sort();
  const values = netWorthAtDates(accounts, transactions, dates);
  const series = dates.map((date, i) => ({ date, t: dateToTs(date), netWorth: values[i] }));
  // Always end on today's actual net worth, even on a day with no transactions.
  if (series[series.length - 1].date !== today) series.push({ date: today, t: dateToTs(today), netWorth });

  let min = Infinity;
  let max = -Infinity;
  for (const p of series) { if (p.netWorth < min) min = p.netWorth; if (p.netWorth > max) max = p.netWorth; }
  const range = max - min;
  const padding = range > 0 ? range * 0.15 : Math.max(Math.abs(max) * 0.05, 50);
  const floor = min - padding;
  // A padded floor that dips below 0 just reads as a confusing negative axis label, so clamp it at 0 - unless
  // net worth itself went negative, where flooring at 0 would clip real data.
  const domain = [min < 0 ? floor : Math.max(0, floor), max + padding];
  // Exactly 3 ticks (floor, middle, ceiling) so the axis never gets an uneven extra gridline.
  const ticks = [domain[0], (domain[0] + domain[1]) / 2, domain[1]];
  return { series, domain, ticks, monthTicks: monthStarts.map(dateToTs), windowStartTs: dateToTs(windowStart), todayTs: dateToTs(today) };
}
