// Date logic for the "Dynamic Elements" feature: which holiday accents are showing on a given day, and the
// Tax Day countdown. Everything here is pure (a Date in, plain data out) so it can be tested without a DOM.
//
// All dates are local calendar days (never toISOString - see utils/dates.js for why). A window is inclusive
// at both ends, so "Dec 1 to Dec 26" shows all day on both the 1st and the 26th.

const DAY_MS = 86400000;

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);

/* ------------------------------ floating holidays ------------------------------ */

// 4th Thursday of November.
export function thanksgivingOf(year) {
  const firstOfNov = new Date(year, 10, 1).getDay(); // 0 = Sunday
  const firstThursday = 1 + ((4 - firstOfNov + 7) % 7);
  return new Date(year, 10, firstThursday + 21);
}

// Western (Gregorian) Easter Sunday - the standard Meeus/Jones/Butcher computus.
export function easterOf(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

// Lunar New Year (the first day) is set by the lunar calendar, so it is looked up rather than computed. Intl's
// Chinese calendar is a day out for some years, which is why this is a table. Years outside it fall back to Intl
// (see below) rather than showing nothing.
const LUNAR_NEW_YEAR = {
  2024: [2, 10], 2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3],
  2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8], 2036: [1, 28], 2037: [2, 15],
  2038: [2, 4], 2039: [1, 24], 2040: [2, 12],
};

function lunarNewYearFromIntl(year) {
  try {
    const fmt = new Intl.DateTimeFormat("en-u-ca-chinese", { month: "numeric", day: "numeric" });
    // Walk January 15 to February 25 for the first day Intl calls month 1, day 1.
    for (let d = new Date(year, 0, 15); d <= new Date(year, 1, 25); d = addDays(d, 1)) {
      const parts = fmt.formatToParts(d);
      const month = parts.find((p) => p.type === "month")?.value;
      const day = parts.find((p) => p.type === "day")?.value;
      if (month === "1" && day === "1") return d;
    }
  } catch (e) { /* no Intl calendar support - show nothing */ }
  return null;
}

export function lunarNewYearOf(year) {
  const known = LUNAR_NEW_YEAR[year];
  return known ? new Date(year, known[0] - 1, known[1]) : lunarNewYearFromIntl(year);
}

/* ------------------------------ holiday accents ------------------------------ */

// Each event says when it runs (`window`, inclusive), which day it is "about" (`peak`, used to break ties when two
// overlap) and which slots it fills. Slots hold the *name* of the artwork; where and how big it is drawn lives
// with the artwork (components/common/SeasonalAccents.jsx).
//   logo   - sits on the Amble logo        corner - sidebar's top-right corner, beside the wordmark
//   shelf  - rests on the sidebar footer   card   - corner of the Net worth card
//   title  - beside the page title
const d = (y, m, day) => new Date(y, m - 1, day);

const EVENTS = [
  {
    id: "christmas",
    peak: (y) => d(y, 12, 25),
    window: (y) => [d(y, 12, 1), d(y, 12, 26)],
    logo: "santaHat", corner: "snow", card: "holly",
    // The pile of presents grows through the month: one box early on, all three from the 17th.
    shelf: (day) => ({ art: "presents", count: day.getDate() >= 17 ? 3 : day.getDate() >= 9 ? 2 : 1 }),
  },
  {
    id: "thanksgiving",
    peak: (y) => thanksgivingOf(y),
    window: (y) => [addDays(thanksgivingOf(y), -13), thanksgivingOf(y)],
    logo: "pilgrimHat", card: "leaves", shelf: () => ({ art: "cornucopia" }),
  },
  {
    id: "halloween",
    peak: (y) => d(y, 10, 31),
    window: (y) => [d(y, 10, 17), d(y, 10, 31)],
    logo: "bat", corner: "cobweb", card: "cobweb", title: "bat", shelf: () => ({ art: "pumpkin" }),
  },
  {
    id: "newYear",
    peak: (y) => d(y, 1, 1),
    window: (y) => [d(y - 1, 12, 30), d(y, 1, 2)], // keyed by the new year, so it opens in the old one
    logo: "partyHat", corner: "confetti",
    shelf: (day) => ({ art: "newYear", year: day.getMonth() === 11 ? day.getFullYear() + 1 : day.getFullYear() }),
  },
  {
    id: "lunarNewYear",
    peak: (y) => lunarNewYearOf(y),
    window: (y) => { const l = lunarNewYearOf(y); return l && [addDays(l, -2), addDays(l, 5)]; },
    corner: "lanterns", shelf: () => ({ art: "envelopes" }),
  },
  {
    id: "valentines",
    peak: (y) => d(y, 2, 14),
    window: (y) => [d(y, 2, 7), d(y, 2, 14)],
    logo: "heart", corner: "smallHearts", shelf: () => ({ art: "twoHearts" }),
  },
  {
    id: "stPatricks",
    peak: (y) => d(y, 3, 17),
    window: (y) => [d(y, 3, 10), d(y, 3, 17)],
    logo: "leprechaunHat", shelf: () => ({ art: "potOfGold" }),
  },
  {
    id: "easter",
    peak: (y) => easterOf(y),
    window: (y) => [addDays(easterOf(y), -7), easterOf(y)],
    logo: "bunnyEars", shelf: () => ({ art: "eggs" }),
  },
  {
    id: "fourthOfJuly",
    peak: (y) => d(y, 7, 4),
    window: (y) => [d(y, 6, 29), d(y, 7, 5)],
    logo: "firework", corner: "bunting", shelf: () => ({ art: "fireworks" }),
  },
  {
    id: "autumn",
    peak: (y) => d(y, 9, 22),
    window: (y) => [d(y, 9, 20), d(y, 9, 26)],
    logo: "mapleLeaf", shelf: () => ({ art: "leaves" }),
  },
];

