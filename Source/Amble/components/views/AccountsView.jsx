import React from "react";
import {
  Wallet, Plus, Archive
} from "lucide-react";
import { EmptyState } from "../common/EmptyState";
import { ACCOUNT_ICONS, ACCOUNT_LABELS } from "../../constants";
import { isDebtAccount, sortedAccountsList } from "../../state/accounts";
import { fmt } from "../../utils/format";
import { useDragReorder } from "../../hooks/useDragReorder";
import { TempAccountsSection } from "./TempAccountsSection";

export function AccountsView({ accounts, balances, onAdd, onEdit, onReorder, onViewClosed, tempAccounts = [], onAddTemp, onEditTemp, onReorderTemp }) {
  // Tracks which account card is being dragged, so the card under the cursor can be highlighted as a drop target.
  const drag = useDragReorder(onReorder);

  // The temporary accounts sit below the real ones, and are there even before the first real account exists.
  const tempSection = <TempAccountsSection tempAccounts={tempAccounts} onAdd={onAddTemp} onEdit={onEditTemp} onReorder={onReorderTemp} />;

  if (accounts.length === 0) {
    return (
      <div className="acc-view">
        <EmptyState icon={Wallet} title="No accounts yet" message="Add a cash, bank, asset, credit card, or loan account to begin tracking balances." actionLabel="Add account" onAction={onAdd} />
        {tempSection}
      </div>
    );
  }

  // Closed accounts stay in state (so transactions tied to them still resolve
  // a name and balance) but are hidden from the active grid and can't be
  // picked for new transactions - see ClosedAccountsModal for reopening them.
  const openAccounts = accounts.filter((a) => !a.closed);
  const sorted = sortedAccountsList(openAccounts);

  return (
    <div className="acc-view">
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
        <button className="btn btn-ghost btn-sm" onClick={onViewClosed}>
          <Archive size={14} /> Closed Accounts
        </button>
      </div>
      <div className="acc-grid">
        {sorted.map((a) => {
          const Icon = ACCOUNT_ICONS[a.type];
          const bal = balances[a.id];
          const isDebt = isDebtAccount(a);
          return (
            <div
              key={a.id}
              className={`acc-card ${drag.dragging(a.id) ? "acc-card-dragging" : ""} ${drag.dropTarget(a.id) ? "acc-card-drop-target" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => onEdit(a)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onEdit(a); } }}
              {...drag.rowProps(a.id)}
            >
              <div className="acc-top">
                <div className="acc-icon" style={{ color: `var(--${isDebt ? "rust" : a.type === "savings" ? "brass" : "teal"})` }}><Icon size={20} /></div>
              </div>
              <div className="acc-name">{a.name}</div>
              <div className="acc-type">{ACCOUNT_LABELS[a.type]}{a.institution ? ` · ${a.institution}` : ""}</div>
              <div className={`acc-balance ${isDebt ? "tone-rust" : bal < 0 ? "tone-rust" : "tone-brass"}`}>
                {isDebt ? fmt(Math.max(0, -bal)) : fmt(bal)}
              </div>
              {(isDebt || a.interestRate != null) && (
                <div className="acc-sub muted">
                  {[isDebt ? "amount owed" : null, a.interestRate != null ? `${a.interestRate}% ${isDebt ? "APR" : "APY"}` : null].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
          );
        })}
        <button className="acc-card acc-add" onClick={onAdd}>
          <Plus size={22} />
          <span>Add account</span>
        </button>
      </div>
      {tempSection}
    </div>
  );
}
