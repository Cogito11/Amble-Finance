import React, { Suspense, lazy, useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Plus, Loader2, MoreHorizontal, Sliders, ExternalLink, ArrowLeft, CalendarClock, Eye, EyeOff
} from "lucide-react";
import { ConfirmDialog } from "./components/common/ConfirmDialog";
import { ShortcutsModal } from "./components/common/Shortcuts";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { UpdateBanner } from "./components/common/UpdateControls";
import { RecoveryScreen, ViewCrashCard } from "./components/common/RecoveryScreen";
import { AccountModal } from "./components/modals/AccountModal";
import { ClosedAccountsModal } from "./components/modals/ClosedAccountsModal";
import { CategoryModal } from "./components/modals/CategoryModal";
import { BudgetModal } from "./components/modals/BudgetModal";
import { TransactionModal } from "./components/modals/TransactionModal";
import { WidgetSettingsModal } from "./components/modals/WidgetSettingsModal";
import { SidebarSettingsModal } from "./components/modals/SidebarSettingsModal";
import { StatusSettingsModal } from "./components/modals/StatusSettingsModal";
import { BillModal } from "./components/modals/BillModal";
import { GoalModal } from "./components/modals/GoalModal";
import { TempAccountModal } from "./components/modals/TempAccountModal";
import { AccountsView } from "./components/views/AccountsView";
import { StatusView } from "./components/views/StatusView";
import { Dashboard } from "./components/views/Dashboard";
import { BudgetsView } from "./components/views/BudgetsView";
import { TransactionsView } from "./components/views/TransactionsView";
import { PlanView } from "./components/views/PlanView";
import { DYNAMIC_KEY, HIDE_AMOUNTS_KEY, NAV_ITEMS, SIDEBAR_KEY, STATUS_KEY, STATUS_SECTIONS, STORAGE_KEY, THEME_KEY, VIEW_TITLES, WIDGETS_KEY, defaultStatusPrefs, defaultWidgetPrefs } from "./constants";
import { computeBalances, nextTopAccountOrder, sortedAccountsList } from "./state/accounts";
import { nextTopTempOrder, sortedTempAccounts, withAutoSettle } from "./state/tempAccounts";
import { clearRemovedCategoryRefs, recolorCategoryAndChildren, refreshCategoryColors as redistributeCategoryColors, saveGeneralCategory, syncBudgetCategories } from "./state/categories";
import { defaultState, nextTopBudgetOrder, rolloverDueBudgets, sortedBudgetsList } from "./state/budgets";
import { accountTotals, netForMonth } from "./state/totals";
import { applyBillEdit, clearRemovedCategoryFromBills, clearRemovedTransactionFromBills, removeBillScope, resolveBillCategoryId } from "./state/planning";
import { isSavableTransaction } from "./state/inputs";
import { loadStoredState } from "./state/loader";
import { migrateLegacyStorage } from "./state/migration";
import { createPersistence } from "./state/persistence";
import { appendQuarantine, clearQuarantine, quarantineExportText, readQuarantine } from "./state/quarantine";
import { downloadTextFile } from "./state/recovery";
import { BACKUP_APP_ID, BACKUP_VERSION, describeReport, parseBackupText } from "./state/validate";
import { currentMonthKey, todayStr } from "./utils/dates";
import { sumMoney } from "./utils/money";
import { fmt, setActiveCurrency, setAmountsHidden } from "./utils/format";
import { isTypingTarget, mergeSidebarOrder, moveId, uid } from "./utils/misc";
import { usePersistedPref } from "./hooks/usePersistedPref";
import { useToday } from "./hooks/useToday";
import { LogoAccent, SidebarCorner, SidebarShelf, TitleAccent } from "./components/common/SeasonalAccents";
import { activeAccents, normalizeDynamicPrefs, taxCountdown } from "./utils/seasonal";
import { navShortcutKey, navShortcutTarget, visibleNavIds } from "./utils/navigation";

// How long the saver waits to group a burst of changes into a single write.
const SAVE_DELAY_MS = 300;

// The calculators, the tax guide and the More screen (settings, backups, patch notes) are big and only opened
// occasionally, so they're loaded the first time they're opened instead of with the rest of the app at startup.
// They come from the app's own files, so the wait is a few milliseconds.
const ToolsView = lazy(() => import("./components/tools/ToolsView").then((m) => ({ default: m.ToolsView })));
const TaxesView = lazy(() => import("./components/taxes/TaxesView").then((m) => ({ default: m.TaxesView })));
const MoreView = lazy(() => import("./components/views/MoreView").then((m) => ({ default: m.MoreView })));

// The sidebar's sections: a constant, so it isn't rebuilt on every render.
const sidebarSections = [...NAV_ITEMS, { id: "more", label: "More", icon: MoreHorizontal }];

// Flips one section's visibility in a { order, visible } preference object.
const toggleVisible = (prefs, id) => ({ ...prefs, visible: { ...prefs.visible, [id]: !prefs.visible[id] } });
// Moves one section to where another sits in a { order, visible } preference object.
const reorderPrefs = (prefs, draggedId, targetId) => {
  const order = moveId(prefs.order, draggedId, targetId);
  return order === prefs.order ? prefs : { ...prefs, order };
};

