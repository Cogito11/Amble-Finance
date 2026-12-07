import React from "react";
import { Modal } from "../common/Modal";
import { SortableToggleList } from "../common/SortableToggleList";

/* ---------------------------------- status page settings modal ---------------------------------- */
export function StatusSettingsModal({ sections, visible, onToggle, onReorder, onClose }) {
  return (
    <Modal title="Customize status page" onClose={onClose}>
      <div className="modal-body">
        <p className="settings-desc">Choose which sections appear on the Status page and drag them into your preferred order.</p>
        <SortableToggleList sections={sections} visible={visible} onToggle={onToggle} onReorder={onReorder} withDescriptions />
      </div>
      <div className="modal-footer" style={{ justifyContent: "flex-end" }}>
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
