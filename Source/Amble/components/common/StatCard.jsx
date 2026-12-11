import React from "react";
import { CardAccent } from "./SeasonalAccents";

/* ---------------------------------- small pieces ---------------------------------- */
// `accent` is the name of a holiday decoration for the card's corner (see utils/seasonal.js), or null.
export function StatCard({ label, value, tone, icon: Icon, accent = null }) {
  return (
    <div className={`stat-card${accent ? " has-accent" : ""}${accent === "cobweb" ? " has-web" : ""}`}>
      <div className="stat-icon" style={{ color: `var(--${tone})` }}><Icon size={18} /></div>
      <div className="stat-label">{label}</div>
      <div className={`stat-value tone-${tone}`}>{value}</div>
      {accent && <CardAccent name={accent} />}
    </div>
  );
}
