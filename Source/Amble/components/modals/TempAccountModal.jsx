import React, { useState } from "react";
import { Trash2, CheckCheck, RotateCcw, Plus, X } from "lucide-react";
import { Modal } from "../common/Modal";
import { FormHint } from "../common/FormHint";
import { TEMP_ACCOUNT_ICONS, TEMP_ACCOUNT_LABELS } from "../../constants";
import { checkTempAccountForm, checkUsageEntry } from "../../state/inputs";
import { TEMP_COPY, TEMP_TYPES, resolveOriginal, sortedUsage } from "../../state/tempAccounts";
import { todayStr } from "../../utils/dates";
import { blurOnWheel, uid } from "../../utils/misc";
import { roundMoney } from "../../utils/money";
import { fmt, fmtDate } from "../../utils/format";

export function TempAccountModal({ initial, onSave, onClose, onDelete, onToggleSettled }) {
  const isEdit = !!initial.id;
  const settled = !!initial.settled;
  const [type, setType] = useState(initial.type || "giftcard");
  const [name, setName] = useState(initial.name || "");
  const [who, setWho] = useState(initial.who || "");
  const [amount, setAmount] = useState(initial.amount ?? "");
  const [originalInput, setOriginalInput] = useState(initial.id ? (initial.originalAmount ?? "") : "");
  const [dueDate, setDueDate] = useState(initial.dueDate || "");
  const [notes, setNotes] = useState(initial.notes || "");
  // Every purchase or payment so far. Adding or removing one here changes the amount above; Save keeps it.
  const [usage, setUsage] = useState(initial.usage || []);
  const [usageAmount, setUsageAmount] = useState("");
  const [usageDate, setUsageDate] = useState(todayStr());
  const copy = TEMP_COPY[type];

  const check = checkTempAccountForm({ name, amount, originalInput, dueDate });
  const canSave = check.valid;
  const left = check.valid ? check.amount : 0;
  const entry = checkUsageEntry({ amount: usageAmount, date: usageDate, left });
  const overLeft = String(usageAmount).trim() !== "" && entry.hint;
  const willSettle = isEdit && !settled && (initial.amount || 0) > 0 && check.valid && check.amount === 0;

  const addUsage = () => {
    if (!entry.valid) return;
    // Keep the original so the progress bar shows how much has been used.
    if (String(originalInput).trim() === "") setOriginalInput(String(left));
    setUsage((list) => [...list, { id: uid(), amount: entry.amount, date: usageDate }]);
    setAmount(String(Math.max(0, roundMoney(left - entry.amount))));
    setUsageAmount("");
  };

  // Taking an entry out puts its amount back (it was logged by mistake).
  const removeUsage = (id) => {
    const gone = usage.find((u) => u.id === id);
    if (!gone) return;
    setUsage((list) => list.filter((u) => u.id !== id));
    if (check.valid) setAmount(String(roundMoney(left + gone.amount)));
  };

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: initial.id || uid(),
      name: name.trim(),
      type,
      who: who.trim(),
      amount: check.amount,
      originalAmount: resolveOriginal(check.amount, check.original),
      usage,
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
          <>
            <div className="form-group">
              <label>{copy.usageTitle}</label>
              {usage.length === 0 ? (
                <div className="tmp-usage-empty muted">{copy.usageEmpty}</div>
              ) : (
                <ul className="tmp-usage-list" aria-label={copy.usageTitle}>
                  {sortedUsage(usage).map((u) => (
                    <li key={u.id} className="tmp-usage-row">
                      <span className="tmp-usage-date muted">{u.date ? fmtDate(u.date) : "No date"}</span>
                      <span className="tmp-usage-amount mono">−{fmt(u.amount)}</span>
                      <button type="button" className="icon-btn" aria-label={`Remove ${fmt(u.amount)} from ${u.date ? fmtDate(u.date) : "no date"}`} onClick={() => removeUsage(u.id)}><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="form-group">
              <label>{copy.addLabel}</label>
              <div className="tmp-usage-add">
                <input type="number" min="0" step="0.01" className="input mono" placeholder="0.00" aria-label={`${copy.addLabel} amount`} value={usageAmount}
                  onChange={(e) => setUsageAmount(e.target.value)} onWheel={blurOnWheel}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addUsage(); } }} />
                <input type="date" className="input" aria-label={`${copy.addLabel} date`} value={usageDate} onChange={(e) => setUsageDate(e.target.value)} />
                <button type="button" className="btn btn-ghost" disabled={!entry.valid} onClick={addUsage}><Plus size={14} /> {copy.addButton}</button>
              </div>
              {overLeft ? <div className="tool-note tone-rust">{entry.hint}</div> : <div className="tool-note">Takes it off the amount above. Press Save to keep it.</div>}
            </div>
          </>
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
