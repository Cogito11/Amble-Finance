import { Menu } from "lucide-react";
import { useDragReorder } from "../../hooks/useDragReorder";

// A list of sections with a checkbox (show/hide) and a grip (drag to reorder): the body of the "Customize
// sidebar" and "Customize status page" dialogs, which used to carry two copies of this markup and its drag logic.
// With `withDescriptions` each row shows the section's label and a line of explanation (the Status page's
// sections); without it, just the label (the sidebar's tabs).
export function SortableToggleList({ sections, visible, onToggle, onReorder, withDescriptions = false }) {
  const drag = useDragReorder(onReorder);
  return (
    <div className="sidebar-settings-list">
      {sections.map((section) => (
        <div
          key={section.id}
          className={`sidebar-settings-row ${drag.dragging(section.id) ? "sidebar-settings-row-dragging" : ""} ${drag.dropTarget(section.id) ? "sidebar-settings-row-drop-target" : ""}`}
          {...drag.rowProps(section.id)}
        >
          <label className={withDescriptions ? "checkbox-row status-settings-checkbox-row" : "checkbox-row"}>
            <input type="checkbox" checked={!!visible[section.id]} onChange={() => onToggle(section.id)} />
            {withDescriptions ? (
              <div className="widget-toggle-text">
                <div className="widget-toggle-label">{section.label}</div>
                <div className="widget-toggle-desc">{section.description}</div>
              </div>
            ) : section.label}
          </label>
          <Menu className="sidebar-settings-grip" size={18} aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}
