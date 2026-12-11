import { useEffect, useState } from "react";
import { previewDateFromSearch, startOfDay } from "../utils/seasonal";

// The current calendar day, kept up to date while the app stays open. Amble is a desktop app that can run for days
// without a restart, so "today" is re-read at local midnight, and again when the window regains focus (a laptop
// that slept past midnight won't have run its timer on time). Returns the same Date object until the day actually
// changes, so anything built from it only recomputes once a day.
//
// In development only, ?previewDate=YYYY-MM-DD pretends it is that day so the accents can be looked at any time of year.
export function useToday() {
  const [preview] = useState(() => {
    try {
      return previewDateFromSearch(globalThis.location?.search, Boolean(import.meta.env?.DEV));
    } catch (e) {
      return null;
    }
  });
  const [today, setToday] = useState(() => preview || startOfDay(new Date()));

  useEffect(() => {
    if (preview) return undefined; // a fixed preview day never moves
    const refresh = () => setToday((prev) => {
      const now = startOfDay(new Date());
      return now.getTime() === prev.getTime() ? prev : now;
    });
    let timer;
    const schedule = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => { refresh(); schedule(); }, nextMidnight - now);
    };
    schedule();
    const canListen = typeof window !== "undefined" && typeof window.addEventListener === "function";
    if (canListen) window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      if (canListen && typeof window.removeEventListener === "function") window.removeEventListener("focus", refresh);
    };
  }, [preview]);

  return today;
}