// `saveDelayMs` is how long the saver waits to group a burst of changes into one write; tests pass 0 to save at once.
export default function App({ saveDelayMs = SAVE_DELAY_MS } = {}) {
  const [state, setState] = useState(null);
  const [loaded, setLoaded] = useState(false);
  // Set when the saved data couldn't be read. While it's set the app shows the recovery screen and
  // `loaded` stays false, so the auto-save below can never overwrite the data we couldn't read.
  const [loadFailure, setLoadFailure] = useState(null);
  // A dismissible banner: { tone: "info" | "warn" | "error", text, items? } (items = set-aside records)
  const [notice, setNotice] = useState(null);
  const [quarantineCount, setQuarantineCount] = useState(0);
  const loadStartedRef = useRef(false);
  // Owns saving (see state/persistence.js): queued compare-and-set saves, merging with other windows,
  // retry on failure. `saveStatus` drives the "couldn't save" banner.
  const persistenceRef = useRef(null);
  const [saveStatus, setSaveStatus] = useState({ state: "idle" });
  // Where the data lives and its automatic backups (only available in the desktop app's file store).
  const [dataInfo, setDataInfo] = useState(null);
  const [backups, setBackups] = useState([]);
  // Asks the store to keep a backup of what the NEXT save is about to replace.
  const snapshotFirst = (reason) => { if (persistenceRef.current) persistenceRef.current.requestBackup(reason); };
  // Read the saved theme preference synchronously (rather than via an async
  // window.storage.get on mount) so the very first render already comes up in the
  // right theme. Doing this asynchronously used to cause two bugs: a visible flash
  // of light mode on every load for dark-mode users, and a race where the "save
  // current theme" effect below would fire with the default value and briefly
  // overwrite a saved preference before the async load resolved.
  //
  // themeMode is the user's explicit choice: "system" | "light" | "dark". A
  // fresh install (nothing saved yet) defaults to "system" so Amble matches
  // the OS/browser preference on first boot rather than assuming light mode.
  const [themeMode, setThemeMode] = useState(() => {
    try {
      const raw = localStorage.getItem(THEME_KEY);
      if (!raw) return "system";
      const parsed = JSON.parse(raw);
      if (parsed.mode === "system" || parsed.mode === "light" || parsed.mode === "dark") {
        return parsed.mode;
      }
      // Migrate the old boolean-only { dark } preference (pre-tri-state Amble
      // versions) into an explicit light/dark choice, preserving what the
      // user last saw rather than silently switching them to "system".
      if (typeof parsed.dark === "boolean") return parsed.dark ? "dark" : "light";
      return "system";
    } catch (e) {
      return "system";
    }
  });

  // Tracks the OS/browser prefers-color-scheme setting so "system" mode can
  // resolve to an actual theme and update live if the user changes it while
  // Amble is open.
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    try {
      return typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : false;
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (e) => setSystemPrefersDark(e.matches);
    if (mql.addEventListener) mql.addEventListener("change", handleChange);
    else mql.addListener(handleChange); // Safari <14 fallback
    return () => {
      if (mql.removeEventListener) mql.removeEventListener("change", handleChange);
      else mql.removeListener(handleChange);
    };
  }, []);

  const darkMode = themeMode === "system" ? systemPrefersDark : themeMode === "dark";
  const [view, setView] = useState("dashboard");

  // Popped-out windows are just this same app loaded with a ?popout=<view>
  // param - read once on mount (a window never switches in or out of popout
  // mode during its life) so the render below can swap the sidebar+multi-view
  // shell for a single, chromeless view sized for sitting side-by-side with
  // the main window.
  const [popoutView] = useState(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get("popout");
      return requested && VIEW_TITLES[requested] ? requested : null;
    } catch (e) {
      return null;
    }
  });
  const effectiveView = popoutView || view;

  useEffect(() => {
    document.title = popoutView ? `Amble - ${VIEW_TITLES[effectiveView]}` : "Amble";
  }, [popoutView, effectiveView]);

  // Opens a view in its own browser/OS window, sized to roughly half the
  // screen and docked to one side so it's ready for a side-by-side split with
  // the main window. Reusing a stable window name (rather than "_blank") means
  // clicking pop-out again for the same view focuses the existing window
  // instead of spawning duplicates.
  const openPopout = (viewId) => {
    try {
      const url = new URL(window.location.href);
      url.search = `?popout=${viewId}`;
      const width = Math.round((window.screen?.availWidth || 1280) / 2);
      const height = window.screen?.availHeight || 900;
      window.open(url.toString(), `amble-popout-${viewId}`, `width=${width},height=${height},left=${width},top=0,resizable=yes`);
    } catch (e) {
      window.open(`?popout=${viewId}`, "_blank");
    }
  };

  // Which view ids currently have a popout window open, per the main process
  // (electronAPI is only present in the Electron build - a plain browser/web
  // build just won't show the indicator dots or the return button, and pop-out
  // still works via ordinary window.open behavior).
  const [openPopoutViews, setOpenPopoutViews] = useState([]);
  useEffect(() => {
    if (!window.electronAPI) return;
    let cancelled = false;
    window.electronAPI.getPopoutState().then((ids) => { if (!cancelled) setOpenPopoutViews(ids || []); });
    const unsubscribe = window.electronAPI.onPopoutStateChange((ids) => setOpenPopoutViews(ids || []));
    return () => { cancelled = true; unsubscribe(); };
  }, []);

  const returnToMain = () => {
    if (window.electronAPI) window.electronAPI.returnToMain();
    else window.close();
  };
  const contentRef = useRef(null);
  // Each view (dashboard, transactions, more, etc.) reuses the same scrollable
  // .content container, so switching views would otherwise leave you exactly
  // as scrolled as you were on the previous one. Snap back to the top whenever
  // the active view changes so every view is entered fresh.
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [view]);
  const [txModal, setTxModal] = useState(null);
  const [accModal, setAccModal] = useState(null);
  const [catModal, setCatModal] = useState(null);
  const [budgetModal, setBudgetModal] = useState(null);
  const [billModal, setBillModal] = useState(null);
  const [goalModal, setGoalModal] = useState(null);
  const [tempModal, setTempModal] = useState(null);
  // Set when a transaction is opened from a Plan bill occurrence ("Create a new
  // transaction for this") so saveTransaction below knows to also link the
  // resulting transaction id back onto that bill's occurrence once it's saved.
  const [pendingBillLink, setPendingBillLink] = useState(null);
  const [accError, setAccError] = useState("");
  const [closedAccountsOpen, setClosedAccountsOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  // Same synchronous-read pattern as darkMode above, so returning users don't see
  // every widget flash on before their saved preference (some hidden) applies.
  const [dashboardWidgets, setDashboardWidgets] = useState(() => {
    try {
      const raw = localStorage.getItem(WIDGETS_KEY);
      return raw ? { ...defaultWidgetPrefs(), ...JSON.parse(raw) } : defaultWidgetPrefs();
    } catch (e) {
      return defaultWidgetPrefs();
    }
  });
  const [widgetModalOpen, setWidgetModalOpen] = useState(false);
  const [sidebarModalOpen, setSidebarModalOpen] = useState(false);
  // Drag-to-reorder state for the sidebar itself (the Customize sidebar dialog has its own).
  const [navDragId, setNavDragId] = useState(null);
  const [navOverId, setNavOverId] = useState(null);
  const [sidebarPrefs, setSidebarPrefs] = useState(() => {
    // Every section is visible by default, in NAV_ITEMS order with More last. A section added in a later
    // version has no saved entry to override this, so it shows up for existing installs too, while
    // anything a person already hid or reordered (saved below) is left exactly as they set it.
    const defaultPrefs = { order: sidebarSections.map((section) => section.id), visible: Object.fromEntries(sidebarSections.map((section) => [section.id, true])), footerMetric: "netWorth", showNumbers: false };
    try {
      const raw = localStorage.getItem(SIDEBAR_KEY);
      if (!raw) return defaultPrefs;
      const saved = JSON.parse(raw);
      const savedOrderRaw = saved.order || [];
      // The Status and Budgets nav ids used to be swapped ("budgets" was the Status
      // page, "plans" was the Budgets page) - remap anything saved under the old ids
      // so a returning user's sidebar order/visibility isn't silently dropped. Only
      // do this if the legacy "plans" id is actually present - it's never a current
      // id, so its presence is what tells us this data hasn't been migrated yet.
      // Once migrated, this state gets persisted back with the new ids (see the
      // save effect below), so re-running the remap unconditionally on every load
      // would eventually re-map the now-correct "budgets" id into "status" again.
      const needsLegacyRemap = savedOrderRaw.includes("plans");
      const LEGACY_NAV_ID_MAP = { budgets: "status", plans: "budgets" };
      const remapNavId = (id) => (needsLegacyRemap ? (LEGACY_NAV_ID_MAP[id] || id) : id);
      const savedOrder = savedOrderRaw.map(remapNavId);
      const savedVisible = Object.fromEntries(Object.entries(saved.visible || {}).map(([id, v]) => [remapNavId(id), v]));
      const order = mergeSidebarOrder(savedOrder, defaultPrefs.order);
      return { order, visible: { ...defaultPrefs.visible, ...savedVisible }, footerMetric: ["netWorth", "debt", "cash", "totalAssets", "netThisMonth"].includes(saved.footerMetric) ? saved.footerMetric : "netWorth", showNumbers: saved.showNumbers === true };
    } catch (e) {
      return defaultPrefs;
    }
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusPrefs, setStatusPrefs] = useState(() => {
    const defaults = defaultStatusPrefs();
    try {
      const raw = localStorage.getItem(STATUS_KEY);
      if (!raw) return defaults;
      const saved = JSON.parse(raw);
      const order = [...(saved.order || []).filter((id) => defaults.order.includes(id)), ...defaults.order.filter((id) => !(saved.order || []).includes(id))];
      return { order, visible: { ...defaults.visible, ...(saved.visible || {}) } };
    } catch (e) {
      return defaults;
    }
  });
  // Dynamic Elements: separate on/off switches for the holiday accents and the Tax Day countdown. Both start on.
  const [dynamicPrefs, setDynamicPrefs] = useState(() => {
    try {
      const raw = localStorage.getItem(DYNAMIC_KEY);
      return normalizeDynamicPrefs(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return normalizeDynamicPrefs(null);
    }
  });
  // Hide amounts: every money amount shows ###.## in place of its number. Remembered between launches, so the Settings
  // switch doubles as "start hidden"; the eye button in the top bar flips the same switch.
  const [hideAmounts, setHideAmounts] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HIDE_AMOUNTS_KEY)) === true; } catch (e) { return false; }
  });
  // Lets the global shortcut handler focus the transactions search box even
  // when it isn't mounted yet (e.g. Cmd+F pressed from the Dashboard) - the
  // handler flips this flag and switches views, and the effect below focuses
  // the input once the Transactions view (and its input) actually exists.
  const searchInputRef = useRef(null);
  const pendingFocusSearchRef = useRef(false);

  useEffect(() => {
    if (view === "transactions" && pendingFocusSearchRef.current) {
      pendingFocusSearchRef.current = false;
      const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }
  }, [view]);

  usePersistedPref(THEME_KEY, themeMode, (mode) => ({ mode }));
  usePersistedPref(WIDGETS_KEY, dashboardWidgets);
  usePersistedPref(SIDEBAR_KEY, sidebarPrefs);
  usePersistedPref(STATUS_KEY, statusPrefs);
  usePersistedPref(DYNAMIC_KEY, dynamicPrefs);
  usePersistedPref(HIDE_AMOUNTS_KEY, hideAmounts);
  // Another Amble window (a popped-out tab) flipping the switch changes the saved value; follow it so every window agrees.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return undefined;
    const onStorage = (event) => {
      if (event.key !== HIDE_AMOUNTS_KEY) return;
      try { setHideAmounts(JSON.parse(event.newValue) === true); } catch (e) { /* ignore a damaged value */ }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener?.("storage", onStorage);
  }, []);

  // What the date calls for. `today` only changes at midnight, so these recompute once a day (or when a switch
  // flips), not on every render.
  const today = useToday();
  const accents = useMemo(() => (dynamicPrefs.holidayAccents ? activeAccents(today) : null), [dynamicPrefs.holidayAccents, today]);
  const taxInfo = useMemo(
    () => (dynamicPrefs.taxCountdown ? taxCountdown(today) : null),
    [dynamicPrefs.taxCountdown, today],
  );

  const toggleWidget = (id) => {
    setDashboardWidgets((w) => ({ ...w, [id]: !w[id] }));
  };

  const toggleSidebarSection = (id) => setSidebarPrefs((prefs) => toggleVisible(prefs, id));
  const reorderSidebarSection = (draggedId, targetId) => setSidebarPrefs((prefs) => reorderPrefs(prefs, draggedId, targetId));

  const toggleStatusSection = (id) => setStatusPrefs((prefs) => toggleVisible(prefs, id));
  const reorderStatusSection = (draggedId, targetId) => setStatusPrefs((prefs) => reorderPrefs(prefs, draggedId, targetId));

  useEffect(() => {
    // React.StrictMode runs effects twice in development; loading (which may keep safety copies and
    // save set-aside records) must only happen once.
    if (loadStartedRef.current) return;
    loadStartedRef.current = true;
    (async () => {
      // 1. Existing users' data lives in the old browser storage; copy it into the file store, once.
      //    If that fails we must NOT carry on as a "fresh install": the file store would look empty, a blank
      //    state would be saved, and the old data would be stranded. Stop and say so instead (nothing is lost:
      //    the old copy is never touched, and the next launch retries).
      const migration = await migrateLegacyStorage(window.storage);
      const migrationBlocker = migration.error || (migration.problems || []).find((p) => p.key === STORAGE_KEY);
      if (migrationBlocker) {
        const why = (migrationBlocker.error && migrationBlocker.error.message) || migrationBlocker.message || "unknown error";
        setLoadFailure({ error: new Error(`Amble couldn't move your saved data into its new storage location (${why}). Your data has not been changed or deleted - it is still where it was. Try again; if this keeps happening, update Amble or contact support.`) });
        return;
      }

      // 2. Read it.
      const result = await loadStoredState(window.storage);
      if (result.status === "unreadable") {
        setLoadFailure(result);
        return;
      }

      // 3. From here on, saving goes through the persistence controller.
      const persistence = createPersistence({
        storage: window.storage,
        key: STORAGE_KEY,
        onStatus: (status) => {
          setSaveStatus(status);
          if (status.backupError) {
            setNotice((prev) => prev || { tone: "warn", text: `Amble's automatic backup couldn't be written (${status.backupError.message}). Your data is still being saved normally, but consider exporting a backup from More.` });
          }
        },
        // Another window changed the data (or a save had to be merged with its changes): adopt the result.
        onRemoteState: (remoteState) => setState(remoteState),
        // Group changes made within a third of a second into one write (see state/persistence.js).
        saveDelayMs,
      });
      persistence.init({ state: result.state, rawText: result.rawText, rev: result.rev });
      persistenceRef.current = persistence;

      setState(result.state);
      if (result.status === "repaired") {
        const { report } = result;
        const parts = [
          `Amble ${describeReport(report)} while opening your data.`,
          report.quarantinedCount ? (result.quarantineSaved ? "The records that couldn't be read were saved - you can export them from More." : "The records that couldn't be read could NOT be saved (storage is full) - export them now.") : "",
          result.safetyCopyKept ? "The original data was kept as a safety copy." : "A safety copy of the original couldn't be kept (storage is nearly full) - export a backup soon.",
        ];
        setNotice({ tone: report.quarantinedCount ? "warn" : "info", text: parts.filter(Boolean).join(" "), items: report.quarantined });
      }
      readQuarantine().then((items) => setQuarantineCount(items.length));
      if (window.storage.getInfo) window.storage.getInfo().then((info) => { if (info && info.ok) setDataInfo(info); });
      setLoaded(true);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- runs once on mount; saveDelayMs is a startup setting

  // Cross-window live sync. The main process tells every OTHER window when the data changed; the controller
  // re-reads the stored value and either adopts it or, if this window has unsaved changes, merges.
  useEffect(() => {
    if (!loaded || !persistenceRef.current) return undefined;
    return window.storage.onChange((change) => { if (persistenceRef.current) persistenceRef.current.receive(change); });
  }, [loaded]);

  // Last chance to save: when the window is closing, an async save might not finish, so write synchronously.
  useEffect(() => {
    if (!loaded) return undefined;
    const flush = () => { if (persistenceRef.current) persistenceRef.current.flushSync(); };
    // Minimizing or switching away from the window also saves anything still waiting, without waiting for the timer.
    const flushWhenHidden = () => { if (document.visibilityState === "hidden" && persistenceRef.current) persistenceRef.current.flushNow(); };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    setState((s) => (s ? rolloverDueBudgets(s) : s));
  }, [loaded]);

  // Re-mirror the active budget's categories on load. This is what creates the
  // per-item sub-categories (e.g. "Netflix" under "Subscriptions") that power the
  // "specific expense" submenu on transactions. It's idempotent (reuses existing
  // links, never duplicates), so it also backfills budgets that were set active
  // before that feature existed, without requiring the user to manually re-save.
  useEffect(() => {
    if (!loaded) return;
    setState((s) => {
      if (!s) return s;
      const active = s.plans.find((b) => b.active);
      if (!active) return s;
      const synced = syncBudgetCategories(active, s.categories);
      const unchanged =
        JSON.stringify(synced.budget) === JSON.stringify(active) &&
        JSON.stringify(synced.categories) === JSON.stringify(s.categories);
      if (unchanged) return s;
      return {
        ...s,
        plans: s.plans.map((b) => (b.id === active.id ? synced.budget : b)),
        categories: synced.categories,
        transactions: clearRemovedCategoryRefs(s.transactions, synced.removedCategoryIds),
      };
    });
  }, [loaded]);

  // Report every change to the controller, which saves it. This is a LAYOUT effect on purpose: it runs inside
  // the same task as the React commit, so a change notification from another window can never slip in between
  // "this state was committed" and "the saver was told about it" (with a delayed effect, a stale report could
  // briefly overwrite a merge that had just been applied).
  useLayoutEffect(() => {
    if (!loaded || !state || !persistenceRef.current) return;
    persistenceRef.current.update(state);
  }, [state, loaded]);

  // True whenever some overlay already has the user's attention - shortcuts other
  // than Escape stay quiet in that case so they can't stack a second dialog on
  // top or fire an action the visible modal doesn't expect.
  const anyOverlayOpen =
    txModal !== null || accModal !== null || catModal !== null || budgetModal !== null ||
    billModal !== null || goalModal !== null || tempModal !== null ||
    widgetModalOpen || sidebarModalOpen || statusModalOpen || closedAccountsOpen || !!confirmDialog || shortcutsOpen;

  // Keyboard shortcuts. The listeners are attached ONCE (per load) and read everything they need from
  // `keyboardRef`, which is refreshed after every render. They used to be re-attached whenever any of ~17
  // values changed, and the list of values was incomplete: it left out the Status settings dialog and the
  // current transactions, so Escape could miss that dialog and Ctrl+E could export an out-of-date list.
  // Reading the latest values from a ref fixes both and removes the constant detach/re-attach.
  const keyboardRef = useRef(null);
  useLayoutEffect(() => {
    // Everything here is only touched once data has loaded (before that, parts of this component below the
    // loading screen - like exportTransactionsCSV - don't exist yet).
    keyboardRef.current = loaded && state ? {
      view, txModal, accModal, catModal, budgetModal, billModal, goalModal, tempModal, widgetModalOpen, sidebarModalOpen, statusModalOpen,
      closedAccountsOpen, confirmDialog, shortcutsOpen, darkMode, anyOverlayOpen, sidebarPrefs, state, exportTransactionsCSV,
    } : null;
  });

  useEffect(() => {
    if (!loaded) return;

    const handleKeyDown = (e) => {
      const c = keyboardRef.current;
      if (!c) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key;

      if (key === "Escape") {
        if (c.shortcutsOpen) { setShortcutsOpen(false); return; }
        if (c.confirmDialog) { setConfirmDialog(null); return; }
        if (c.widgetModalOpen) { setWidgetModalOpen(false); return; }
        if (c.sidebarModalOpen) { setSidebarModalOpen(false); return; }
        if (c.statusModalOpen) { setStatusModalOpen(false); return; }
        if (c.closedAccountsOpen) { setClosedAccountsOpen(false); return; }
        if (c.txModal !== null) { setTxModal(null); setPendingBillLink(null); return; }
        if (c.accModal !== null) { setAccModal(null); setAccError(""); return; }
        if (c.catModal !== null) { setCatModal(null); return; }
        if (c.budgetModal !== null) { setBudgetModal(null); return; }
        if (c.billModal !== null) { setBillModal(null); return; }
        if (c.goalModal !== null) { setGoalModal(null); return; }
        if (c.tempModal !== null) { setTempModal(null); return; }
        return;
      }

      if (c.anyOverlayOpen) return;

      if (mod && (key === "n" || key === "N")) {
        e.preventDefault();
        setTxModal({});
        return;
      }
      if (mod && (key === "f" || key === "F")) {
        e.preventDefault();
        if (c.view === "transactions") searchInputRef.current?.focus();
        else { pendingFocusSearchRef.current = true; setView("transactions"); }
        return;
      }
      if (mod && (key === "e" || key === "E")) {
        e.preventDefault();
        if (c.state.transactions.length > 0) c.exportTransactionsCSV();
        return;
      }
      if (mod && (key === "d" || key === "D")) {
        e.preventDefault();
        setThemeMode(c.darkMode ? "light" : "dark");
        return;
      }
      if (!mod && !isTypingTarget(document.activeElement)) {
        if (key === "?" && !e.repeat) {
          e.preventDefault();
          setShortcutsOpen(true);
          return;
        }
        // The number keys open the Nth tab in the sidebar, so hidden tabs have no key and reordering
        // the sidebar reorders the keys.
        const target = navShortcutTarget(key, visibleNavIds(c.sidebarPrefs.order, c.sidebarPrefs.visible, sidebarSections.map((section) => section.id)));
        if (target) {
          setView(target);
          return;
        }
      }
    };

    // Releasing "?" ends the preview - this is what makes it a "hold to see"
    // panel rather than a toggle. A window blur (e.g. alt-tabbing away while
    // still holding the key) also closes it, since no keyup will otherwise fire.
    const handleKeyUp = (e) => {
      if (e.key === "?") setShortcutsOpen(false);
    };
    const handleBlur = () => setShortcutsOpen(false);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [loaded]);

  // The bill being edited was deleted elsewhere (e.g. another window): close its modal.
  // (Kept above the early return below so the hook order never changes between renders.)
  const editedBillMissing = !!(loaded && state && billModal && billModal.billId && !state.bills.some((b) => b.id === billModal.billId));
  useEffect(() => {
    if (editedBillMissing) setBillModal(null);
  }, [editedBillMissing]);

  // The backup list changes as Amble saves; refresh it when the More screen (which lists it) is opened.
  useEffect(() => {
    if (loaded && effectiveView === "more") refreshBackups();
  }, [loaded, effectiveView]);

  // Every account's balance and this month's net are derived from the whole transaction list, so they're
  // memoized: the app re-renders for plenty of reasons that don't touch the ledger (opening a dialog,
  // dragging a nav item...). Kept above the early returns below so the hook order never changes.
  const ledgerAccounts = state ? state.accounts : null;
  const ledgerTransactions = state ? state.transactions : null;
  const thisMonthKey = currentMonthKey();
  const balances = useMemo(() => {
    return ledgerAccounts && ledgerTransactions ? computeBalances(ledgerAccounts, ledgerTransactions) : {};
  }, [ledgerAccounts, ledgerTransactions]);
  // The "Database size" shown on More: measured only while that screen is open, and only when the data
  // changes (it used to re-serialize the whole saved state on every render of the app).
  const dbSizeBytes = useMemo(
    () => (loaded && state && effectiveView === "more" ? new Blob([JSON.stringify(state)]).size : 0),
    [loaded, state, effectiveView],
  );
  const netThisMonth = useMemo(
    () => (ledgerTransactions ? netForMonth(ledgerTransactions, thisMonthKey) : 0),
    [ledgerTransactions, thisMonthKey],
  );

  // Used when a dialog crashes: closes everything so the app is usable again.
  const closeAllModals = () => {
    setTxModal(null); setPendingBillLink(null); setAccModal(null); setAccError(""); setCatModal(null);
    setBudgetModal(null); setBillModal(null); setGoalModal(null); setTempModal(null); setClosedAccountsOpen(false); setConfirmDialog(null);
    setWidgetModalOpen(false); setSidebarModalOpen(false); setShortcutsOpen(false); setStatusModalOpen(false);
  };
  const openModalCount =
    [txModal, accModal, catModal, budgetModal, billModal, goalModal, tempModal, confirmDialog].filter((m) => m !== null && m !== undefined && m !== false).length +
    [closedAccountsOpen, widgetModalOpen, sidebarModalOpen, shortcutsOpen, statusModalOpen].filter(Boolean).length;

  // Saved data that couldn't be read: show the recovery screen rather than starting empty (which
  // the auto-save would then write over the data we failed to read).
  if (loadFailure) return <RecoveryScreen reason="unreadable" error={loadFailure.error} />;

  if (!loaded || !state) {
    return (
      <div className={`app-loading${darkMode ? " dark" : ""}`}>
        <Loader2 className="spin" size={22} /> Loading your data…
      </div>
    );
  }

  // Every fmt() call in the tree (including deep child components) reads this
  // module-level variable, so it must be refreshed before anything below renders.
  setActiveCurrency(state.currency);
  setAmountsHidden(hideAmounts);

  const saveTransaction = (t) => {
    // The form already validates, but nothing should ever be able to persist a transaction with
    // a blank/invalid date or a non-finite amount (JSON turns Infinity into null), whatever calls this.
    if (!isSavableTransaction(t)) return;
    setState((s) => {
      const exists = s.transactions.some((x) => x.id === t.id);
      const transactions = exists ? s.transactions.map((x) => x.id === t.id ? t : x) : [...s.transactions, t];
      const bills = pendingBillLink
        ? s.bills.map((b) => (b.id === pendingBillLink.billId
            ? { ...b, completions: { ...(b.completions || {}), [pendingBillLink.dateKey]: t.id } }
            : b))
        : s.bills;
      return { ...s, transactions, bills };
    });
    setTxModal(null);
    setPendingBillLink(null);
  };
  const deleteTransaction = (id) => {
    setState((s) => ({
      ...s,
      transactions: s.transactions.filter((t) => t.id !== id),
      bills: clearRemovedTransactionFromBills(s.bills, id),
    }));
    setTxModal(null);
  };
  const requestDeleteTransaction = (id) => {
    const t = state.transactions.find((x) => x.id === id);
    const label = t?.description?.trim() ? `“${t.description.trim()}”` : `this ${t?.type || ""} transaction`;
    setConfirmDialog({
      title: "Delete transaction?",
      message: `This will permanently delete ${label}. This can't be undone.`,
      onConfirm: () => { deleteTransaction(id); setConfirmDialog(null); },
    });
  };

  const saveAccount = (a) => {
    setState((s) => {
      const exists = s.accounts.some((x) => x.id === a.id);
      const accountToSave = typeof a.order === "number" ? a : { ...a, order: nextTopAccountOrder(s.accounts) };
      return { ...s, accounts: exists ? s.accounts.map((x) => x.id === accountToSave.id ? accountToSave : x) : [...s.accounts, accountToSave] };
    });
    setAccModal(null);
  };
  // Drag-and-drop reorder: moves the dragged account to the dropped-on account's
  // slot, then renumbers everyone sequentially - same pattern as reorderBudget.
  const reorderAccount = (draggedId, targetId) => {
    setState((s) => {
      const displayList = sortedAccountsList(s.accounts);
      const fromIndex = displayList.findIndex((a) => a.id === draggedId);
      const toIndex = displayList.findIndex((a) => a.id === targetId);
      if (fromIndex < 0 || toIndex < 0) return s;
      const reordered = [...displayList];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const orderById = new Map(reordered.map((a, i) => [a.id, i]));
      const accounts = s.accounts.map((a) => ({ ...a, order: orderById.get(a.id) }));
      return { ...s, accounts };
    });
  };
  const deleteAccount = (id) => {
    setState((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== id) }));
    setAccModal(null);
    setAccError("");
  };
  // Closing an account leaves it (and its transactions) in place - it just gets
  // hidden from the active account grid and from the account pickers used when
  // adding/editing transactions, so people can phase out an account without
  // losing its history or breaking anything it's tied to.
  const closeAccount = (id) => {
    setState((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, closed: true } : a)) }));
    setAccModal(null);
  };
  const requestCloseAccount = (id) => {
    const a = state.accounts.find((x) => x.id === id);
    setConfirmDialog({
      title: "Close account?",
      message: `Are you sure you want to close “${a?.name || "this account"}”? It will no longer be selectable for new transactions, but you can reopen it anytime from the Closed Accounts menu. We recommend making sure it has a $0 balance before closing.`,
      confirmLabel: "Close account",
      onConfirm: () => { closeAccount(id); setConfirmDialog(null); },
    });
  };
  const reopenAccount = (id) => {
    setState((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, closed: false } : a)) }));
    setAccModal(null);
  };
  const requestDeleteAccount = (id) => {
    const a = state.accounts.find((x) => x.id === id);
    const inUse = state.transactions.some((t) => t.accountId === id || t.toAccountId === id);
    const billInUse = state.bills.some((b) => b.accountId === id);
    const goalInUse = state.goals.some((g) => g.trackingMode === "account" && g.accountId === id);
    if (inUse) { setAccError("This account has transactions on it. Delete those transactions first."); return; }
    if (billInUse) { setAccError("This account has a bill assigned to it. Delete or reassign that bill first."); return; }
    if (goalInUse) { setAccError("This account is being tracked by a goal. Delete that goal or change how it's tracked first."); return; }
    setConfirmDialog({
      title: "Delete account?",
      message: `This will permanently delete “${a?.name || "this account"}”. This can't be undone.`,
      onConfirm: () => { deleteAccount(id); setConfirmDialog(null); },
    });
  };

  /* ---------------------------------- temporary accounts ---------------------------------- */
  // Gift cards, IOUs and the like. They live in their own list and never touch balances or net worth.
  const saveTempAccount = (t) => {
    setState((s) => {
      const list = s.tempAccounts || [];
      const previous = list.find((x) => x.id === t.id);
      // A new one goes to the top; reaching 0 settles it (see withAutoSettle).
      const toSave = withAutoSettle(previous, typeof t.order === "number" ? t : { ...t, order: nextTopTempOrder(list) });
      return { ...s, tempAccounts: previous ? list.map((x) => (x.id === t.id ? toSave : x)) : [...list, toSave] };
    });
    setTempModal(null);
  };
  const reorderTempAccount = (draggedId, targetId) => {
    setState((s) => {
      const displayList = sortedTempAccounts(s.tempAccounts || []);
      const fromIndex = displayList.findIndex((t) => t.id === draggedId);
      const toIndex = displayList.findIndex((t) => t.id === targetId);
      if (fromIndex < 0 || toIndex < 0) return s;
      const reordered = [...displayList];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const orderById = new Map(reordered.map((t, i) => [t.id, i]));
      return { ...s, tempAccounts: (s.tempAccounts || []).map((t) => ({ ...t, order: orderById.get(t.id) })) };
    });
  };
  const toggleTempSettled = (id) => {
    setState((s) => ({ ...s, tempAccounts: (s.tempAccounts || []).map((t) => (t.id === id ? { ...t, settled: !t.settled } : t)) }));
    setTempModal(null);
  };
  const deleteTempAccount = (id) => {
    setState((s) => ({ ...s, tempAccounts: (s.tempAccounts || []).filter((t) => t.id !== id) }));
    setTempModal(null);
  };
  const requestDeleteTempAccount = (id) => {
    const t = (state.tempAccounts || []).find((x) => x.id === id);
    setConfirmDialog({
      title: "Delete temporary account?",
      message: `This will permanently delete “${t?.name || "this temporary account"}”. This can't be undone.`,
      onConfirm: () => { deleteTempAccount(id); setConfirmDialog(null); },
    });
  };

  // `items` are an itemized category's line items ([] for a bulk one). Transactions filed under an item that was
  // removed move up to the category itself rather than losing their category.
  const saveCategory = (c, items = []) => {
    setState((s) => {
      const { categories, removedIds } = saveGeneralCategory(s.categories, c, items);
      if (!removedIds.length) return { ...s, categories };
      const removed = new Set(removedIds);
      const refile = (record) => (removed.has(record.categoryId) ? { ...record, categoryId: c.id } : record);
      return { ...s, categories, transactions: s.transactions.map(refile), bills: s.bills.map(refile) };
    });
    setCatModal(null);
  };
  // Lets BudgetModal recolor an already-linked category (one with a real
  // Category record) when the budget is saved - color has exactly one home
  // (the Category record itself), so a budget never gets its own copy to
  // keep in sync or let go stale, even though the edit itself is still tied
  // to that budget's own Save/Cancel like everything else in the form.
  const recolorBudgetCategory = (categoryId, color) => {
    setState((s) => ({ ...s, categories: recolorCategoryAndChildren(s.categories, categoryId, color) }));
  };
  // A category and its line items are deleted together.
  const categoryAndItemIds = (categories, id) => new Set([id, ...categories.filter((c) => c.parentCategoryId === id).map((c) => c.id)]);
  const deleteCategory = (id) => {
    setState((s) => {
      const ids = categoryAndItemIds(s.categories, id);
      return {
        ...s,
        categories: s.categories.filter((c) => !ids.has(c.id)),
        transactions: s.transactions.map((t) => (ids.has(t.categoryId) ? { ...t, categoryId: null } : t)),
        bills: clearRemovedCategoryFromBills(s.bills, [...ids]),
      };
    });
    setCatModal(null);
  };
  const requestDeleteCategory = (id) => {
    const c = state.categories.find((x) => x.id === id);
    const ids = categoryAndItemIds(state.categories, id);
    const inUse = state.transactions.some((t) => ids.has(t.categoryId));
    setConfirmDialog({
      title: "Delete category?",
      message: inUse
        ? `This will permanently delete “${c?.name || "this category"}”. Transactions using it will become uncategorized. This can't be undone.`
        : `This will permanently delete “${c?.name || "this category"}”. This can't be undone.`,
      onConfirm: () => { deleteCategory(id); setConfirmDialog(null); },
    });
  };

  const saveBudget = (b) => {
    setState((s) => {
      // Always sync, not just when this budget happens to be the active one.
      // Otherwise, removing an item from an itemized category on a budget
      // that isn't currently active leaves its mirrored category (and any
      // transaction still linked to it) stale until the budget is reactivated.
      const synced = syncBudgetCategories(b, s.categories);
      const categories = synced.categories;
      const exists = s.plans.some((x) => x.id === synced.budget.id);
      // New budgets always land at the top; edits keep whatever order they already had.
      const budgetToSave = typeof synced.budget.order === "number" ? synced.budget : { ...synced.budget, order: nextTopBudgetOrder(s.plans) };
      const transactions = clearRemovedCategoryRefs(s.transactions, synced.removedCategoryIds);
      let plans = exists ? s.plans.map((x) => (x.id === budgetToSave.id ? budgetToSave : x)) : [budgetToSave, ...s.plans];
      if (budgetToSave.active) plans = plans.map((x) => (x.id === budgetToSave.id ? x : { ...x, active: false }));
      return { ...s, plans, categories, transactions };
    });
    setBudgetModal(null);
  };
  const deleteBudget = (id) => {
    setState((s) => {
      // IDs of categories owned by this budget
      const deletedCategoryIds = s.categories
        .filter((c) => c.planId === id)
        .map((c) => c.id);

      return {
        ...s,

        // Remove the budget
        plans: s.plans.filter((b) => b.id !== id),

        // Remove all categories that belong to it
        categories: s.categories.filter((c) => c.planId !== id),

        // Prevent transactions from referencing deleted categories
        transactions: s.transactions.map((t) =>
          deletedCategoryIds.includes(t.categoryId)
            ? { ...t, categoryId: null }
            : t
        ),
      };
    });

    setBudgetModal(null);
  };
  const requestDeleteBudget = (id) => {
    const b = state.plans.find((x) => x.id === id);
    setConfirmDialog({
      title: "Delete budget?",
      message: `This will permanently delete “${b?.name || "this budget"}” and all of its categories. Transactions assigned to those categories will become uncategorized. This can't be undone.`,
      onConfirm: () => { deleteBudget(id); setConfirmDialog(null); },
    });
  };
  const setActiveBudget = (id) => {
    setState((s) => {
      const target = s.plans.find((b) => b.id === id);
      if (!target || target.active) {
        // toggling off, or budget not found - just clear active flags
        return { ...s, plans: s.plans.map((b) => ({ ...b, active: b.id === id ? false : b.active })) };
      }
      const synced = syncBudgetCategories(target, s.categories);
      const plans = s.plans.map((b) => (b.id === id ? { ...synced.budget, active: true } : { ...b, active: false }));
      return { ...s, plans, categories: synced.categories, transactions: clearRemovedCategoryRefs(s.transactions, synced.removedCategoryIds) };
    });
  };
  // Moves a budget up/down one slot in the Budgets list. Recomputes sequential
  // order values for every budget based on the *current* display order (from
  // sortedBudgetsList) so this also normalizes any budgets that never had an
  // explicit order yet - safe to call regardless of prior manual reordering.
  const reorderBudget = (id, direction) => {
    setState((s) => {
      const displayList = sortedBudgetsList(s.plans);
      const index = displayList.findIndex((b) => b.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= displayList.length) return s;
      const reordered = [...displayList];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(target, 0, moved);
      const orderById = new Map(reordered.map((b, i) => [b.id, i]));
      const plans = s.plans.map((b) => ({ ...b, order: orderById.get(b.id) }));
      return { ...s, plans };
    });
  };
  const duplicateBudget = (id) => {
    const b = state.plans.find((x) => x.id === id);
    if (!b) return;
    setBudgetModal({
      name: `${b.name} (Duplicate)`,
      startDate: b.startDate || "",
      endDate: b.endDate || "",
      income: b.income,
      incomeItems: (b.incomeItems || []).map((it) => ({ id: uid(), name: it.name, mode: it.mode === "category" ? "category" : "manual", amount: it.amount })),
      active: false,
      repeat: b.repeat ? { ...b.repeat } : { enabled: false, frequency: "monthly" },
      categories: (b.categories || []).map((c) => ({
        id: uid(),
        name: c.name,
        mode: c.mode,
        bulkAmount: c.bulkAmount,
        date: c.date || null,
        color: c.color || (c.categoryId ? state.categories.find((cc) => cc.id === c.categoryId)?.color : null) || null,
        items: (c.items || []).map((i) => ({ id: uid(), name: i.name, amount: i.amount, date: i.date || null })),
      })),
    });
  };

  /* ---------------------------------- plan: bills ---------------------------------- */
  const modalBill = billModal && billModal.billId ? state.bills.find((b) => b.id === billModal.billId) : null;
  // `billModal` is {} for a new bill, or { billId, dateKey } when editing: the
  // bill is read live from state, and dateKey is the occurrence that was clicked.
  // Returns { error } (shown in the modal) instead of closing when an edit is invalid.
  const saveBill = ({ values, billId, dateKey, scope }) => {
    if (!billId) {
      setState((s) => ({ ...s, bills: [...s.bills, { id: uid(), ...values, completions: {} }] }));
      setBillModal(null);
      return {};
    }
    const newId = uid();
    const check = applyBillEdit(state.bills, { billId, dateKey, values, scope, newId });
    if (check.error) return { error: check.error };
    // Re-apply against the latest bills so paid marks made meanwhile (e.g. from a popped-out window) are never overwritten.
    setState((s) => {
      const res = applyBillEdit(s.bills, { billId, dateKey, values, scope, newId });
      return res.error ? s : { ...s, bills: res.bills };
    });
    setBillModal(null);
    return {};
  };
  const deleteBill = (id, scope = "all", dateKey) => {
    setState((s) => ({ ...s, bills: removeBillScope(s.bills, { billId: id, dateKey, scope }) }));
    setBillModal(null);
  };
  const requestDeleteBill = (id) => {
    const b = state.bills.find((x) => x.id === id);
    setConfirmDialog({
      title: "Delete bill?",
      message: `This will permanently delete “${b?.name || "this bill"}” and its payment history. Any transactions already linked to it are kept, just unlinked. This can't be undone.`,
      onConfirm: () => { deleteBill(id); setConfirmDialog(null); },
    });
  };
  const markBillPaid = (billId, dateKey) => {
    setState((s) => ({ ...s, bills: s.bills.map((b) => (b.id === billId ? { ...b, completions: { ...(b.completions || {}), [dateKey]: true } } : b)) }));
  };
  const unmarkBillPaid = (billId, dateKey) => {
    setState((s) => ({
      ...s,
      bills: s.bills.map((b) => {
        if (b.id !== billId || !b.completions) return b;
        const completions = { ...b.completions };
        delete completions[dateKey];
        return { ...b, completions };
      }),
    }));
  };
  const linkBillTransaction = (billId, dateKey, transactionId) => {
    setState((s) => ({ ...s, bills: s.bills.map((b) => (b.id === billId ? { ...b, completions: { ...(b.completions || {}), [dateKey]: transactionId } } : b)) }));
  };
  // Opens the ordinary transaction form pre-filled from a bill occurrence.
  // saveTransaction (below) checks pendingBillLink once the form is submitted
  // and links the resulting transaction back onto this exact occurrence.
  const assignTransactionToBill = (bill, dateKey) => {
    setPendingBillLink({ billId: bill.id, dateKey });
    // The bill's category may belong to a previous budget cycle; file the transaction under
    // the same-named category of the budget that's active today, else leave it uncategorized.
    const activeBudgetId = state.plans.find((b) => b.active)?.id;
    setTxModal({ type: bill.type, date: dateKey, description: bill.name, amount: bill.amount > 0 ? bill.amount : "", accountId: bill.accountId, categoryId: resolveBillCategoryId(bill, state.categories, activeBudgetId) });
  };

  /* ---------------------------------- plan: goals ---------------------------------- */
  const saveGoal = (g) => {
    setState((s) => {
      const exists = s.goals.some((x) => x.id === g.id);
      return { ...s, goals: exists ? s.goals.map((x) => (x.id === g.id ? g : x)) : [...s.goals, g] };
    });
    setGoalModal(null);
  };
  const deleteGoal = (id) => {
    setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) }));
    setGoalModal(null);
  };
  const requestDeleteGoal = (id) => {
    const g = state.goals.find((x) => x.id === id);
    setConfirmDialog({
      title: "Delete goal?",
      message: `This will permanently delete “${g?.name || "this goal"}”. This can't be undone.`,
      onConfirm: () => { deleteGoal(id); setConfirmDialog(null); },
    });
  };
  // Quick "add contribution" from the Plan view's goal card, for manually-tracked
  // goals - avoids opening the full edit modal just to bump a running total.
  const addGoalContribution = (goalId, amount) => {
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === goalId && g.trackingMode === "manual"
        ? { ...g, manualAmount: sumMoney([g.manualAmount || 0, amount]) }
        : g)),
    }));
  };

  const setCurrency = (code) => {
    setState((s) => ({ ...s, currency: code }));
  };

  const exportJSON = async () => {
    const backedUpAt = new Date().toISOString();
    const payload = { app: BACKUP_APP_ID, version: BACKUP_VERSION, exportedAt: backedUpAt, data: { ...state, lastBackupAt: backedUpAt } };
    const json = JSON.stringify(payload, null, 2);

    // Prefer the File System Access API's save picker when it's available (Electron's
    // Chromium renderer supports it). Unlike a synthetic <a download> click, this
    // promise only resolves once the user actually confirms a save location, and
    // rejects with AbortError if they cancel - so lastBackupAt only updates on a
    // real, confirmed backup instead of unconditionally the instant the button's clicked.
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: `amble-backup-${todayStr()}.json`,
          types: [{ description: "Amble backup", accept: { "application/json": [".json"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        setState((s) => ({ ...s, lastBackupAt: backedUpAt }));
      } catch (err) {
        // User canceled the picker, or the write itself failed - either way, this
        // isn't a completed backup, so lastBackupAt is deliberately left untouched.
        if (err && err.name !== "AbortError") console.error("Backup failed:", err);
      }
      return;
    }

    // Fallback for environments without the File System Access API. This can't tell
    // whether the user actually kept the downloaded file, so - same as before - it
    // marks the backup as done the moment the download is triggered.
    downloadTextFile(`amble-backup-${todayStr()}.json`, json);
    setState((s) => ({ ...s, lastBackupAt: backedUpAt }));
  };

  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const failedDialog = (title, text) => setConfirmDialog({
    title,
    message: `${text} No changes were made.`,
    confirmLabel: "OK",
    tone: "primary",
    hideCancel: true,
    onConfirm: () => setConfirmDialog(null),
  });

  // Shared by "Import backup" (a file the person chose) and "Restore" (one of Amble's automatic backups).
  // `text` is checked completely before anything is applied, the person is told what's in it (and anything that
  // had to be repaired or set aside), and the store keeps a backup of the current data before it's replaced.
  const offerReplaceFromText = (text, { title, label, noun, backupReason, source }) => {
    const parsed = parseBackupText(text);
    if (!parsed.ok) return failedDialog(`${noun} failed`, parsed.error);
    const { counts } = parsed.report;
    const contents = `${plural(counts.accounts, "account")}, ${plural(counts.transactions, "transaction")}, ${plural(counts.budgets, "budget")}, ${plural(counts.bills, "bill")}, ${plural(counts.goals, "goal")} and ${plural(counts.tempAccounts || 0, "temporary account")}`;
    const issues = describeReport(parsed.report);
    setConfirmDialog({
      title,
      message: `${label} contains ${contents}.${issues ? ` While checking it, Amble ${issues} (records that couldn't be read are saved so you can export them later).` : ""} ${noun === "Restore" ? "Restoring" : "Importing"} will replace all current accounts, categories, transactions, budgets, bills, goals, and temporary accounts. ${dataInfo ? "A backup of your current data is kept first." : "This can't be undone."}`,
      confirmLabel: noun === "Restore" ? "Restore & replace" : "Import & replace",
      onConfirm: async () => {
        setConfirmDialog(null);
        const saved = await appendQuarantine(parsed.report.quarantined, source);
        snapshotFirst(backupReason);
        setState(parsed.state);
        setNotice({
          tone: parsed.report.quarantinedCount ? "warn" : "info",
          text: `${noun === "Restore" ? "Backup restored" : "Backup imported"}.${issues ? ` Amble ${issues}.` : ""}${parsed.report.quarantinedCount ? (saved.ok ? " The records that couldn't be read were saved - you can export them from More." : " The records that couldn't be read could NOT be saved (storage is full) - export them now.") : ""}`,
          items: parsed.report.quarantined,
        });
        readQuarantine().then((items) => setQuarantineCount(items.length));
      },
    });
  };

  const requestImportJSON = (file) => {
    (async () => {
      let text;
      try { text = await file.text(); } catch (e) { return failedDialog("Import failed", "That file couldn't be read."); }
      offerReplaceFromText(text, { title: "Import backup?", label: `“${file.name}”`, noun: "Import", backupReason: "before-import", source: "import" });
    })();
  };

  const refreshBackups = async () => {
    if (!window.storage.listBackups) return;
    const res = await window.storage.listBackups();
    if (res && res.ok) setBackups(res.backups);
  };

  const requestRestoreBackup = (backup) => {
    (async () => {
      const res = await window.storage.readBackup(backup.name);
      if (!res || !res.ok) return failedDialog("Restore failed", (res && res.error && res.error.message) || "That backup couldn't be read.");
      offerReplaceFromText(res.value, { title: "Restore automatic backup?", label: `The backup from ${new Date(backup.modifiedMs).toLocaleString()}`, noun: "Restore", backupReason: "before-restore", source: "restore" });
    })();
  };

  const openDataFolder = async () => {
    const res = await window.storage.openDataFolder();
    if (res && !res.ok) setNotice({ tone: "error", text: `Couldn't open the data folder: ${(res.error && res.error.message) || "unknown error"}` });
  };

  const exportQuarantineItems = (items) => {
    downloadTextFile(`amble-set-aside-${todayStr()}.json`, quarantineExportText(items));
  };
  const exportStoredQuarantine = async () => exportQuarantineItems(await readQuarantine());
  const requestClearQuarantine = () => setConfirmDialog({
    title: "Delete set-aside records?",
    message: "These are records Amble couldn't read when opening or importing your data. Deleting them can't be undone - export them first if you might want them.",
    confirmLabel: "Delete",
    onConfirm: async () => { await clearQuarantine(); setQuarantineCount(0); setConfirmDialog(null); },
  });

  const exportTransactionsCSV = () => {
    // Look the names up in maps built once, rather than searching the account/category lists for every row.
    const accountNames = new Map(state.accounts.map((a) => [a.id, a.name]));
    const categoryNames = new Map(state.categories.map((c) => [c.id, c.name]));
    const accName = (id) => accountNames.get(id) || "";
    const catName = (id) => categoryNames.get(id) || "";
    // Notes goes last so the position of every existing column stays the same for anyone reading older exports.
    const header = ["Date", "Type", "Description", "Account", "Transfer To", "Category", "Amount", "Notes"];
    const rows = [...state.transactions]
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) // ISO dates sort correctly as plain text
      .map((t) => [
        t.date,
        t.type,
        t.description || "",
        accName(t.accountId),
        t.type === "transfer" ? accName(t.toAccountId) : "",
        catName(t.categoryId),
        t.amount.toFixed(2),
        t.notes || "",
      ]);
    const escape = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [header, ...rows].map((r) => r.map(escape).join(",")).join("\n");
    downloadTextFile(`amble-transactions-${todayStr()}.csv`, csv, undefined, "text/csv;charset=utf-8;");
  };

  const requestDeleteAllTransactions = () => {
    const n = state.transactions.length;
    setConfirmDialog({
      title: "Delete all transactions?",
      message: `This will permanently delete all ${n} transaction${n === 1 ? "" : "s"}. Accounts, categories, and budgets will be left in place. This can't be undone.`,
      onConfirm: () => {
        snapshotFirst("before-delete");
        setState((s) => ({ ...s, transactions: [] }));
        setConfirmDialog(null);
      },
    });
  };

  const requestDeleteAllBudgets = () => {
    const n = state.plans.length;
    setConfirmDialog({
      title: "Delete all budgets?",
      message: `This will permanently delete all ${n} budget${n === 1 ? "" : "s"} and their categories. Transactions assigned to those categories will become uncategorized. This can't be undone.`,
      onConfirm: () => {
        snapshotFirst("before-delete");
        setState((s) => {
          const deletedCategoryIds = s.categories.filter((c) => c.planId).map((c) => c.id);
          return {
            ...s,
            plans: [],
            categories: s.categories.filter((c) => !c.planId),
            transactions: s.transactions.map((t) => (deletedCategoryIds.includes(t.categoryId) ? { ...t, categoryId: null } : t)),
          };
        });
        setConfirmDialog(null);
      },
    });
  };

  const requestDeleteAllCategories = () => {
    const n = state.categories.length;
    setConfirmDialog({
      title: "Delete all categories?",
      message: `This will permanently delete all ${n} categor${n === 1 ? "y" : "ies"}, including any tied to your budgets. Transactions using them will become uncategorized. This can't be undone.`,
      onConfirm: () => {
        snapshotFirst("before-delete");
        setState((s) => {
          const transactions = s.transactions.map((t) => (t.categoryId ? { ...t, categoryId: null } : t));
          // Strip the links from every budget's categories/items so they're treated as
          // brand-new the next time they're synced, instead of pointing at nothing.
          let plans = s.plans.map((b) => ({
            ...b,
            categories: (b.categories || []).map((c) => ({
              ...c,
              categoryId: undefined,
              items: (c.items || []).map((it) => ({ ...it, categoryId: undefined })),
            })),
            incomeItems: (b.incomeItems || []).map((it) => ({ ...it, categoryId: undefined })),
          }));
          let categories = [];
          // Re-mirror the active budget right away so its category badges don't
          // disappear until the next reload.
          const active = plans.find((b) => b.active);
          if (active) {
            const synced = syncBudgetCategories(active, categories);
            categories = synced.categories;
            plans = plans.map((b) => (b.id === active.id ? synced.budget : b));
          }
          return { ...s, categories, transactions, plans };
        });
        setConfirmDialog(null);
      },
    });
  };

  // Redistributes every category's color from scratch, spreading them out evenly
  // across CAT_PALETTE. Purely cosmetic and non-destructive, so unlike the other
  // maintenance actions this runs immediately without a confirmation dialog, and
  // can be run as many times as you like. Color lives only on the Category record
  // itself (see recolorCategoryAndChildren / syncBudgetCategories), so unlike an
  // earlier version of this function, there's no separate per-budget color copy
  // that also needs sweeping here to stay in sync - updating s.categories is the
  // whole update.
  const refreshCategoryColors = () => {
    setState((s) => {
      const { categories, changedCount } = redistributeCategoryColors(s.categories);
      return changedCount ? { ...s, categories } : s;
    });
  };

  const requestResetSampleData = () => {
    setConfirmDialog({
      title: "Reset sample/default data?",
      message: "This will permanently delete all of your accounts, transactions, categories, budgets, bills, goals, and temporary accounts, replacing them with Amble's starter data. Your appearance and currency preferences are kept. This can't be undone.",
      confirmLabel: "Reset data",
      onConfirm: () => {
        snapshotFirst("before-reset");
        setState((s) => ({ ...defaultState(), currency: s.currency }));
        setConfirmDialog(null);
      },
    });
  };

  const requestFactoryReset = () => {
    setConfirmDialog({
      title: "Factory reset application?",
      message: "This will permanently erase everything, including all accounts, transactions, categories, budgets, bills, goals, and temporary accounts, and reset your appearance and currency preferences, returning Amble to a fresh install. This can't be undone.",
      confirmLabel: "Factory reset",
      onConfirm: () => {
        snapshotFirst("before-reset");
        setState(defaultState());
        setThemeMode("system");
        setView("dashboard");
        setConfirmDialog(null);
      },
    });
  };

  const { netWorth, totalDebt, totalAssets, cash } = accountTotals(state.accounts, balances);
  const footerMetrics = {
    netWorth: { label: "Net worth", value: netWorth },
    debt: { label: "Debt", value: totalDebt },
    cash: { label: "Cash", value: cash },
    totalAssets: { label: "Total assets", value: totalAssets },
    netThisMonth: { label: "Net this month", value: netThisMonth },
  };
  const footerMetric = footerMetrics[sidebarPrefs.footerMetric] || footerMetrics.netWorth;
  const orderedSidebarSections = sidebarPrefs.order.map((id) => sidebarSections.find((section) => section.id === id)).filter(Boolean);
  const visibleSidebarSections = orderedSidebarSections.filter((item) => sidebarPrefs.visible[item.id]);
  const shortcutTabs = visibleSidebarSections.map((item) => ({ id: item.id, label: item.label })); // what the number keys open, in order
  const shortcutKeyFor = (id) => navShortcutKey(shortcutTabs.map((tab) => tab.id), id);
  // Where the dragged tab would land relative to the one it is over: dragging down
  // drops after it, dragging up drops before it (matches how reorderSidebarSection moves it).
  const navDropSide = (id) => {
    if (!navDragId || navOverId !== id || navDragId === id) return "";
    const ids = visibleSidebarSections.map((item) => item.id);
    return ids.indexOf(navDragId) < ids.indexOf(id) ? "after" : "before";
  };
  const endNavDrag = () => { setNavDragId(null); setNavOverId(null); };
  const orderedStatusSections = statusPrefs.order.map((id) => STATUS_SECTIONS.find((section) => section.id === id)).filter(Boolean);

  return (
    <div className={`app-root${darkMode ? " dark" : ""}`}>
      <div className={`app-shell${popoutView ? " app-shell-popout" : ""}`}>
        {!popoutView && (
          <aside className="sidebar">
            {accents?.corner && <SidebarCorner name={accents.corner} />}
            <div className="brand">
              <div className="brand-mark">${accents?.logo && <LogoAccent name={accents.logo} />}</div>
              <div className="brand-text">
                <div className="brand-name">AMBLE</div>
                <div className="brand-sub">personal finance</div>
              </div>
            </div>
            <nav
              className={`nav${navDragId ? " nav-dragging" : ""}`}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setNavOverId(null); }}
            >
              {visibleSidebarSections.map((item) => {
                const side = navDropSide(item.id);
                return (
                  <button
                    key={item.id}
                    aria-keyshortcuts={shortcutKeyFor(item.id) || undefined}
                    className={`nav-item ${view === item.id ? "active" : ""}${navDragId === item.id ? " nav-item-dragging" : ""}${side ? ` nav-item-drop-${side}` : ""}`}
                    onClick={() => setView(item.id)}
                    draggable
                    onDragStart={(e) => {
                      setNavDragId(item.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", item.id);
                    }}
                    onDragEnd={endNavDrag}
                    onDragOver={(e) => {
                      if (!navDragId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setNavOverId(item.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (navDragId && navDragId !== item.id) reorderSidebarSection(navDragId, item.id);
                      endNavDrag();
                    }}
                  >
                    <item.icon size={18} /> <span>{item.label}</span>
                    {item.id === "taxes" && taxInfo && (
                      <span className="nav-tax-badge" title={taxInfo.label} aria-label={taxInfo.label}>{taxInfo.badge}</span>
                    )}
                    {openPopoutViews.includes(item.id) && (
                      <span className="nav-popout-dot" title="Popped out in its own window" aria-label="Popped out in its own window" />
                    )}
                    {sidebarPrefs.showNumbers && shortcutKeyFor(item.id) && <span className="nav-shortcut-hint" aria-hidden="true">{shortcutKeyFor(item.id)}</span>}
                  </button>
                );
              })}
            </nav>
            <div className="sidebar-footer">
              {accents && <SidebarShelf items={accents.shelf} />}
              <div>
                <div className="nw-label">{footerMetric.label}</div>
                <div className="nw-value">{fmt(footerMetric.value)}</div>
              </div>
              <button className="icon-btn" onClick={() => setSidebarModalOpen(true)} title="Customize sidebar" aria-label="Customize sidebar"><Sliders size={16} /></button>
            </div>
          </aside>
        )}

        <main className="main">
          <header className="topbar">
            <div className="topbar-title">
              <h1 className="view-title">{VIEW_TITLES[effectiveView]}{accents?.title && <TitleAccent name={accents.title} />}</h1>
              {effectiveView === "taxes" && taxInfo && (
                <span className="tax-countdown-pill"><CalendarClock size={14} aria-hidden="true" /> {taxInfo.label}</span>
              )}
            </div>
            <div className="topbar-actions">
              <button
                className={`icon-btn hide-amounts-btn${hideAmounts ? " is-on" : ""}`}
                onClick={() => setHideAmounts((hidden) => !hidden)}
                aria-pressed={hideAmounts}
                aria-label="Hide amounts"
                title={hideAmounts ? "Amounts are hidden - click to show them" : "Hide amounts (show every amount as ###.##)"}
              >
                {hideAmounts ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              {effectiveView === "dashboard" && (
                <button className="btn btn-ghost" onClick={() => setWidgetModalOpen(true)}><Sliders size={16} /> Customize</button>
              )}
              {effectiveView === "status" && (
                <button className="btn btn-ghost" onClick={() => setStatusModalOpen(true)}><Sliders size={16} /> Customize</button>
              )}
              {effectiveView !== "more" && effectiveView !== "budgets" && effectiveView !== "tools" && effectiveView !== "plan" && effectiveView !== "taxes" && (
                <button className="btn btn-primary" onClick={() => setTxModal({})}><Plus size={16} /> Add transaction</button>
              )}
              {!popoutView && (
                <button
                  className={`icon-btn ${openPopoutViews.includes(effectiveView) ? "popout-open" : ""}`}
                  onClick={() => openPopout(effectiveView)}
                  title={openPopoutViews.includes(effectiveView) ? `${VIEW_TITLES[effectiveView]} is popped out - click to focus that window` : `Pop out ${VIEW_TITLES[effectiveView]} into its own window`}
                  aria-label="Pop out view"
                >
                  <ExternalLink size={16} />
                </button>
              )}
              {popoutView && (
                <button className="btn btn-ghost" onClick={returnToMain} title="Close this window and return to the main Amble window">
                  <ArrowLeft size={16} /> Back to main window
                </button>
              )}
            </div>
          </header>
          {saveStatus.state === "error" && (
            <div className="inline-error" role="alert" style={{ margin: "12px 24px 0", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ flex: 1 }}>
                <strong>Amble couldn't save your latest changes</strong> because {saveStatus.message}. Your data is still safe on screen - keep Amble open and export a backup now. It keeps retrying automatically.
              </span>
              <button className="btn btn-ghost btn-sm" onClick={() => persistenceRef.current && persistenceRef.current.retry()}>Retry now</button>
              <button className="btn btn-ghost btn-sm" onClick={exportJSON}>Export backup</button>
            </div>
          )}
          {!popoutView && <UpdateBanner />}
          {notice && (
            <div className={notice.tone === "info" ? "recovery-ok" : "inline-error"} role="status" style={{ margin: "12px 24px 0", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ flex: 1 }}>{notice.text}</span>
              {notice.items && notice.items.length > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={() => exportQuarantineItems(notice.items)}>Export set-aside records</button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => setNotice(null)}>Dismiss</button>
            </div>
          )}
          <div className="content" ref={contentRef}>
            <ErrorBoundary
              name="screen"
              resetKey={effectiveView}
              fallback={({ error, reset }) => <ViewCrashCard error={error} onRetry={reset} onGoHome={popoutView ? undefined : () => setView("dashboard")} />}
            >
            {/* The calculators, tax guide and More screen load on first open (see the lazy() imports at the top);
                this keeps the sidebar and everything around them on screen while that happens. */}
            <Suspense fallback={<div style={{ padding: 24 }}><Loader2 className="spin" size={18} /></div>}>
            {effectiveView === "dashboard" && (
              <Dashboard
                cardAccent={accents?.card ?? null}
                accounts={state.accounts}
                categories={state.categories}
                transactions={state.transactions}
                balances={balances}
                budgets={state.plans}
                onGoTx={() => { setView("accounts"); setAccModal({}); }}
                onNavigate={setView}
                widgets={dashboardWidgets}
                onCustomize={() => setWidgetModalOpen(true)}
              />
            )}
            {effectiveView === "transactions" && (
              <TransactionsView accounts={state.accounts} categories={state.categories} transactions={state.transactions} onEdit={setTxModal} onAdd={() => setTxModal({})} onDelete={requestDeleteTransaction} searchInputRef={searchInputRef} />
            )}
            {effectiveView === "accounts" && (
              <AccountsView accounts={state.accounts} balances={balances} onAdd={() => setAccModal({})} onEdit={setAccModal} onReorder={reorderAccount} onViewClosed={() => setClosedAccountsOpen(true)} tempAccounts={state.tempAccounts} onAddTemp={() => setTempModal({})} onEditTemp={setTempModal} onReorderTemp={reorderTempAccount} />
            )}
            {effectiveView === "status" && (
              <StatusView
                categories={state.categories}
                transactions={state.transactions}
                onAdd={() => setCatModal({})}
                onEdit={setCatModal}
                onDelete={requestDeleteCategory}
                budgets={state.plans}
                onEditBudget={setBudgetModal}
                onGoBudgets={() => setView("budgets")}
                sectionOrder={statusPrefs.order}
                sectionVisible={statusPrefs.visible}
                onCustomize={() => setStatusModalOpen(true)}
              />
            )}
            {effectiveView === "budgets" && (
              <BudgetsView
                budgets={state.plans}
                transactions={state.transactions}
                categories={state.categories}
                onAdd={() => setBudgetModal({})}
                onEdit={setBudgetModal}
                onDelete={requestDeleteBudget}
                onSetActive={setActiveBudget}
                onDuplicate={duplicateBudget}
                onReorder={reorderBudget}
              />
            )}
            {effectiveView === "plan" && (
              <PlanView
                activeBudgetId={state.plans.find((b) => b.active)?.id}
                bills={state.bills}
                goals={state.goals}
                accounts={state.accounts}
                categories={state.categories}
                transactions={state.transactions}
                balances={balances}
                onAddBill={() => setBillModal({})}
                onEditBill={(bill, dateKey) => setBillModal({ billId: bill.id, dateKey })}
                onAddGoal={() => setGoalModal({})}
                onEditGoal={setGoalModal}
                onAddContribution={addGoalContribution}
                onMarkPaid={markBillPaid}
                onUnmarkPaid={unmarkBillPaid}
                onAssignTransaction={assignTransactionToBill}
                onLinkTransaction={linkBillTransaction}
              />
            )}
            {effectiveView === "tools" && <ToolsView accounts={state.accounts} balances={balances} transactions={state.transactions} />}
            {effectiveView === "taxes" && <TaxesView />}
            {effectiveView === "more" && (
              <MoreView
                onExportJSON={exportJSON}
                onImportJSON={requestImportJSON}
                onExportCSV={exportTransactionsCSV}
                transactionCount={state.transactions.length}
                themeMode={themeMode}
                onChangeThemeMode={setThemeMode}
                currency={state.currency || "USD"}
                onChangeCurrency={setCurrency}
                accountCount={state.accounts.length}
                budgetCount={state.plans.length}
                categoryCount={state.categories.length}
                onRefreshCategoryColors={refreshCategoryColors}
                dbSizeBytes={dbSizeBytes}
                lastBackupAt={state.lastBackupAt}
                onDeleteAllTransactions={requestDeleteAllTransactions}
                onDeleteAllBudgets={requestDeleteAllBudgets}
                onDeleteAllCategories={requestDeleteAllCategories}
                onResetSampleData={requestResetSampleData}
                onFactoryReset={requestFactoryReset}
                dataInfo={dataInfo}
                backups={backups}
                onOpenDataFolder={openDataFolder}
                onRestoreBackup={requestRestoreBackup}
                quarantineCount={quarantineCount}
                onExportQuarantine={exportStoredQuarantine}
                onClearQuarantine={requestClearQuarantine}
                dashboardWidgets={dashboardWidgets}
                onToggleWidget={toggleWidget}
                sidebarSections={orderedSidebarSections}
                sidebarVisible={sidebarPrefs.visible}
                sidebarFooterMetric={sidebarPrefs.footerMetric}
                sidebarShowNumbers={sidebarPrefs.showNumbers}
                onChangeSidebarShowNumbers={(showNumbers) => setSidebarPrefs((prefs) => ({ ...prefs, showNumbers }))}
                onToggleSidebarSection={toggleSidebarSection}
                onReorderSidebarSection={reorderSidebarSection}
                onChangeSidebarFooterMetric={(footerMetric) => setSidebarPrefs((prefs) => ({ ...prefs, footerMetric }))}
                shortcutTabs={shortcutTabs}
                dynamicPrefs={dynamicPrefs}
                hideAmounts={hideAmounts}
                onChangeHideAmounts={setHideAmounts}
                onChangeDynamicPref={(key, value) => setDynamicPrefs((prefs) => ({ ...prefs, [key]: value }))}
              />
            )}
            </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <ErrorBoundary
        name="dialog"
        resetKey={openModalCount}
        onError={() => { closeAllModals(); setNotice({ tone: "error", text: "That window ran into a problem and was closed. Your data was not changed." }); }}
        fallback={null}
      >
      {txModal !== null && (
        <TransactionModal
          initial={txModal}
          accounts={state.accounts}
          categories={state.categories}
          budgets={state.plans}
          transactions={state.transactions}
          onSave={saveTransaction}
          onClose={() => { setTxModal(null); setPendingBillLink(null); }}
          onDelete={requestDeleteTransaction}
        />
      )}
      {accModal !== null && (
        <AccountModal
          initial={accModal}
          onSave={saveAccount}
          onClose={() => { setAccModal(null); setAccError(""); }}
          onDelete={requestDeleteAccount}
          onCloseAccount={requestCloseAccount}
          onReopenAccount={reopenAccount}
          transactions={state.transactions}
          currentBalance={accModal.id ? balances[accModal.id] : null}
          error={accError}
          onDismissError={() => setAccError("")}
        />
      )}
      {closedAccountsOpen && (
        <ClosedAccountsModal
          accounts={state.accounts.filter((a) => a.closed)}
          balances={balances}
          onReopen={reopenAccount}
          onEdit={(a) => { setClosedAccountsOpen(false); setAccModal(a); }}
          onClose={() => setClosedAccountsOpen(false)}
        />
      )}
      {catModal !== null && (
        <CategoryModal initial={catModal} categories={state.categories} onSave={saveCategory} onClose={() => setCatModal(null)} onDelete={requestDeleteCategory} />
      )}
      {budgetModal !== null && (
        <BudgetModal
          initial={budgetModal}
          transactions={state.transactions}
          budgets={state.plans}
          categories={state.categories}
          onSave={saveBudget}
          onClose={() => setBudgetModal(null)}
          onDelete={requestDeleteBudget}
          onRecolorCategory={recolorBudgetCategory}
        />
      )}
      {billModal !== null && (!billModal.billId || modalBill) && (
        <BillModal
          key={billModal.billId || "new"}
          initial={modalBill || {}}
          occurrenceDate={billModal.dateKey}
          bills={state.bills}
          transactions={state.transactions}
          accounts={state.accounts}
          categories={state.categories}
          budgets={state.plans}
          onSave={saveBill}
          onClose={() => setBillModal(null)}
          onDelete={(id, scope, dateKey) => (scope ? deleteBill(id, scope, dateKey) : requestDeleteBill(id))}
          onMarkPaid={markBillPaid}
          onUnmarkPaid={unmarkBillPaid}
          onLinkTransaction={linkBillTransaction}
          onAssignTransaction={(bill, dateKey) => { setBillModal(null); assignTransactionToBill(bill, dateKey); }}
        />
      )}
      {goalModal !== null && (
        <GoalModal
          initial={goalModal}
          accounts={state.accounts}
          onSave={saveGoal}
          onClose={() => setGoalModal(null)}
          onDelete={requestDeleteGoal}
        />
      )}
      {tempModal !== null && (
        <TempAccountModal
          initial={tempModal}
          onSave={saveTempAccount}
          onClose={() => setTempModal(null)}
          onDelete={requestDeleteTempAccount}
          onToggleSettled={toggleTempSettled}
        />
      )}
      {widgetModalOpen && (
        <WidgetSettingsModal widgets={dashboardWidgets} onToggle={toggleWidget} onClose={() => setWidgetModalOpen(false)} />
      )}
      {sidebarModalOpen && (
        <SidebarSettingsModal
          sections={orderedSidebarSections}
          visible={sidebarPrefs.visible}
          footerMetric={sidebarPrefs.footerMetric}
          onToggle={toggleSidebarSection}
          onReorder={reorderSidebarSection}
          onChangeMetric={(footerMetric) => setSidebarPrefs((prefs) => ({ ...prefs, footerMetric }))}
          onClose={() => setSidebarModalOpen(false)}
        />
      )}
      {statusModalOpen && (
        <StatusSettingsModal
          sections={orderedStatusSections}
          visible={statusPrefs.visible}
          onToggle={toggleStatusSection}
          onReorder={reorderStatusSection}
          onClose={() => setStatusModalOpen(false)}
        />
      )}
      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} tabs={shortcutTabs} />
      )}
      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel={confirmDialog.confirmLabel}
          tone={confirmDialog.tone}
          hideCancel={confirmDialog.hideCancel}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
      </ErrorBoundary>
    </div>
  );
}
