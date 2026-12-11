import React, { Suspense, lazy, useMemo } from "react";
import {
  Wallet, ArrowUpRight, ArrowDownRight, ArrowRightLeft, CreditCard, Sliders, ChevronRight
} from "lucide-react";
import { EmptyState } from "../common/EmptyState";
import { Gauge } from "../common/Gauge";
import { StatCard } from "../common/StatCard";
import { BudgetProgress } from "../common/BudgetProgress";
import { ACCOUNT_ICONS, ACCOUNT_LABELS, DASHBOARD_WIDGETS, defaultWidgetPrefs } from "../../constants";
import { isDebtAccount, sortedAccountsList } from "../../state/accounts";
import { accountTotals, incomeExpenseByMonth, netWorthTrend } from "../../state/totals";
import { budgetProgress, categorySpend, rolling30Expenses } from "../../state/categories";
import { currentMonthKey, toLocalDateStr, todayStr } from "../../utils/dates";
import { fmt, fmtDate } from "../../utils/format";
import { sumMoney } from "../../utils/money";
import { newestTransactions } from "../../utils/misc";

// The charting library is the largest part of the app, so the three charts are loaded on demand (as their own
// file) rather than before the first paint. The cards around them draw immediately; each chart fills its
// reserved space a moment later (it loads from the local app files, so there's no network wait).
const NetWorthChart = lazy(() => import("./DashboardCharts").then((m) => ({ default: m.NetWorthChart })));
const SpendingPieChart = lazy(() => import("./DashboardCharts").then((m) => ({ default: m.SpendingPieChart })));
const IncomeExpenseChart = lazy(() => import("./DashboardCharts").then((m) => ({ default: m.IncomeExpenseChart })));
const ChartFallback = ({ height }) => <div style={{ height }} aria-hidden="true" />;

