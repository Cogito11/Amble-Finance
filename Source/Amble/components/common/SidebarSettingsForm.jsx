import React from "react";
import { SortableToggleList } from "./SortableToggleList";

// The sidebar's settings: which tabs show, their order (drag a row), and the footer value. Used by the
// "Customize sidebar" dialog and by the Sidebar card in More > Settings, so both always offer the same thing.
export function SidebarSettingsForm({ sections, visible, footerMetric, onToggle, onReorder, onChangeMetric }) {
  return (
    <>
      <p className="settings-desc">Choose the sections shown in the sidebar and drag them into your preferred order. The number keys 1-9 open the tabs in this order.</p>
      <SortableToggleList sections={sections} visible={visible} onToggle={onToggle} onReorder={onReorder} />
      <div className="form-group sidebar-metric-select">
        <label>Sidebar footer value</label>
        <select className="select" value={footerMetric} onChange={(event) => onChangeMetric(event.target.value)}>
          <option value="netWorth">Net Worth</option>
          <option value="debt">Debt</option>
          <option value="cash">Cash</option>
          <option value="totalAssets">Total Assets</option>
          <option value="netThisMonth">Net this month</option>
        </select>
      </div>
    </>
  );
}
