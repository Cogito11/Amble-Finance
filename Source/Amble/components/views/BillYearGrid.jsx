import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, ChevronLeft, ChevronRight, Check, Repeat } from "lucide-react";
import { buildYearGrid, FREQUENCY_LABELS, hasBillAmount, yearCellState } from "../../state/planning";
import { fmt, fmtDate } from "../../utils/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GROUPS = [
  { id: "frequent", label: "Monthly or more often" },
  { id: "periodic", label: "Quarterly, yearly and one-time" },
];

const STATE_WORD = { paid: "done", overdue: "overdue", partial: "partly done", upcoming: "not done yet" };

// The year-at-a-glance view of Plan: the paper "bill tracker" sheet, built from the same bills as the calendar.
// One row per bill, one column per month. A filled check is done, a dashed box is still to do, red is overdue,
// and a dash means nothing is due that month (the sheet's hand-drawn X's - worked out from the bill's frequency).
// Clicking a cell checks or un-checks it, exactly like "Mark paid" / "Undo" on the calendar; a month with
// several occurrences (a weekly bill) opens a small list so each one can be checked on its own.
export function BillYearGrid({ bills, year, today, onYearChange, onMarkPaid, onUnmarkPaid, onEditBill, onAddBill }) {
  const grid = useMemo(() => buildYearGrid(bills, year, today), [bills, year, today]);
  const thisYear = Number(today.slice(0, 4));
  const currentMonth = year === thisYear ? Number(today.slice(5, 7)) - 1 : -1;

  // On a window too narrow for all twelve months, open scrolled so the current month is in view. (A ref callback
  // runs as soon as the table is on screen, before it is painted, and again if the year changes.)
  const scrollCurrentMonthIntoView = useCallback((wrap) => {
    if (!wrap || currentMonth < 0 || wrap.scrollWidth <= wrap.clientWidth) return;
    const header = wrap.querySelector("thead .bg-month-now");
    if (header) wrap.scrollLeft = Math.max(0, header.offsetLeft + header.offsetWidth + 16 - wrap.clientWidth);
  }, [year, currentMonth]); // eslint-disable-line react-hooks/exhaustive-deps -- re-run when the year changes

  // The open "several occurrences" list: which row and month, and where to draw it.
  const [popover, setPopover] = useState(null); // { seriesId, month, top, left }
  useEffect(() => {
    if (!popover) return undefined;
    const close = () => setPopover(null);
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    const onDown = (e) => { if (!e.target.closest || !e.target.closest(".bg-popover, .bg-cell-multi")) close(); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", close);
    };
  }, [popover]);
  useEffect(() => { setPopover(null); }, [year]);

  const toggle = (entry) => {
    if (entry.status === "paid") onUnmarkPaid(entry.bill.id, entry.dateKey);
    else onMarkPaid(entry.bill.id, entry.dateKey);
  };

  const popoverRow = popover ? grid.rows.find((r) => r.seriesId === popover.seriesId) : null;
  const popoverEntries = popoverRow ? popoverRow.cells[popover.month] : [];

  const renderCell = (row, month) => {
    const entries = row.cells[month];
    const state = yearCellState(entries);
    const isNow = month === currentMonth;
    if (state === "none") {
      return <td key={month} className={`bg-month ${isNow ? "bg-month-now" : ""}`}><span className="bg-none" aria-label="Nothing due">–</span></td>;
    }
    const word = row.bill.type === "income" ? "received" : "paid";
    if (entries.length === 1) {
      const entry = entries[0];
      const label = `${row.bill.name}, ${MONTHS[month]} ${year}, due ${fmtDate(entry.dateKey)}: ${state === "paid" ? word : STATE_WORD[state]}. ${state === "paid" ? "Click to undo" : `Click to mark ${word}`}`;
      return (
        <td key={month} className={`bg-month ${isNow ? "bg-month-now" : ""}`}>
          <button
            type="button"
            className={`bg-cell bg-cell-${state}`}
            title={label}
            aria-label={label}
            aria-pressed={state === "paid"}
            onClick={() => toggle(entry)}
          >
            {state === "paid" ? <Check size={15} strokeWidth={3} /> : state === "overdue" ? "!" : null}
          </button>
        </td>
      );
    }
    // Several occurrences in the month (weekly / every 2 weeks): show "done/total" and open a list.
    const done = entries.filter((e) => e.status === "paid").length;
    const label = `${row.bill.name}, ${MONTHS[month]} ${year}: ${done} of ${entries.length} ${word}. Click to choose`;
    return (
      <td key={month} className={`bg-month ${isNow ? "bg-month-now" : ""}`}>
        <button
          type="button"
          className={`bg-cell bg-cell-multi bg-cell-${state}`}
          title={label}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={!!popover && popover.seriesId === row.seriesId && popover.month === month}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPopover(popover && popover.seriesId === row.seriesId && popover.month === month ? null : { seriesId: row.seriesId, month, top: r.bottom + 6, left: Math.max(8, Math.min(r.left - 40, window.innerWidth - 220)) });
          }}
        >
          {state === "paid" ? <Check size={15} strokeWidth={3} /> : `${done}/${entries.length}`}
        </button>
      </td>
    );
  };

  const renderRow = (row) => (
    <tr key={row.seriesId} className="bg-row">
      <th scope="row" className="bg-due">{row.dueDay === null ? "" : row.dueDay}</th>
      <td className="bg-name">
        <button
          type="button"
          className="bg-name-btn"
          title={`Edit ${row.bill.name}`}
          onClick={() => onEditBill(row.bill, row.focusDate)}
        >
          <span className="bg-name-text">{row.bill.name}</span>
          {(row.bill.type === "income" || (row.bill.recurring && row.bill.frequency !== "monthly") || !row.bill.recurring) && (
            <span className="bg-name-sub muted">
              {row.bill.type === "income" ? "Income · " : ""}
              {row.bill.recurring ? <><Repeat size={10} /> {FREQUENCY_LABELS[row.bill.frequency] || row.bill.frequency}</> : "One-time"}
            </span>
          )}
        </button>
      </td>
      <td className={`bg-amt ${row.bill.type === "income" ? "tone-teal" : ""}`}>{hasBillAmount(row.bill) ? fmt(row.bill.amount) : "-"}</td>
      {MONTHS.map((_, m) => renderCell(row, m))}
    </tr>
  );

  return (
    <div className="card bill-grid-card">
      <div className="plan-cal-head bill-grid-head">
        <button className="icon-btn" onClick={() => onYearChange(year - 1)} aria-label="Previous year"><ChevronLeft size={18} /></button>
        <div className="plan-cal-title">{year}</div>
        <button className="icon-btn" onClick={() => onYearChange(year + 1)} aria-label="Next year"><ChevronRight size={18} /></button>
        {year !== thisYear && <button className="btn btn-ghost btn-sm" onClick={() => onYearChange(thisYear)}>This year</button>}
        <div className="plan-cal-actions">
          <button className="btn btn-primary btn-sm" onClick={onAddBill}><Plus size={14} /> Bill</button>
        </div>
      </div>

      {grid.rows.length === 0 ? (
        <div className="bg-empty">
          <p className="settings-desc">No bills in {year}. Add a bill and it appears here, one row per bill and one column per month.</p>
          <button className="btn btn-ghost btn-sm" onClick={onAddBill}><Plus size={14} /> Add Bill</button>
        </div>
      ) : (
        <>
          <div className="bg-wrap" ref={scrollCurrentMonthIntoView} onScroll={() => { if (popover) setPopover(null); }}>
            <table className="bill-grid">
              <thead>
                <tr>
                  <th className="bg-due" scope="col">Due</th>
                  <th className="bg-name" scope="col">Bill</th>
                  <th className="bg-amt" scope="col">Amount</th>
                  {MONTHS.map((m, i) => <th key={m} scope="col" className={`bg-month ${i === currentMonth ? "bg-month-now" : ""}`}>{m}</th>)}
                </tr>
              </thead>
              {GROUPS.map((group) => {
                const rows = grid.rows.filter((r) => r.group === group.id);
                if (rows.length === 0) return null;
                return (
                  <tbody key={group.id}>
                    <tr className="bg-group"><th colSpan={15} scope="colgroup"><span className="bg-group-label">{group.label}</span></th></tr>
                    {rows.map(renderRow)}
                  </tbody>
                );
              })}
              <tfoot>
                <tr>
                  <th className="bg-due" />
                  <th className="bg-name" scope="row">Done</th>
                  <td className="bg-amt" />
                  {grid.months.map((m, i) => (
                    <td key={i} className={`bg-month bg-total ${i === currentMonth ? "bg-month-now" : ""} ${m.total > 0 && m.done === m.total ? "tone-teal" : ""}`}>
                      {m.total > 0 ? `${m.done}/${m.total}` : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="plan-cal-legend muted bg-legend">
            <span><span className="bg-key bg-cell-paid"><Check size={10} strokeWidth={3} /></span> Done</span>
            <span><span className="bg-key bg-cell-upcoming" /> To do</span>
            <span><span className="bg-key bg-cell-overdue">!</span> Overdue</span>
            <span><span className="bg-none">–</span> Nothing due</span>
            <span>Click a box to check it off</span>
          </div>
        </>
      )}

      {popover && popoverRow && popoverEntries.length > 0 && (
        <div className="bg-popover card" role="dialog" aria-label={`${popoverRow.bill.name}, ${MONTHS[popover.month]}`} style={{ top: popover.top, left: popover.left }}>
          <div className="bg-popover-title">{popoverRow.bill.name} · {MONTHS[popover.month]}</div>
          {popoverEntries.map((entry) => (
            <button
              key={entry.dateKey}
              type="button"
              className={`bg-popover-row ${entry.status === "paid" ? "is-done" : ""}`}
              aria-pressed={entry.status === "paid"}
              onClick={() => toggle(entry)}
            >
              <span className={`bg-cell bg-cell-${entry.status}`}>{entry.status === "paid" ? <Check size={15} strokeWidth={3} /> : entry.status === "overdue" ? "!" : null}</span>
              <span>{fmtDate(entry.dateKey)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
