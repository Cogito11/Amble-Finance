import { DASHBOARD_WIDGETS } from "../../constants";

// The checklist of dashboard widgets (label + one-line description). It appears in the "Customize dashboard"
// dialog and in More > Settings, which each used to carry their own copy.
export function WidgetToggleList({ widgets, onToggle }) {
  return (
    <div className="widget-toggle-list">
      {DASHBOARD_WIDGETS.map((item) => (
        <label key={item.id} className="widget-toggle-row">
          <input type="checkbox" checked={!!widgets[item.id]} onChange={() => onToggle(item.id)} />
          <div className="widget-toggle-text">
            <div className="widget-toggle-label">{item.label}</div>
            <div className="widget-toggle-desc">{item.description}</div>
          </div>
        </label>
      ))}
    </div>
  );
}
