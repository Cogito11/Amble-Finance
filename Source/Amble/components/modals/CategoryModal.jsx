import React, { useState } from "react";
import {
  Trash2
} from "lucide-react";
import { Modal } from "../common/Modal";
import { FormHint } from "../common/FormHint";
import { LineItemsEditor } from "../common/LineItemsEditor";
import { checkCategoryForm, lineItemsTotal } from "../../state/inputs";
import { ColorSwatchButton } from "../common/ColorSwatchButton";
import { nextCategoryColor } from "../../state/categories";
import { fmt } from "../../utils/format";
import { blurOnWheel, uid } from "../../utils/misc";

export function CategoryModal({ initial, categories, onSave, onClose, onDelete }) {
  const isEdit = !!initial.id;
  const [name, setName] = useState(initial.name || "");
  const [type, setType] = useState(initial.type || "expense");
  const [limit, setLimit] = useState(initial.limit ?? "");
  const [color, setColor] = useState(initial.color || nextCategoryColor(categories, initial.name || ""));

  // An itemized category's items are its sub-categories.
  const [savedItems] = useState(() => (isEdit ? categories.filter((c) => c.parentCategoryId === initial.id) : []));
  const [mode, setMode] = useState(savedItems.length ? "items" : "bulk");
  const [items, setItems] = useState(() => savedItems.map((c) => ({ id: c.id, name: c.name, amount: c.limit, date: c.date || "" })));
  const itemized = type === "expense" && mode === "items";
  const removingItems = savedItems.some((c) => !itemized || !items.some((it) => it.id === c.id));

  const check = checkCategoryForm({ name, type, limit, mode, items });
  const canSave = check.valid;

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: initial.id || uid(),
      name: name.trim(),
      type,
      limit: check.limit,
      color,
      planId: initial.planId ?? null,
    }, check.items);
  };

  return (
    <Modal title={isEdit ? "Edit category" : "Add category"} onClose={onClose} wide={itemized}>
      <div className="modal-body">
        <div className="form-group">
          <label>Category name</label>
          <div className="input-with-swatch">
            <ColorSwatchButton color={color} onChange={setColor} label="Category color" />
            <input className="input" placeholder="e.g. Pet Care" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label>Type</label>
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        {type === "expense" && (
          <div className="form-group">
            <label>Budget type</label>
            <div className="seg">
              <button type="button" className={`seg-btn ${!itemized ? "active" : ""}`} onClick={() => setMode("bulk")}>Bulk</button>
              <button type="button" className={`seg-btn ${itemized ? "active" : ""}`} onClick={() => setMode("items")}>Itemized</button>
            </div>
          </div>
        )}
        {type === "expense" && !itemized && (
          <div className="form-group">
            <label>Monthly budget limit</label>
            <input type="number" min="0" step="1" className="input mono" placeholder="0.00" value={limit} onChange={(e) => setLimit(e.target.value)} onWheel={blurOnWheel} />
          </div>
        )}
        {itemized && (
          <div className="form-group">
            <label>Expenses</label>
            <LineItemsEditor
              items={items}
              onChange={setItems}
              withDate
              namePlaceholder="Expense (e.g. Netflix)"
              addLabel="Add expense"
              removeLabel="Remove expense item"
              summary={<div className="budget-cat-subtotal muted">Monthly budget limit: {fmt(check.valid ? check.limit : lineItemsTotal(items))}</div>}
            />
          </div>
        )}
        {removingItems && (
          <p className="settings-desc">Transactions filed under a removed expense will move to {name.trim() || "this category"}.</p>
        )}
        <FormHint check={check} />
      </div>
      <div className="modal-footer">
        {isEdit ? <button className="btn btn-ghost tone-rust" onClick={() => onDelete(initial.id)}><Trash2 size={14} /> Delete</button> : <span />}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!canSave} onClick={submit}>Save category</button>
        </div>
      </div>
    </Modal>
  );
}
