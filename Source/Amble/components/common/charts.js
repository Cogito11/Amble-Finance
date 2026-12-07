// The look every chart tooltip shares (colors come from the app's theme variables so it works in light and
// dark). Spread it onto a recharts <Tooltip {...TOOLTIP_PROPS} />; it was pasted into about ten charts before.
export const TOOLTIP_PROPS = {
  contentStyle: { background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)" },
  itemStyle: { color: "var(--text)" },
  labelStyle: { color: "var(--text)" },
};