/* ---------------------------------- dashboard ---------------------------------- */
export function Dashboard({ accounts, categories, transactions, balances, budgets, onGoTx, onNavigate, widgets, onCustomize, cardAccent = null }) {
  const w = widgets || defaultWidgetPrefs();
  const { netWorth, totalAssets, totalDebt } = accountTotals(accounts, balances);

  const today = todayStr();
  const cmk = currentMonthKey();

  // Everything below that walks the whole transaction list is memoized on the data it reads, so re-rendering the
  // Dashboard for an unrelated reason (a dialog opening, a preference changing) costs nothing, and a widget
  // that's switched off doesn't pay for its numbers at all. (Hooks stay above the early returns further down.)

  // Income and expenses for the last 6 months, in one pass: feeds both the "This month, net" card and the bar chart.
  const monthly = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      months.push({ key: toLocalDateStr(d).slice(0, 7), label: d.toLocaleString("default", { month: "short" }) });
    }
    const totals = incomeExpenseByMonth(transactions, months.map((m) => m.key));
    return { rows: months.map((m) => ({ month: m.label, ...totals.get(m.key) })), current: totals.get(cmk) || { income: 0, expense: 0 } };
  }, [transactions, cmk]);
  const monthNet = sumMoney([monthly.current.income, -monthly.current.expense]);

  // The last 30 days of expenses, grouped by top-level category (shared with the Status page's breakdown).
  // `today` is a deliberate dependency: the 30-day window slides with the calendar day, so the result must be rebuilt when the day changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rolling30 = useMemo(() => rolling30Expenses(categories, transactions), [categories, transactions, today]);

  const netWorthChart = useMemo(
    () => (w.netWorthTrend ? netWorthTrend({ accounts, transactions, netWorth }) : null),
    // `today` is a deliberate dependency: the chart's window ends today, so it must be rebuilt when the day changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [w.netWorthTrend, accounts, transactions, netWorth, today]
  );

  const recent = useMemo(() => (w.recent ? newestTransactions(transactions, 6) : []), [w.recent, transactions]);

  const activeBudget = (budgets || []).find((b) => b.active) || null;
  const activeBudgetId = activeBudget?.id;
  // Only top-level categories here; itemized sub-expenses (e.g. "Netflix" under
  // "Subscriptions") roll their spend up into the parent instead of appearing separately.
  const expenseCats = categories.filter((c) => c.type === "expense" && !c.parentCategoryId);
  // Same rule as the Status tab: general categories + the active budget's categories only.
  const budgeted = expenseCats.filter((c) => c.limit > 0 && (!c.planId || c.planId === activeBudgetId));
  // Gauges track all-time spend for dated budgets, and a rolling 30 days for
  // everything else (undated budgets and general categories) — see categorySpend.
  const catSpend = w.budgetGauges ? budgeted.map((c) => ({
    ...c,
    spent: categorySpend(c, transactions, budgets, categories),
  })).sort((a, b) => (b.spent / (b.limit || 1)) - (a.spent / (a.limit || 1))).slice(0, 4) : [];

  // "Uncategorized" isn't tied to any budget, so — like any category with no time
  // frame — its gauge is scoped to a rolling 30 days rather than the calendar month.
  const uncategorizedSpentRolling = rolling30.uncategorized;
  const rolling30Expense = rolling30.total;

  // With a budget active: same rule as the budget gauges above - general categories
  // + the active budget's categories only, so a deactivated budget's spend doesn't
  // linger in the pie. Each slice's value follows categorySpend's time-frame rule
  // too — all-time for a category whose budget has a start/end date, rolling 30
  // days for everything else — so the pie and the gauges always agree on what a
  // given category's "spend" means.
  //
  // With no budget active there's no budget to scope the pie to, so instead of
  // falling back to just general (non-budget) categories - which is often empty -
  // it mirrors the Status tab's "Last 30 days" breakdown: every rolling-30-day
  // expense grouped by its top-level category (itemized sub-expenses roll up into
  // their parent), plus a real Uncategorized slice for spend with no category.
  let pieData = [];
  if (w.categoryPie) {
    if (activeBudget) {
      pieData = expenseCats
        .filter((c) => !c.planId || c.planId === activeBudgetId)
        .map((c) => ({ name: c.name, color: c.color, value: categorySpend(c, transactions, budgets, categories) }))
        .filter((d) => d.value > 0);
    } else {
      pieData = rolling30.byCategory.map((r) => ({ name: r.name, color: r.color || "var(--text-faint)", value: r.spent }));
      if (uncategorizedSpentRolling > 0) pieData.push({ name: "Uncategorized", color: "var(--text-faint)", value: uncategorizedSpentRolling });
    }
  }

  const activeBudgetProgress = activeBudget && w.budgetProgress ? budgetProgress(activeBudget, transactions, budgets, categories) : null;

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const catName = (id) => categoryById.get(id)?.name || "Uncategorized";
  const accName = (id) => accountById.get(id)?.name || "—";

  if (accounts.length === 0) {
    return <EmptyState icon={Wallet} title="Set up your first account" message="Add a cash, bank, asset, credit card, or loan account to start tracking your money." actionLabel="Add account" onAction={onGoTx} />;
  }

  const anyWidgetOn = DASHBOARD_WIDGETS.some((d) => w[d.id]);
  if (!anyWidgetOn) {
    return (
      <EmptyState
        icon={Sliders}
        title="Your dashboard is empty"
        message="Every widget is currently hidden. Turn some back on to see your finances at a glance."
        actionLabel="Customize dashboard"
        onAction={onCustomize}
      />
    );
  }

  const showPie = w.categoryPie;
  const showTrend = w.trend;

  return (
    <div className="dash">
      {w.stats && (
        <div className="stat-row">
          <StatCard label="Net worth" value={fmt(netWorth)} tone="brass" icon={Wallet} accent={cardAccent} />
          <StatCard label="Total assets" value={fmt(totalAssets)} tone="teal" icon={ArrowUpRight} />
          <StatCard label="Total debt" value={fmt(totalDebt)} tone={totalDebt === 0 ? "teal" : "rust"} icon={CreditCard} />
          <StatCard label="This month, net" value={fmt(monthNet)} tone={monthNet >= 0 ? "teal" : "rust"} icon={monthNet >= 0 ? ArrowUpRight : ArrowDownRight} />
        </div>
      )}

      {(w.accounts || w.budgetProgress) && (
        <div className={`grid-2${w.accounts && w.budgetProgress ? "" : " grid-2-single"}`}>
          {w.accounts && (
            <div className="card">
              <div className="card-title">
                Accounts
                <button className="btn btn-ghost btn-sm" onClick={() => onNavigate?.("accounts")}>View all <ChevronRight size={14} /></button>
              </div>
              <div className="dash-acc-list">
                {sortedAccountsList(accounts.filter((a) => !a.closed)).slice(0, 3).map((a) => {
                  const Icon = ACCOUNT_ICONS[a.type];
                  const bal = balances[a.id];
                  const isDebt = isDebtAccount(a);
                  return (
                    <div key={a.id} className="dash-acc-row">
                      <div className="dash-acc-icon" style={{ color: `var(--${isDebt ? "rust" : a.type === "savings" ? "brass" : "teal"})` }}><Icon size={16} /></div>
                      <div className="dash-acc-info">
                        <div className="dash-acc-name">{a.name}</div>
                        <div className="dash-acc-type muted">{ACCOUNT_LABELS[a.type]}</div>
                      </div>
                      <div className={`dash-acc-balance ${isDebt || bal < 0 ? "tone-rust" : "tone-brass"}`}>
                        {isDebt ? fmt(Math.max(0, -bal)) : fmt(bal)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {w.budgetProgress && (
            <div className="card">
              <div className="card-title">
                Active budget
                <button className="btn btn-ghost btn-sm" onClick={() => onNavigate?.("budgets")}>View budgets <ChevronRight size={14} /></button>
              </div>
              {activeBudget ? (
                <div className="dash-budget">
                  <div className="dash-budget-name">{activeBudget.name}</div>
                  <BudgetProgress progress={activeBudgetProgress} />
                </div>
              ) : (
                <div className="chart-empty">No active budget. Set one as active in Budgets to track it here.</div>
              )}
            </div>
          )}
        </div>
      )}

      {w.budgetGauges && (budgeted.length > 0 || uncategorizedSpentRolling > 0) && (
        <div className="card">
          <div className="card-title">
            Budget progress
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate?.("status")}>View status <ChevronRight size={14} /></button>
          </div>
          <div className="gauge-row">
            {catSpend.map((c) => <Gauge key={c.id} spent={c.spent} limit={c.limit} label={c.name} />)}
            {uncategorizedSpentRolling > 0 && (
              <Gauge
                spent={uncategorizedSpentRolling}
                limit={rolling30Expense}
                label="Uncategorized"
                footnote={`${Math.round((uncategorizedSpentRolling / rolling30Expense) * 100)}% of spending`}
              />
            )}
          </div>
        </div>
      )}

      {w.netWorthTrend && (
        <div className="card">
          <div className="card-title">Net worth, last 6 months</div>
          <Suspense fallback={<ChartFallback height={200} />}>
            <NetWorthChart trend={netWorthChart} />
          </Suspense>
        </div>
      )}

      {(showPie || showTrend) && (
        <div className={`grid-2${showPie && showTrend ? "" : " grid-2-single"}`}>
          {showPie && (
            <div className="card">
              <div className="card-title">
                Spending by category
                {!activeBudget && <span className="muted" style={{ fontWeight: 400 }}>Last 30 days</span>}
              </div>
              {pieData.length === 0 ? (
                <div className="chart-empty">{activeBudget ? "No expenses logged yet." : "No expenses logged in the last 30 days."}</div>
              ) : (
                <div className="pie-wrap">
                  <div className="pie-chart-wrap">
                    <Suspense fallback={<ChartFallback height={200} />}>
                      <SpendingPieChart data={pieData} />
                    </Suspense>
                  </div>
                  <div className="pie-legend">
                    {[...pieData].sort((a, b) => b.value - a.value).map((d, i) => (
                      <div key={i} className="legend-row">
                        <span className="legend-dot" style={{ background: d.color }} />
                        <span className="legend-name">{d.name}</span>
                        <span className="legend-val">{fmt(d.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {showTrend && (
            <div className="card">
              <div className="card-title">Income vs. expenses, last 6 months</div>
              <Suspense fallback={<ChartFallback height={220} />}>
                <IncomeExpenseChart data={monthly.rows} />
              </Suspense>
            </div>
          )}
        </div>
      )}

      {w.recent && (
        <div className="card">
          <div className="card-title">
            Recent transactions
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate?.("transactions")}>View all <ChevronRight size={14} /></button>
          </div>
          {recent.length === 0 ? (
            <div className="chart-empty">No transactions yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Description</th><th>Category</th><th>Account</th><th className="col-right">Amount</th></tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="muted">{fmtDate(t.date)}</td>
                    <td>{t.description || catName(t.categoryId)}</td>
                    <td>
                      {t.type === "transfer" ? (
                        <div className="pill-group">
                          <span className="pill"><ArrowRightLeft size={12} /> {accName(t.accountId)} → {accName(t.toAccountId)}</span>
                          {t.categoryId && (
                            <span className="pill" style={{ borderColor: categoryById.get(t.categoryId)?.color || "var(--border)" }}>{catName(t.categoryId)}</span>
                          )}
                        </div>
                      ) : (
                        <span className="pill" style={{ borderColor: categoryById.get(t.categoryId)?.color || "var(--border)" }}>{catName(t.categoryId)}</span>
                      )}
                    </td>
                    <td className="muted">{accName(t.accountId)}</td>
                    <td className={`amount ${t.type === "income" ? "tone-teal" : t.type === "expense" ? "tone-rust" : ""}`}>
                      {t.type === "income" ? "+" : t.type === "expense" ? "−" : ""}{fmt(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
