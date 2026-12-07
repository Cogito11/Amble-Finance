import { fmt } from "../../utils/format";

// The "spent vs. budgeted" bar with its 0-100% scale and the Budgeted / Spent / Remaining / % Spent row.
// It used to be pasted into both the Dashboard and the Status page; `progress` comes from budgetProgress()
// in state/categories.js, which also decides the colors.
export function BudgetProgress({ progress }) {
  const { budgeted, spent, remaining, pct, tone } = progress;
  return (
    <>
      <div className="dash-budget-bar-track">
        <div className="dash-budget-bar-fill" style={{ width: `${Math.min(pct, 1) * 100}%`, background: `var(--${tone})` }} />
        <div className="dash-budget-bar-ticks">
          <span className="dash-budget-bar-tick" style={{ left: "25%" }} />
          <span className="dash-budget-bar-tick" style={{ left: "50%" }} />
          <span className="dash-budget-bar-tick" style={{ left: "75%" }} />
        </div>
      </div>
      <div className="dash-budget-bar-scale">
        <span>0%</span>
        <span>25%</span>
        <span>50%</span>
        <span>75%</span>
        <span>100%</span>
      </div>
      <div className="budget-summary-bar">
        <div>
          <span className="muted">Budgeted</span>
          <strong>{fmt(budgeted)}</strong>
        </div>
        <div>
          <span className="muted">Spent</span>
          <strong>{fmt(spent)}</strong>
        </div>
        <div>
          <span className="muted">Remaining</span>
          <strong className={remaining < 0 ? "tone-rust" : "tone-teal"}>{fmt(remaining)}</strong>
        </div>
        <div className="budget-summary-pct">
          <span className="muted">% Spent</span>
          <strong className={`tone-${tone}`}>{Math.round(pct * 100)}%</strong>
        </div>
      </div>
    </>
  );
}
