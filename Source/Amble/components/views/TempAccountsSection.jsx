import React, { useState } from "react";
import { Plus, Layers } from "lucide-react";
import { TEMP_ACCOUNT_ICONS, TEMP_ACCOUNT_LABELS, TEMP_DIRECTION_TONES } from "../../constants";
import { sortedTempAccounts, tempDateStatus, tempDirection, tempProgressInfo, tempTotals } from "../../state/tempAccounts";
import { todayStr } from "../../utils/dates";
import { fmt, fmtDate } from "../../utils/format";
import { useDragReorder } from "../../hooks/useDragReorder";

// The totals strip: one tile for each kind of money that has something in it.
const SUMMARY_TILES = [
  { key: "owed", label: "Owed to you", note: (n) => `${n} open` },
  { key: "owe", label: "You owe", note: (n) => `${n} open` },
  { key: "hold", label: "Cards & credits", note: (n) => `${n} open` },
];

function TempCard({ item, today, drag }) {
  const Icon = TEMP_ACCOUNT_ICONS[item.type] || TEMP_ACCOUNT_ICONS.other;
  const direction = tempDirection(item);
  const tone = TEMP_DIRECTION_TONES[direction];
  const progress = tempProgressInfo(item);
  const status = tempDateStatus(item, today, fmtDate);
  const empty = Number(item.amount) === 0;
  return (
    <>
      <div className="acc-top">
        <div className="acc-icon" style={{ color: `var(--${tone})` }}><Icon size={20} /></div>
        {item.settled
          ? <span className="pill tmp-pill-settled">Settled</span>
          : <span className="pill">{TEMP_ACCOUNT_LABELS[item.type]}</span>}
      </div>
      <div className="acc-name">{item.name}</div>
      <div className="acc-type">
        {direction === "owed" ? "from " : direction === "owe" ? "to " : ""}{item.who || (direction === "hold" ? "No store set" : "No one set")}
      </div>
      <div className={`acc-balance tone-${empty || item.settled ? "muted-amount" : tone}`}>{fmt(item.amount)}</div>
      {progress && (
        <div className="tmp-progress" title={`${fmt(progress.amount)} of ${fmt(progress.of)} ${progress.word}`}>
          <div className="tmp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)} aria-label={`${item.name} progress`}>
            <div className="tmp-bar-fill" style={{ width: `${progress.fraction * 100}%`, background: `var(--${tone})` }} />
          </div>
          <div className="tmp-progress-text muted">{fmt(progress.amount)} of {fmt(progress.of)} {progress.word}</div>
        </div>
      )}
      {status && <div className={`tmp-date tmp-date-${status.tone}`}>{status.text}</div>}
    </>
  );
}

export function TempAccountsSection({ tempAccounts, onAdd, onEdit, onReorder }) {
  const [showSettled, setShowSettled] = useState(false);
  const drag = useDragReorder(onReorder);
  const today = todayStr();

  const sorted = sortedTempAccounts(tempAccounts);
  const open = sorted.filter((t) => !t.settled);
  const settled = sorted.filter((t) => t.settled);
  const totals = tempTotals(tempAccounts);
  const tiles = SUMMARY_TILES.filter((tile) => totals.counts[tile.key] > 0);

  const clickProps = (item) => ({
    role: "button",
    tabIndex: 0,
    onClick: () => onEdit(item),
    onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onEdit(item); } },
  });

  return (
    <section className="tmp-section" aria-labelledby="tmp-title">
      <div className="tmp-head">
        <div>
          <h3 id="tmp-title" className="tmp-title">Temporary accounts</h3>
          <p className="tmp-desc muted">Gift cards, IOUs and anything else worth keeping an eye on. They're tracked separately, so they don't count toward your net worth or balances.</p>
        </div>
        <div className="tmp-head-actions">
          {settled.length > 0 && (
            <button className="btn btn-ghost btn-sm" aria-pressed={showSettled} onClick={() => setShowSettled((v) => !v)}>
              {showSettled ? "Hide" : "Show"} settled ({settled.length})
            </button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={onAdd}><Plus size={14} /> Add</button>
        </div>
      </div>

      {tiles.length > 0 && (
        <div className="tmp-summary">
          {tiles.map((tile) => (
            <div key={tile.key} className="tmp-tile">
              <div className="tmp-tile-label">{tile.label}</div>
              <div className={`tmp-tile-value tone-${TEMP_DIRECTION_TONES[tile.key]}`}>{fmt(totals[tile.key])}</div>
              <div className="tmp-tile-note muted">{tile.note(totals.counts[tile.key])}</div>
            </div>
          ))}
        </div>
      )}

      <div className="acc-grid">
        {open.map((item) => (
          <div
            key={item.id}
            className={`acc-card tmp-card ${drag.dragging(item.id) ? "acc-card-dragging" : ""} ${drag.dropTarget(item.id) ? "acc-card-drop-target" : ""}`}
            {...clickProps(item)}
            {...drag.rowProps(item.id)}
          >
            <TempCard item={item} today={today} />
          </div>
        ))}
        {showSettled && settled.map((item) => (
          <div key={item.id} className="acc-card tmp-card tmp-card-settled" {...clickProps(item)}>
            <TempCard item={item} today={today} />
          </div>
        ))}
        <button className="acc-card acc-add" onClick={onAdd}>
          <Plus size={22} />
          <span>{open.length === 0 && settled.length === 0 ? "Add a temporary account" : "Add temporary account"}</span>
        </button>
      </div>
      {open.length === 0 && settled.length === 0 && (
        <p className="tmp-empty muted"><Layers size={14} /> Try a gift card you haven't used up, money a friend owes you, or something you need to pay back.</p>
      )}
    </section>
  );
}
