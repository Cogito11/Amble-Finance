import React, { useState, useRef } from "react";
import {
  Trash2, AlertCircle, Download, Upload, FileSpreadsheet, Repeat, RefreshCw, Check, Github, Globe, X, ScrollText, ExternalLink
} from "lucide-react";
import { ShortcutsList } from "../common/Shortcuts";
import { WidgetToggleList } from "../common/WidgetToggleList";
import { BackupList } from "../common/BackupList";
import { APP_INFO, MORE_TABS, THEME_MODE_OPTIONS } from "../../constants";
import { CURRENCIES, fmtDateTime, formatBytes } from "../../utils/format";
import { AutoUpdateRow, UpdatesRow } from "../common/UpdateControls";
import { SidebarSettingsForm } from "../common/SidebarSettingsForm";

// Full patch notes history, most recent first. Keep in sync with Patch notes.md.
const PATCH_NOTES = [
  {
    version: "1.8.0",
    items: [
      "Added **Temporary accounts** to the bottom of the **Accounts** page, a place to keep track of gift cards, money you're owed, money you owe, and anything else that doesn't belong in a real account.",
      "Each one shows what's left, a progress bar, and when it expires or is due. Use **Subtract** to take off a purchase or a payment, and a record settles itself when it reaches zero. Settled ones can be shown again or reopened any time.",
      "Temporary accounts are kept separate, so they never change your account balances or net worth. They are included in backups, and old backups still import.",
    ],
  },
  {
    version: "1.7.9",
    items: [
      "**General categories** can now be itemized like budget categories. Choose **Itemized** when adding or editing one and they will show an arrow on the **Status** page to view their sub expenses.",
      "**Transactions** can now be itemized, for example to list everything bought in one big purchase. Open a transaction and choose **Itemize**, then use the arrow beside its name to see the items.",
      "Names in the transaction and category lists now line up whether or not a row can be expanded.",
      "Fixed an issue related to editing a transaction after its category had been converted to an itemized category.",
      "Fixed an issue where hitting enter while focused on a transactions delete button would not delete.",
    ],
  },
  {
    version: "1.7.8",
    items: [
      "Added **Dynamic Elements** to **More** > **Settings**, with separate **On** / **Off** switches for **Holiday Accents** and **Tax Day Countdown**. Both are on by default.",
      "Implemented **Holiday Accents** that add small seasonal touches to the Amble logo, the sidebar and the **Net worth** card around Christmas, Thanksgiving, Halloween, New Year, Lunar New Year, Valentine's Day, St. Patrick's Day, Easter, the Fourth of July and the first week of autumn.",
      "A new **Tax Day Countdown** that shows the days left on the until tax day on the **Taxes** tab and next to the **Taxes** title from March 15 until Tax Day. It follows the real filing deadline.",
      "Added a **Hide amounts** feature, an eye button at the top of every page (also under **More** > **Settings**) that replaces every money amount with **###.##**, so any personal values are hidden. It stays on between launches until you turn it off.",
      "Bills in the **Plan** tab can now be saved without an amount. They show a **-** instead of $0.00 until a payment is linked to them, then the individual occurance will have an amount.",
      "Removed the description text below the **Automatically Check for Updates** setting.",
      "The option to link transactions to bills no longer shows a **show more** button after **show all** is clicked, it now loads in all by default.",
    ],
  },
  {
    version: "1.7.7",
    items: [
      "Added a **Year** view to the **Plan** tab as a new format for bill tracking with one row per bill and one column per month, so a whole year of bills is visible at a glance. Use the **Calendar** / **Year** switch at the top of Plan to change views.",
      "The **Link transaction** option for bills now suggests the most likely payment first, putting a transaction with the same amount close to the due date at the top. Before, only the 6 nearest dates were offered, so the right transaction could be missing.",
      "Added **Show all transactions** with a search box to the link transaction picker, so any transaction that isn't already linked to a bill can be found, including ones from other accounts.",
      "Transfers, like credit card payments, can now be linked to bills.",
      "The link picker now scrolls into view when it opens, and pressing Escape closes it without closing the bill window.",
    ],
  },
  {
    version: "1.7.6",
    items: [
      "Amble's styles are now stored in a stylesheet instead of being embedded in the application code, to improve load speed and efficiency. Four unused style rules were also removed.",
      "The **Tools**, **Taxes**, and **More** sections and the Dashboard charts are now loaded when they are first needed instead of at startup, to reduce the initial load size and speed up launch.",
      "Budget category **Spent** values and account balances are now calculated with one pass through the user's transactions instead of a separate pass for every category row or account.",
      "Money and date values now use one formatter instead of setting up a new formatter for every value.",
      "Hidden Dashboard widgets no longer perform any work, and unchanged data is no longer recalculated on every Dashboard redraw.",
      "The **Income vs. expenses trend** widget now uses a single pass instead of one for each month, the **Recent transactions** widget now finds the newest transactions in a single pass instead of sorting every transaction, and the **Net worth trend** widget now calculates its values more efficiently.",
      "The **Status** page now uses the same \"last 30 days by category\" data as the Dashboard, and looks up categories from a table built once instead of searching the full category list for every transaction.",
      "Saving now waits 300 ms after a change before writing to disk, and any changes made in that time are combined into a single write. Closing or minimizing the window still saves immediately.",
      "Database size is now only calculated when **More** is open and when the data changes, instead of being recalculated on every redraw of the app, even when out of view.",
      "Repeating bills now jump to the latest iteration instead of walking through every step.",
      "The transaction window now uses a simplified calculation for the \"remaining in category\" preview, to avoid extra passes through the user's transactions.",
      "Several lookups are now built once instead of on every keystroke or redraw: bills now look up accounts, categories, and transactions directly by ID, CSV exports look up account and category names from tables, budget search uses searchable text built once, the \"transaction\" income type in budgets uses a list built once, and the sidebar list is built once.",
      "Fixed a bug causing keyboard shortcuts to use old data, and pressing Escape now closes the **Status** page's customize menu.",
      "The Dashboard now uses the user's chosen currency, and the **Status** page now always remembers the user's preference between budget and last 30 days.",
      "Removed dead code, functions, imports, and leftover variables, and merged duplicate code into shared functions and common resources.",
    ],
  },
  {
    version: "1.7.5",
    items: [
      "Added the **Taxes** sidebar tab, a searchable guide to common IRS forms.",
      "Each form explains what it's for, who uses it, and when, with links to download the PDF, read how to fill it out, and open its page on IRS.gov.",
      "Tap **Not sure what you need?** to open a finder that suggests the right forms for everyday situations like selling stocks, freelancing or needing more time to file.",
      "Use the dropdown next to the search box to show only forms you file, receive, or hand over.",
      "The links open IRS.gov in your web browser. Amble itself never contacts the IRS.",
      "The number keys now open the tabs in your sidebar, in your order, so hiding or reordering a tab changes them to match. You can show a faint number beside each tab (off by default) with **Sidebar shortcut numbers** under Appearance, and the Keyboard Shortcuts list (and the preview you get by holding **?**) always reflect your sidebar.",
      "Every tab, including **Plan** and **Taxes**, now shows in the sidebar on a new install. Hide any you don't use in **Customize sidebar**.",
      "Added a **Sidebar** section to More > Settings, below Dashboard, for choosing which tabs show and in what order.",
      "Added a **Check for updates automatically** switch under the update button in More > About. Turn it off and Amble only looks for updates when you click Check for update.",
      "Tabs added in future updates now appear above **More** in your sidebar instead of below it.",
    ],
  },
  {
    version: "1.7.4",
    items: [
      "Amble is much smaller to download and install.",
      "Amble now includes its own fonts instead of loading them from Google.",
      "The Dashboard now builds the net worth chart in a single pass and only recalculates it when your data changes.",
      "Balances and this month's net are no longer recalculated on every screen update.",
    ],
  },
  {
    version: "1.7.3",
    items: [
      "Added in-place updates for supported install types.",
      "When a new version is available, a banner appears to download it and restart to apply, with no new installer needed.",
      "Amble now checks for new versions shortly after it starts and every few hours while it's open.",
      "A downloaded update installs automatically the next time you close Amble if you choose **Later**.",
      "The **Check for update** button in the About section can now download and install an update directly.",
      "In-place updates work with the Windows installer, Linux AppImage, and Linux .deb. Windows portable and macOS still require download.",
      "Cleaned up the README so it's shorter and easier to follow.",
    ],
  },
  {
    version: "1.7.2",
    items: [
      "Added the option for quarterly and semi annually repeating bills.",
      "Added automatic backups of user data, which can be restored or found from the **Data** tab in More.",
      "Data is now saved more safely, and Amble warns if a change can't be saved and keeps trying.",
      "Changes made in a popped-out window and the main window are now combined instead of overwriting each other.",
      "Damaged or unreadable data no longer crashes the app or gets overwritten, and a recovery screen lets you restore a backup.",
      "Importing a backup now checks the file and tells you what it contains before replacing anything.",
      "Fixed small rounding errors that could leave a paid-off card showing debt or stop a fully funded goal from completing.",
      "Fixed monthly repeating budgets ending on the wrong day, or keeping an old repeat day after the start date was changed.",
      "Fixed bills adding transactions to last month's budget category after a budget repeats.",
      "Transactions can no longer be saved without a date, and any existing ones are flagged at the top of the transactions list.",
    ],
  },
  {
    version: "1.7.1",
    items: [
      "Fixed a bug causing the add account button to be shorter than all other accounts.",
      "Added an optional notes field to accounts and transactions.",
      "Changed the reorder icons in the sidebar and status edit menus to 3 horizontal lines.",
      "Added the ability to drag and drop sidebar sections directly in the sidebar to reorder them.",
      "Added a search bar to the budgets view.",
      "When no bills or goals are present, their lists will now show a button to create one.",
      "Fixed a bug that would cause budget categories to read as over spent when they were at 0.00 left.",
    ],
  },
  {
    version: "1.7.0",
    items: [
      "Added the **Plan** sidebar tab with a calendar for bills, income, and goals.",
      "Added recurring and one-time bills and income entries.",
      "Bills can be marked as complete manually or linked to a transaction.",
      "Added account balance goals with target dates and progress tracking.",
      "Fixed a bug where the transaction list scroll bar would fall out of sync with the cursor.",
      "Fixed an issue that would cause the transaction list to jitter while at rest.",
    ],
  },
  {
    version: "1.6.8",
    items: [
      "Transaction searching no longer attempts to query after every keystroke.",
      "Only the transactions in view are rendered in the transactions list for better performance.",
      "The budgets view now has a limit on how many budgets it will show per page for better performance.",
      "The More section now contains a patch notes log",
    ],
  },
  {
    version: "1.6.7",
    items: [
      "Fixed category colors becoming out of sync with sub-expense colors.",
      "Fixed category color refreshes from Settings not updating everywhere.",
      "Category and sub-expense colors remain synchronized.",
    ],
  },
  {
    version: "1.6.6",
    items: [
      "Spending by Category now works without a selected budget, showing the past 30 days of spending.",
      "Added a **Check for Updates** button to the About section.",
      "Added more category color options.",
    ],
  },
  {
    version: "1.6.5",
    items: [
      "Added reordering for budget sub-expenses and income entries.",
      "Budget income entries can be linked directly to specific income transactions.",
      "Improved the Allocated vs. Spent widget with category-specific colors.",
      "Improved Status page visual consistency.",
      "Gauges widget now appears second by default.",
      "Closed accounts no longer appear in the Accounts filter.",
      "Restored the optional Edit button on budget cards.",
    ],
  },
  {
    version: "1.6.4",
    items: [
      "Spending Breakdown now shows every transaction for a selected category.",
      "Allocated vs. Spent widget now includes sub-expense status for itemized categories.",
      "Clicking outside an open filter menu closes it.",
      "Account deletion errors now appear directly in the Edit Account modal.",
      "Improved rolling budgets to use the past 30 days when no dates are specified.",
      "Fixed categories not appearing for transactions assigned to inactive budgets.",
      "Fixed backup timestamps being updated when an export was canceled or not saved.",
      "Refined Status page widgets and internal Budget/Status naming.",
    ],
  },
  {
    version: "1.6.3",
    items: [
      "Accounts, transactions, and budgets can now be edited by clicking anywhere on their cards/rows.",
      "Account editing now shows recent transactions.",
      "Edit modal headers and footers now remain fixed while scrolling.",
      "Removed dedicated Edit buttons from accounts, budgets, and transactions.",
      "Removed unnecessary Delete buttons from accounts.",
    ],
  },
  {
    version: "1.6.2",
    items: [
      "Added customization to Status page.",
      "Added Budget Progress Bar, Spending Breakdown, and Allocated vs. Spent widgets to status page.",
      "Added custom colors for budget categories.",
      "Category colors appear on the Status page and are preserved when budgets are duplicated.",
      "The ability to close accounts has now been implemented.",
      "Added a View Status shortcut to the Dashboard Gauges widget.",
    ],
  },
  {
    version: "1.6.1",
    items: [
      "Added UI indicators when a pop-out window is active.",
      "Sidebar tabs with active pop-outs show a green dot.",
      "The sidebar button changes to green and indicates when a pop-out is already open.",
    ],
  },
  {
    version: "1.6.0",
    items: [
      "Added **Pop Out Views**, allowing sidebar tabs to open in separate windows.",
      "Added income categories to budgets.",
      "Sidebar cash balance now includes Checking and Savings accounts.",
      "Rearranged the budget edit menu.",
      "Added tooltips to Income and Budget Categories sections.",
    ],
  },
  {
    version: "1.5.0",
    items: [
      "Transaction category selection now shows the amount remaining in the associated budget.",
      "Transaction descriptions automatically use the selected category when no description is entered.",
      "Added **Refresh Category Colors** button to Settings.",
      "Updated the category color palette.",
      "Restricted Amble Finance to a single application window.",
      "Added an automated GitHub Actions release pipeline for supported platforms and architectures.",
      "Fixed an issue that cause launching a second instance to appear as if it erased application data.",
      "Fixed new transactions appearing in the wrong position in the transaction list.",
    ],
  },
  {
    version: "1.4.0",
    items: [
      "Added **Cash, Asset, and Loan** account types.",
      "Added customizable sidebar sections, ordering, and bottom value.",
      "Added per-column transaction filtering.",
      "Improved tool data-source selection.",
      "Added an initial Monthly Payment value to the Credit Card Interest Calculator.",
      "Added a **Reset Filters** button for transactions.",
    ],
  },
  {
    version: "1.3.0",
    items: [
      "Added a **Tools** section with financial planning calculators.",
      "Added Compound Interest, Savings Goal, Net Worth Projection, 50/30/20 Budget Rule, Emergency Fund, Recurring Spending Audit, Debt Payoff, Credit Card Interest, and Loan/Mortgage Payoff calculators.",
      "Some calculators can automatically use data from existing accounts and transactions.",
      "Added optional account interest rates for supported calculations.",
      "Added accessibility labels to icon-only buttons.",
      "Reorganized source code for maintainability.",
      "Fixed outdated Last Backup timestamps in exported backups.",
    ],
  },
  {
    version: "1.2.0",
    items: [
      "Budgets can now be rearranged",
      "Repeated budgets now appear at the top of the budget list",
      "Added warnings when a budget will repeat before its end date",
      "Budgets will now still repeat even when inactive and hand off repeat functionality to the duplicated budget",
      "Added safeguards for repeating budgets on dates that dont appear in every month like the 31st",
      "Repeated budgets now have repeated appended to their name",
      "The budget widget now shows percentage values",
      "Added account reordering with drag and drop",
      "The accounts widget now only shows the first 3 accounts",
      "Fixed timezone issue with defailt calendar date selector",
      "Fixed an issue where repeat budgets showed the wrong start and end dates",
    ],
  },
  {
    version: "1.1.0",
    items: [
      "Added budget category reordering.",
      "Implemented configurable intervals for repeating budgets",
      "Added an **Account** column to the Transactions dashboard widget.",
      "Improved transaction-table alignment.",
      "Website and GitHub links now open in the system's default browser.",
      "Application version information is now pulled directly from `package.json`.",
    ],
  },
  {
    version: "1.0.0",
    items: [
      "First official release of Amble Finance.",
      "Added checking, savings, and credit-card account management.",
      "Added income, expense, and transfer transactions.",
      "Added transaction search and filtering.",
      "Added JSON backups and CSV exports.",
      "Added keyboard shortcuts.",
      "Local-first architecture with no accounts or cloud sync.",
      "Added Windows, macOS, and Linux support.",
    ],
  },
];

