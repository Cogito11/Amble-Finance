import { useEffect } from "react";

// Saves a small preference (theme, dashboard widgets, sidebar layout, status-page layout) under `key` whenever
// `value` changes. App.jsx used to repeat this same effect four times, once per preference. A failed save is
// ignored on purpose: it can only cost the person a remembered layout, never any of their financial data.
// `toStored` optionally reshapes the value before saving (the theme saves { mode }). It's only read when
// `value` changes, so passing an inline function is fine.
export function usePersistedPref(key, value, toStored = (v) => v) {
  useEffect(() => {
    (async () => {
      try { await window.storage.set(key, JSON.stringify(toStored(value)), false); }
      catch (e) { /* silent */ }
    })();
  }, [key, value]); // eslint-disable-line react-hooks/exhaustive-deps
}
