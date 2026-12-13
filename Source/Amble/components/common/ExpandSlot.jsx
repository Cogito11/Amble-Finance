import { ChevronRight } from "lucide-react";

// The fixed-width column in front of a name that holds the expand arrow. Rows that can't be expanded still render
// the (empty) slot, so every name in a list lines up whether or not it has line items.
// Pass `onToggle` when the arrow is its own button; leave it out when the whole row is what toggles.
export function ExpandSlot({ expandable = false, expanded = false, onToggle, label }) {
  if (!expandable) return <span className="expand-slot" aria-hidden="true" />;
  const arrow = <ChevronRight size={13} className={`budget-cat-chevron${expanded ? " expanded" : ""}`} />;
  if (!onToggle) return <span className="expand-slot">{arrow}</span>;
  return (
    <button
      type="button"
      className="expand-slot expand-btn"
      aria-expanded={expanded}
      aria-label={label}
      title={label}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
    >
      {arrow}
    </button>
  );
}
