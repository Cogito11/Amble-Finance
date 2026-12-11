import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { rankLinkCandidates } from "../../state/planning";
import { fmt, fmtDate, fmtPlain } from "../../utils/format";

const SUGGESTION_COUNT = 6;
const PAGE_SIZE = 50;
const LOAD_AHEAD_PX = 160; // start loading the next batch when the list is this close to its end

// The "Link a transaction" picker for a bill occurrence, shared by the Plan calendar, the Plan lists and the bill
// window (it replaced a drop-down that offered only the 6 transactions nearest in date).
//
// It opens with the best suggestions - transactions in the bill's account, going the same way, that match its
// amount and are close to its date come first. "Show all" opens every transaction that isn't already linked to a
// bill, with a search box, so a payment that was recorded in another account, as a transfer, or a few weeks late
// can always be found. Choosing one calls onLink(transactionId); "Create a new transaction" calls onCreate().
export function TransactionLinkPanel({ bill, dateKey, transactions, bills, accounts, onLink, onCreate, onClose }) {
  const ranked = useMemo(() => rankLinkCandidates(transactions, bills, bill, dateKey), [transactions, bills, bill, dateKey]);
  const accountName = useMemo(() => {
    const names = new Map((accounts || []).map((a) => [a.id, a.name]));
    return (id) => names.get(id) || "Unknown account";
  }, [accounts]);

  const [expanded, setExpanded] = useState(ranked.suggested.length === 0);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const searchRef = useRef(null);
  const rootRef = useRef(null);
  const listRef = useRef(null);

  // When it opens lower down the page than the visible area, bring it into view.
  useEffect(() => { if (rootRef.current && rootRef.current.scrollIntoView) rootRef.current.scrollIntoView({ block: "nearest" }); }, []);

  // Escape closes just this panel (not the window it sits in).
  useEffect(() => {
    if (!onClose) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  useEffect(() => { if (expanded && searchRef.current) searchRef.current.focus(); }, [expanded]);

  // The searchable text of each transaction is only built once the person starts searching.
  const haystacks = useMemo(() => (query.trim() ? ranked.all.map(({ t }) => `${t.description || ""} ${accountName(t.accountId)} ${t.type} ${t.date} ${fmtDate(t.date)} ${Number(t.amount).toFixed(2)} ${fmtPlain(t.amount)}`.toLowerCase()) : null), [ranked, query, accountName]);
  const matches = useMemo(() => {
    if (!haystacks) return ranked.all;
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return ranked.all.filter((_, i) => words.every((w) => haystacks[i].includes(w)));
  }, [ranked, haystacks, query]);

  const shown = expanded ? matches.slice(0, limit) : ranked.suggested.slice(0, SUGGESTION_COUNT);

  // The full list loads in as it is scrolled, 50 at a time, like the Transactions page, instead of ending in a
  // "Show more" button. If a batch doesn't fill the box (so there is nothing to scroll yet) the next one follows.
  const hasMore = expanded && matches.length > limit;
  const loadMore = () => setLimit((n) => n + PAGE_SIZE);
  const onListScroll = (e) => {
    const el = e.currentTarget;
    if (hasMore && el.scrollHeight - el.scrollTop - el.clientHeight < LOAD_AHEAD_PX) loadMore();
  };
  useEffect(() => {
    const el = listRef.current;
    if (hasMore && el && el.scrollHeight - el.clientHeight < LOAD_AHEAD_PX) setLimit((n) => n + PAGE_SIZE);
  }, [hasMore, limit, expanded]);
  const moreCount = Math.max(0, ranked.all.length - SUGGESTION_COUNT);

  const renderRow = ({ t, exact }) => {
    const sameAccount = t.accountId === bill.accountId;
    const sub = t.type === "transfer"
      ? `Transfer · ${accountName(t.accountId)} → ${accountName(t.toAccountId)}`
      : (!sameAccount ? accountName(t.accountId) : (t.type !== bill.type ? t.type : ""));
    return (
      <button key={t.id} type="button" className="link-row" onClick={() => onLink(t.id)}>
        <span className="link-row-date">{fmtDate(t.date)}</span>
        <span className="link-row-main">
          <span className="link-row-desc">{t.description || "—"}</span>
          {sub && <span className="link-row-sub muted">{sub}</span>}
        </span>
        <span className="link-row-amount">
          {exact && <span className="link-row-badge">Same amount</span>}
          {fmt(t.amount)}
        </span>
      </button>
    );
  };

  return (
    <div className="link-panel" ref={rootRef} onClick={(e) => e.stopPropagation()}>
      <div className="link-panel-head">
        <span className="link-panel-title">{expanded ? "All transactions" : "Suggested matches"}</span>
        {onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={15} /></button>}
      </div>

      {expanded && (
        <input
          ref={searchRef}
          type="search"
          className="input link-panel-search"
          placeholder="Search by name, amount, date or account"
          aria-label="Search transactions"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE); }}
        />
      )}

      <div ref={listRef} onScroll={onListScroll} className={`link-panel-list ${expanded ? "link-panel-list-scroll" : ""}`}>
        {shown.map(renderRow)}
        {shown.length === 0 && (
          <div className="link-panel-empty muted">
            {expanded && query.trim() ? "No transactions match your search." : `No unlinked transactions in ${accountName(bill.accountId)} look like a match.`}
          </div>
        )}
      </div>

      <div className="link-panel-foot">
        {!expanded && moreCount > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExpanded(true)}>
            Show all {ranked.all.length} transactions
          </button>
        )}
        {expanded && ranked.suggested.length > 0 && !query.trim() && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setExpanded(false); setQuery(""); setLimit(PAGE_SIZE); }}>
            Back to suggestions
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCreate}><Plus size={13} /> Create a new transaction for this</button>
      </div>
      {expanded && <div className="link-panel-note muted">Transactions already linked to a bill aren't listed.</div>}
    </div>
  );
}
