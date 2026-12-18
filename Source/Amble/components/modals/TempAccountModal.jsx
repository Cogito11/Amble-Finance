import React, { useState } from "react";
import { Trash2, CheckCheck, RotateCcw, Minus } from "lucide-react";
import { Modal } from "../common/Modal";
import { FormHint } from "../common/FormHint";
import { TEMP_ACCOUNT_ICONS, TEMP_ACCOUNT_LABELS } from "../../constants";
import { checkTempAccountForm, parseSubtraction } from "../../state/inputs";
import { TEMP_COPY, TEMP_TYPES, resolveOriginal } from "../../state/tempAccounts";
import { blurOnWheel, uid } from "../../utils/misc";
import { roundMoney } from "../../utils/money";
import { fmt } from "../../utils/format";

// Choices for an "Other" record, which has no built-in direction.
const DIRECTION_CHOICES = [
  { value: "hold", label: "Money I have" },
  { value: "owed", label: "Money owed to me" },
  { value: "owe", label: "Money I owe" },
];

export function TempAccountModal({ initial, onSave, onClose, onDelete, onToggleSettled }) {
  const isEdit = !!initial.id;
  const settled = !!initial.settled;
  const [type, setType] = useState(initial.type || "giftcard");
  const [direction, setDirection] = useState(initial.direction || "hold");
  const [name, setName] = useState(initial.name || "");
  const [who, setWho] = useState(initial.who || "");
  const [amount, setAmount] = useState(initial.amount ?? "");
  const [originalInput, setOriginalInput] = useState(initial.id ? (initial.originalAmount ?? "") : "");
  const [dueDate, setDueDate] = useState(initial.dueDate || "");
  const [notes, setNotes] = useState(initial.notes || "");
  const [subtract, setSubtract] = useState("");
  const copy = TEMP_COPY[type];

  const check = checkTempAccountForm({ name, amount, originalInput, dueDate });
  const canSave = check.valid;
  const subtractValue = parseSubtraction(subtract);
  const willSettle = isEdit && !settled && (initial.amount || 0) > 0 && check.valid && check.amount === 0;

  // Takes a payment (or a purchase) off what is left, right in the form. Nothing is saved until Save is pressed.
  const applySubtract = () => {
    if (subtractValue === null) return;
    const current = check.amount ?? 0;
    // Keep the original so the progress bar shows how much has been used.
    if (String(originalInput).trim() === "" && check.valid) setOriginalInput(String(current));
    setAmount(String(Math.max(0, roundMoney(current - subtractValue))));
    setSubtract("");
  };

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: initial.id || uid(),
      name: name.trim(),
      type,
      ...(type === "other" ? { direction } : {}),
      who: who.trim(),
      amount: check.amount,
      originalAmount: resolveOriginal(check.amount, check.original),
      dueDate: dueDate || null,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      settled,
      order: typeof initial.order === "number" ? initial.order : undefined,
      dateCreated: initial.dateCreated || new Date().toISOString(),
    });
  };

  return (
    <Modal title={isEdit ? (settled ? "Settled item" : "Edit temporary account") : "Add temporary account"} onClose={onClose}>
      <div className="modal-body">
        {settled && (
          <div className="tool-note">This one is settled, so it's tucked away from your main list. Reopen it below to bring it back.</div>
        )}
        <div className="form-group">
          <label>What kind is it?</label>
          <div className="seg" role="group" aria-label="Kind of temporary account">
            {TEMP_TYPES.map((t) => {
              const Icon = TEMP_ACCOUNT_ICONS[t];
              return (
                <button key={t} type="button" className={`seg-btn tmp-type-btn ${type === t ? "active" : ""}`} onClick={() => setType(t)}>
                  <Icon size={14} /> {TEMP_ACCOUNT_LABELS[t]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="form-group">
          <label>Name</label>
          <input className="input" placeholder={copy.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="form-group">
          <label>{copy.whoLabel} <span className="muted">· optional</span></label>
          <input className="input" placeholder={copy.whoPlaceholder} value={who} onChange={(e) => setWho(e.target.value)} />
        </div>
        {type === "other" && (
          <div className="form-group">
            <label>This is</label>
            <div className="seg" role="group" aria-label="Which way the money runs">
              {DIRECTION_CHOICES.map((d) => (
                <button key={d.value} type="button" className={`seg-btn tmp-type-btn ${direction === d.value ? "active" : ""}`} onClick={() => setDirection(d.value)}>{d.label}</button>
              ))}
            </div>
          </div>
        )}
        <div className="form-row">
          <div className="form-group">
            <label>{copy.amountLabel}</label>
            <input type="number" min="0" step="0.01" className="input mono" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} onWheel={blurOnWheel} />
          </div>
          <div className="form-group">
            <label>{copy.dateLabel} <span className="muted">· optional</span></label>
            <input type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
        {isEdit && (
          <div className="form-group">
            <label>{copy.recordLabel}</label>
            <div className="tmp-subtract">
              <input type="number" min="0" step="0.01" className="input mono" placeholder="0.00" aria-label={copy.recordLabel} value={subtract} onChange={(e) => setSubtract(e.target.value)} onWheel={blurOnWheel}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applySubtract(); } }} />
              <button type="button" className="btn btn-ghost" disabled={subtractValue === null || !check.valid} onClick={applySubtract}><Minus size={14} /> {copy.recordButton}</button>
            </div>
            <div className="tool-note">Takes it off the amount above. Press Save to keep it.</div>
          </div>
        )}
        <div className="form-group">
          <label>Original amount <span className="muted">· optional</span></label>
          <input type="number" min="0" step="0.01" className="input mono" placeholder={check.valid ? String(check.amount) : "0.00"} value={originalInput} onChange={(e) => setOriginalInput(e.target.value)} onWheel={blurOnWheel} />
          <div className="tool-note">What it started at, for the progress bar. Blank uses the amount above.</div>
        </div>
        <div className="form-group">
          <label>Notes <span className="muted">· optional</span></label>
          <textarea className="input" rows={2} placeholder="Card number, PIN, what it was for..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {willSettle && (
          <div className="tool-note">The amount is {fmt(0)}, so this will be marked as settled when you save.</div>
        )}
        {isEdit && (
          <button type="button" className="btn btn-ghost acc-action-btn" onClick={() => onToggleSettled(initial.id)}>
            {settled ? <><RotateCcw size={14} /> Reopen</> : <><CheckCheck size={14} /> {copy.settleLabel}</>}
          </button>
        )}
        <FormHint check={check} />
      </div>
      <div className="modal-footer">
        {isEdit ? <button className="btn btn-ghost tone-rust" onClick={() => onDelete(initial.id)}><Trash2 size={14} /> Delete</button> : <span />}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!canSave} onClick={submit}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
