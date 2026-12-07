import React from "react";
import { Modal } from "../common/Modal";
import { WidgetToggleList } from "../common/WidgetToggleList";

/* ---------------------------------- dashboard customize modal ---------------------------------- */
export function WidgetSettingsModal({ widgets, onToggle, onClose }) {
  return (
    <Modal title="Customize dashboard" onClose={onClose}>
      <div className="modal-body">
        <p className="settings-desc">Choose which widgets appear on your dashboard. Hidden widgets keep their data so nothing is deleted.</p>
        <WidgetToggleList widgets={widgets} onToggle={onToggle} />
      </div>
      <div className="modal-footer" style={{ justifyContent: "flex-end" }}>
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