// Renders a patch note line, turning **bold** markdown spans into <strong> so
// the exact wording from Patch notes.md is preserved without showing asterisks.
function PatchNoteText({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

// The switches in Settings > Dynamic Elements. `key` matches the saved preference (see normalizeDynamicPrefs).
const DYNAMIC_ROWS = [
  { key: "holidayAccents", label: "Holiday Accents", description: "Small seasonal touches on the logo, sidebar and Net worth card, like a Santa hat in December." },
  { key: "taxCountdown", label: "Tax Day Countdown", description: "Days left until Tax Day, shown on the Taxes tab from mid-March to April 15." },
];

export function MoreView({
  onExportJSON, onImportJSON, onExportCSV, transactionCount, themeMode, onChangeThemeMode,
  currency, onChangeCurrency, accountCount, budgetCount, categoryCount, onRefreshCategoryColors,
  dbSizeBytes, lastBackupAt,
  onDeleteAllTransactions, onDeleteAllBudgets, onDeleteAllCategories, onResetSampleData, onFactoryReset,
  dataInfo = null, backups = [], onOpenDataFolder, onRestoreBackup,
  quarantineCount = 0, onExportQuarantine, onClearQuarantine,
  dashboardWidgets, onToggleWidget,
  sidebarSections = [], sidebarVisible = {}, sidebarFooterMetric = "netWorth", sidebarShowNumbers = false, onChangeSidebarShowNumbers,
  onToggleSidebarSection, onReorderSidebarSection, onChangeSidebarFooterMetric,
  shortcutTabs = [],
  dynamicPrefs = { holidayAccents: true, taxCountdown: true }, onChangeDynamicPref,
  hideAmounts = false, onChangeHideAmounts,
}) {
  const [tab, setTab] = useState("settings");
  const fileInputRef = useRef(null);
  const [showAllPatchNotes, setShowAllPatchNotes] = useState(false);

  // Brief visual feedback for the "Refresh" color button: the icon spins for a
  // moment, then flips to a checkmark + "Refreshed" before settling back to idle.
  // Runs on a timer rather than waiting on the actual state update since the color
  // shuffle itself is effectively instant - this is purely to confirm to the user
  // that their click registered and did something.
  const [colorRefreshState, setColorRefreshState] = useState("idle"); // idle | spinning | done
  const colorRefreshTimerRef = useRef(null);

  const handleRefreshColors = () => {
    onRefreshCategoryColors();
    clearTimeout(colorRefreshTimerRef.current);
    setColorRefreshState("spinning");
    colorRefreshTimerRef.current = setTimeout(() => {
      setColorRefreshState("done");
      colorRefreshTimerRef.current = setTimeout(() => setColorRefreshState("idle"), 1100);
    }, 450);
  };

  return (
    <div className="more-view">
      <div className="seg more-tabs">
        {MORE_TABS.map((t) => (
          <button key={t.id} type="button" className={`seg-btn ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === "settings" && (
        <div className="card">
          <div className="card-title">Appearance</div>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">Theme</div>
              <div className="settings-desc">Choose a theme, or match your system setting automatically.</div>
            </div>
            <div className="seg theme-mode-seg" role="group" aria-label="Appearance">
              {THEME_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${themeMode === opt.id ? "active" : ""}`}
                  onClick={() => onChangeThemeMode(opt.id)}
                  title={opt.label}
                >
                  <opt.icon size={14} /> {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">Currency</div>
              <div className="settings-desc">Amounts throughout Amble will be displayed in this currency.</div>
            </div>
            <select className="select" value={currency} onChange={(e) => onChangeCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.symbol} {c.code} ({c.name})</option>
              ))}
            </select>
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">Sidebar shortcut numbers</div>
              <div className="settings-desc">Show the number key that opens each tab beside it in the sidebar. The keys work either way.</div>
            </div>
            <div className="seg theme-mode-seg" role="group" aria-label="Sidebar shortcut numbers">
              {[[true, "On"], [false, "Off"]].map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className={`seg-btn ${sidebarShowNumbers === value ? "active" : ""}`}
                  aria-pressed={sidebarShowNumbers === value}
                  onClick={() => onChangeSidebarShowNumbers && onChangeSidebarShowNumbers(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">Hide amounts</div>
              <div className="settings-desc">Show every amount as ###.## so no one can tell its size. The eye button at the top of each page does the same.</div>
            </div>
            <div className="seg theme-mode-seg" role="group" aria-label="Hide amounts">
              {[[true, "On"], [false, "Off"]].map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className={`seg-btn ${hideAmounts === value ? "active" : ""}`}
                  aria-pressed={hideAmounts === value}
                  onClick={() => onChangeHideAmounts && onChangeHideAmounts(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-row" style={{ borderBottom: "none", paddingBottom: 0, marginBottom: 0 }}>
            <div>
              <div className="settings-row-label">Category colors</div>
              <div className="settings-desc">Re-assigns colors across your categories, spreading them out evenly. Run it as often as you'd like.</div>
            </div>
            <button className="btn btn-ghost" onClick={handleRefreshColors}>
              {colorRefreshState === "done" ? <Check size={14} /> : <RefreshCw size={14} className={colorRefreshState === "spinning" ? "spin" : ""} />}
              {" "}{colorRefreshState === "done" ? "Refreshed" : "Refresh"}
            </button>
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="card">
          <div className="card-title">Dynamic Elements</div>
          <p className="settings-desc">Small elements that change with the date. Each one can be turned off on its own.</p>
          {DYNAMIC_ROWS.map((row, index) => (
            <div
              key={row.key}
              className="settings-row"
              style={index === DYNAMIC_ROWS.length - 1 ? { borderBottom: "none", paddingBottom: 0, marginBottom: 0 } : undefined}
            >
              <div>
                <div className="settings-row-label">{row.label}</div>
                <div className="settings-desc">{row.description}</div>
              </div>
              <div className="seg theme-mode-seg" role="group" aria-label={row.label}>
                {[[true, "On"], [false, "Off"]].map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    className={`seg-btn ${dynamicPrefs[row.key] === value ? "active" : ""}`}
                    aria-pressed={dynamicPrefs[row.key] === value}
                    onClick={() => onChangeDynamicPref && onChangeDynamicPref(row.key, value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "settings" && (
        <div className="card">
          <div className="card-title">Dashboard</div>
          <p className="settings-desc">Choose which widgets appear on your dashboard. Hidden widgets keep their data so nothing is deleted.</p>
          <WidgetToggleList widgets={dashboardWidgets || {}} onToggle={onToggleWidget} />
        </div>
      )}

      {tab === "settings" && sidebarSections.length > 0 && (
        <div className="card">
          <div className="card-title">Sidebar</div>
          <SidebarSettingsForm
            sections={sidebarSections}
            visible={sidebarVisible}
            footerMetric={sidebarFooterMetric}
            onToggle={onToggleSidebarSection}
            onReorder={onReorderSidebarSection}
            onChangeMetric={onChangeSidebarFooterMetric}
          />
        </div>
      )}

      {tab === "data" && (
        <>
          <div className="card">
            <div className="card-title">Storage</div>
            <div className="about-details">
              <div className="about-row"><span className="muted">Database size</span><span>{formatBytes(dbSizeBytes)}</span></div>
              <div className="about-row"><span className="muted">Transactions</span><span>{transactionCount.toLocaleString()}</span></div>
              <div className="about-row"><span className="muted">Accounts</span><span>{accountCount.toLocaleString()}</span></div>
              <div className="about-row"><span className="muted">Budgets</span><span>{budgetCount.toLocaleString()}</span></div>
            </div>
          </div>
          <div className="card">
            <div className="card-title">Backup &amp; restore</div>
            <p className="settings-desc">
              Export a full backup of your accounts, categories, transactions, and budgets as a
              JSON file. Use it to move your data to another computer or restore it later. Your
              data never leaves this device on its own.
            </p>
            <div className="about-details">
              <div className="about-row"><span className="muted">Last backup</span><span>{fmtDateTime(lastBackupAt)}</span></div>
            </div>
            <div className="settings-actions">
              <button className="btn btn-ghost" onClick={onExportJSON}><Download size={14} /> Export backup (.json)</button>
              <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}><Upload size={14} /> Import backup (.json)</button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportJSON(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <div className="card">
            <div className="card-title">Spreadsheet export</div>
            <p className="settings-desc">
              Export your {transactionCount} transaction{transactionCount === 1 ? "" : "s"} as a
              CSV file to open in Excel, Numbers, or Google Sheets. This is one-way. It's meant
              for analysis, not as a backup you'd import back in.
            </p>
            <div className="settings-actions">
              <button className="btn btn-ghost" onClick={onExportCSV} disabled={transactionCount === 0}>
                <FileSpreadsheet size={14} /> Export transactions (.csv)
              </button>
            </div>
          </div>
          {dataInfo && (
            <div className="card">
              <div className="card-title">Data location &amp; automatic backups</div>
              <p className="settings-desc">
                Your data is stored as ordinary files in <code style={{ wordBreak: "break-all" }}>{dataInfo.dir}</code>. Amble keeps
                automatic backups there too, so a bad import, a mistake, or a damaged file can be undone. Restoring one never
                deletes anything: your current data is backed up first.
              </p>
              <div className="settings-actions" style={{ marginBottom: 14 }}>
                <button className="btn btn-ghost" onClick={onOpenDataFolder}><ExternalLink size={14} /> Open data folder</button>
              </div>
              <BackupList backups={backups} onRestore={onRestoreBackup} />
            </div>
          )}
          {quarantineCount > 0 && (
            <div className="card">
              <div className="card-title">Set-aside records</div>
              <p className="settings-desc">
                Amble found {quarantineCount} record{quarantineCount === 1 ? "" : "s"} it couldn't read when opening or
                importing your data. Nothing was thrown away: they're saved here so you can export them (for example, to
                recover an amount by hand) or delete them once you're done.
              </p>
              <div className="settings-actions">
                <button className="btn btn-ghost" onClick={onExportQuarantine}><Download size={14} /> Export set-aside records (.json)</button>
                <button className="btn btn-ghost tone-rust" onClick={onClearQuarantine}><Trash2 size={14} /> Delete them</button>
              </div>
            </div>
          )}
          <div className="card">
            <div className="card-title">Data cleanup</div>
            <p className="settings-desc">
              Bulk actions for clearing out data you no longer need. Each of these is permanent
              and cannot be undone. Amble will ask you to confirm first.
            </p>
            <div className="settings-actions">
              <button className="btn btn-ghost tone-rust" onClick={onDeleteAllTransactions} disabled={transactionCount === 0}>
                <Trash2 size={14} /> Delete all transactions
              </button>
              <button className="btn btn-ghost tone-rust" onClick={onDeleteAllBudgets} disabled={budgetCount === 0}>
                <Trash2 size={14} /> Delete all budgets
              </button>
              <button className="btn btn-ghost tone-rust" onClick={onDeleteAllCategories} disabled={categoryCount === 0}>
                <Trash2 size={14} /> Delete all categories
              </button>
              <button className="btn btn-ghost" onClick={onResetSampleData}>
                <Repeat size={14} /> Reset sample/default data
              </button>
            </div>
            <div className="settings-row" style={{ borderTop: "1px solid var(--border)", paddingTop: 14, marginTop: 4, borderBottom: "none", paddingBottom: 0, marginBottom: 0 }}>
              <div>
                <div className="settings-row-label">Factory reset application</div>
                <div className="settings-desc" style={{ margin: 0 }}>Wipes all data and preferences, returning Amble to a fresh install.</div>
              </div>
              <button className="btn btn-danger" onClick={onFactoryReset}><AlertCircle size={14} /> Factory reset</button>
            </div>
          </div>
        </>
      )}

      {tab === "about" && (
        <div className="card about-card">
          <div className="about-brand">
            <div className="brand-mark about-brand-mark">$</div>
            <div>
              <div className="about-app-name">{APP_INFO.name}</div>
              <div className="muted">{APP_INFO.tagline}</div>
            </div>
          </div>
          <div className="about-details">
            <div className="about-row">
              <span className="muted">Version</span>
              <span className="about-version-value">
                {APP_INFO.version}
                <button type="button" className="whats-new-link" onClick={() => setShowAllPatchNotes(true)}>
                  <ScrollText size={12} /> What's new
                </button>
              </span>
            </div>
            <div className="about-row"><span className="muted">Developed By</span><span>{APP_INFO.maintainerName} ({APP_INFO.maintainerHandle})</span></div>
            <div className="about-row">
              <span className="muted">Updates</span>
              <span><UpdatesRow /></span>
            </div>
            <AutoUpdateRow />
          </div>
          <div className="settings-actions about-links">
            <a className="btn btn-ghost" href={APP_INFO.githubUrl} target="_blank" rel="noreferrer"><Github size={14} /> GitHub</a>
            {APP_INFO.websiteUrl && (
              <a className="btn btn-ghost" href={APP_INFO.websiteUrl} target="_blank" rel="noreferrer"><Globe size={14} /> Website</a>
            )}
          </div>
        </div>
      )}

      {showAllPatchNotes && (
        <div className="modal-overlay" onClick={() => setShowAllPatchNotes(false)}>
          <div
            className="modal modal-lg"
            role="dialog"
            aria-modal="true"
            aria-label="Patch notes"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Patch notes</h2>
              <button className="icon-btn" title="Close" aria-label="Close" onClick={() => setShowAllPatchNotes(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              {PATCH_NOTES.map((entry) => (
                <div key={entry.version} className="patch-notes-version-block">
                  <div className="patch-notes-version-title">v{entry.version}</div>
                  <ul className="patch-notes-list">
                    {entry.items.map((item, i) => (
                      <li key={i}><PatchNoteText text={item} /></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="modal-footer" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-ghost" onClick={() => setShowAllPatchNotes(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {tab === "about" && (
        <div className="card">
          <div className="card-title">Keyboard Shortcuts</div>
          <div className="settings-desc" style={{ marginTop: -6 }}>
            Hold <kbd className="kbd">?</kbd> anywhere in the app for a quick preview of these.
          </div>
          <ShortcutsList tabs={shortcutTabs} />
        </div>
      )}
    </div>
  );
}
