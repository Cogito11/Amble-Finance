import { useState } from "react";
import { Plus, X, GripVertical } from "lucide-react";
import { useDragReorder } from "../../hooks/useDragReorder";
import { blurOnWheel, uid } from "../../utils/misc";

// Editable list of line items (name, amount and optionally a date), with drag-to-reorder. Used to itemize a
// general category and a transaction. Pressing Enter in a row adds the next one, so a long receipt can be
// typed without reaching for the mouse. `summary` is shown to the right of the add button.
export function LineItemsEditor({ items, onChange, withDate = false, namePlaceholder, addLabel, removeLabel, summary }) {
  // The row that should take the cursor when it appears: one just added, or the single blank row a new list starts with.
  const [focusId, setFocusId] = useState(() => (items.length === 1 && !items[0].name && items[0].amount === "" ? items[0].id : null));

  const add = () => {
    const id = uid();
    onChange([...items, { id, name: "", amount: "", ...(withDate ? { date: "" } : {}) }]);
    setFocusId(id);
  };
  const update = (id, patch) => onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const remove = (id) => onChange(items.filter((it) => it.id !== id));
  const drag = useDragReorder((draggedId, targetId) => {
    const from = items.findIndex((it) => it.id === draggedId);
    const to = items.findIndex((it) => it.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  });
  const addOnEnter = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };

  return (
    <div className="budget-items line-items">
      {items.map((it) => (
        <div
          key={it.id}
          className={`budget-item-row ${drag.dragging(it.id) ? "budget-item-row-dragging" : ""} ${drag.dropTarget(it.id) ? "budget-item-row-drop-target" : ""}`}
          {...drag.rowProps(it.id)}
        >
          <GripVertical size={14} className="budget-item-grip" aria-hidden="true" />
          <input className="input line-item-name" placeholder={namePlaceholder} aria-label="Item name" autoFocus={it.id === focusId} value={it.name} onChange={(e) => update(it.id, { name: e.target.value })} onKeyDown={addOnEnter} />
          {withDate && (
            <input type="date" className="input mono budget-item-date" title="Date (optional)" aria-label="Item date" value={it.date || ""} onChange={(e) => update(it.id, { date: e.target.value })} />
          )}
          <input type="number" min="0" step="0.01" className="input mono budget-item-amount" placeholder="0.00" aria-label="Item amount" value={it.amount} onChange={(e) => update(it.id, { amount: e.target.value })} onKeyDown={addOnEnter} onWheel={blurOnWheel} />
          <button type="button" className="icon-btn" onClick={() => remove(it.id)} aria-label={removeLabel}><X size={14} /></button>
        </div>
      ))}
      <div className="budget-items-footer">
        <button type="button" className="btn btn-ghost btn-sm" onClick={add}><Plus size={13} /> {addLabel}</button>
        {summary}
      </div>
    </div>
  );
}