export const HOLIDAY_IDS = EVENTS.map((e) => e.id);

// Events running on `day`, nearest to their own day first. A window can open in the previous year (New Year) or
// run into the next one, so the neighbouring years are checked too.
function liveEvents(day) {
  const live = [];
  for (const event of EVENTS) {
    for (let year = day.getFullYear() - 1; year <= day.getFullYear() + 1; year++) {
      const win = event.window(year);
      if (!win) continue;
      const [start, end] = win;
      if (day >= startOfDay(start) && day <= startOfDay(end)) {
        live.push({ event, distance: Math.abs(daysBetween(event.peak(year), day)) });
        break;
      }
    }
  }
  // Closest to its own day wins; the order the events are listed in settles a tie.
  return live.sort((a, b) => a.distance - b.distance || EVENTS.indexOf(a.event) - EVENTS.indexOf(b.event));
}

const MAX_SHELF_ITEMS = 2;

/**
 * What to draw on `date`. One accent per single-spot slot (logo, sidebar corner, Net worth card, page title),
 * taken from the live holiday nearest its own day; the sidebar shelf can hold two side by side.
 * Returns the artwork names to use, or null for a slot nobody is using today.
 */
export function activeAccents(date = new Date()) {
  const day = startOfDay(date);
  const live = liveEvents(day);
  const first = (slot) => live.find(({ event }) => event[slot])?.event[slot] ?? null;
  return {
    events: live.map(({ event }) => event.id),
    logo: first("logo"),
    corner: first("corner"),
    card: first("card"),
    title: first("title"),
    shelf: live.filter(({ event }) => event.shelf).slice(0, MAX_SHELF_ITEMS).map(({ event }) => event.shelf(day)),
  };
}

/* ------------------------------ Tax Day countdown ------------------------------ */

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const isWeekend = (date) => date.getDay() === 0 || date.getDay() === 6;

// DC's Emancipation Day (Apr 16, observed on the Friday before or the Monday after when it lands on a weekend)
// counts as a holiday for the IRS deadline, which is why Tax Day was Apr 18 in 2022 and 2023.
function isEmancipationDayObserved(date) {
  if (date.getMonth() !== 3) return false;
  const observed = new Date(date.getFullYear(), 3, 16);
  if (observed.getDay() === 6) observed.setDate(15);
  else if (observed.getDay() === 0) observed.setDate(17);
  return date.getDate() === observed.getDate();
}

// The federal filing deadline: April 15, or the next business day when that is a weekend or a DC holiday.
export function taxDayOf(year) {
  let due = new Date(year, 3, 15);
  while (isWeekend(due) || isEmancipationDayObserved(due)) due = addDays(due, 1);
  return due;
}

/**
 * The countdown for `date`, or null outside the window (March 15 through Tax Day itself).
 * { daysLeft, dueLabel ("Apr 15"), badge ("21d" / "Today"), label ("Tax Day is Apr 15 · 21 days left") }
 */
export function taxCountdown(date = new Date()) {
  const day = startOfDay(date);
  const due = taxDayOf(day.getFullYear());
  const start = new Date(day.getFullYear(), 2, 15);
  if (day < start || day > due) return null;
  const daysLeft = daysBetween(day, due);
  const dueLabel = `${MONTH_SHORT[due.getMonth()]} ${due.getDate()}`;
  return {
    daysLeft,
    dueLabel,
    badge: daysLeft === 0 ? "Today" : `${daysLeft}d`,
    label: daysLeft === 0 ? "Tax Day is today" : `Tax Day is ${dueLabel} · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
  };
}

/* ------------------------------ preferences ------------------------------ */

export const defaultDynamicPrefs = () => ({ holidayAccents: true, taxCountdown: true });

// Anything missing or not a real boolean falls back to on, so a damaged or older save can't switch a feature
// off by accident, and a toggle added later starts on for people who already have the old save.
export function normalizeDynamicPrefs(saved) {
  const defaults = defaultDynamicPrefs();
  if (!saved || typeof saved !== "object") return defaults;
  return Object.fromEntries(Object.keys(defaults).map((key) => [key, typeof saved[key] === "boolean" ? saved[key] : defaults[key]]));
}

// Developer aid: opening the dev server with ?previewDate=2026-10-25 pretends it is that day. Never read in a
// production build, so it can't affect anyone using the real app.
export function previewDateFromSearch(search, isDev) {
  if (!isDev) return null;
  const match = /[?&]previewDate=(\d{4})-(\d{2})-(\d{2})(?:&|$)/.exec(String(search || ""));
  if (!match) return null;
  const [y, m, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(y, m - 1, day);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === day ? date : null;
}
