export const CURRENCIES = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "CAD", name: "Canadian Dollar", symbol: "$" },
  { code: "AUD", name: "Australian Dollar", symbol: "$" },
  { code: "CHF", name: "Swiss Franc", symbol: "Fr" },
  { code: "CNY", name: "Chinese Yuan", symbol: "¥" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "MXN", name: "Mexican Peso", symbol: "$" },
  { code: "BRL", name: "Brazilian Real", symbol: "R$" },
  { code: "KRW", name: "South Korean Won", symbol: "₩" },
];

export const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW"]);

// Set once per render from the top-level App component (based on the user's saved
// preference) before any child component runs, so every fmt() call anywhere in the
// tree, no matter how deep, picks up the current currency without prop drilling.
//
// This is a plain module-level variable rather than React context so that fmt()
// can be called from anywhere - including plain helper functions - without every
// caller needing to be a component that can consume context. It's kept private to
// this module (not exported) since ES module imports are read-only live bindings:
// another file can't reassign an imported variable directly, so callers go through
// setActiveCurrency() below instead.
let ACTIVE_CURRENCY = "USD";

// The only supported way to change the active currency from outside this module.
// Call this once per render from App, before any descendant renders, so every
// fmt() call in the tree picks up the new currency.
export function setActiveCurrency(code) {
  ACTIVE_CURRENCY = code || "USD";
}

// Building an Intl formatter is the slow part of formatting a number or a date (about 25-45 microseconds
// each time), while using an existing one is about 1. A screen can format hundreds of values per paint, so
// each distinct formatter is built once and reused.
const currencyFormatters = new Map();
function currencyFormatter(code) {
  let nf = currencyFormatters.get(code);
  if (!nf) {
    const digits = ZERO_DECIMAL_CURRENCIES.has(code) ? 0 : 2;
    try {
      nf = new Intl.NumberFormat("en-US", { style: "currency", currency: code, maximumFractionDigits: digits, minimumFractionDigits: digits });
    } catch (e) {
      // An unknown currency code: fall back to plain dollars, as before.
      nf = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
    }
    currencyFormatters.set(code, nf);
  }
  return nf;
}

// "Hide amounts": while on, the number in every money amount fmt() produces is replaced by ###.## whatever its size,
// so $29,310.00 and $5.00 both show as $###.## and the length gives nothing away. The currency symbol and minus sign
// stay. Like the currency above, it is set once per render from App so every fmt() call in the tree sees it. Only
// money is masked: dates, counts and percentages are left alone, and so are the boxes you type amounts into.
let AMOUNTS_HIDDEN = false;
export function setAmountsHidden(hidden) {
  AMOUNTS_HIDDEN = hidden === true;
}
export const areAmountsHidden = () => AMOUNTS_HIDDEN;
const MASK = "###.##";
const MASK_NO_DECIMALS = "###"; // yen and won have no decimal places
// Swaps the number in a formatted amount ("$1,234.50", "-€99.00", "¥1,200") for the mask.
export const maskAmount = (text, decimals = true) => String(text).replace(/\d[\d,]*(\.\d+)?/, decimals ? MASK : MASK_NO_DECIMALS);

// The amount exactly as it is, whatever the hide setting says. For things that are never shown on screen, like the
// text the transaction picker searches through, so searching for an amount still works while amounts are hidden.
export const fmtPlain = (n) => currencyFormatter(ACTIVE_CURRENCY).format(Number(n) || 0);

export const fmt = (n) => (AMOUNTS_HIDDEN ? maskAmount(fmtPlain(n), !ZERO_DECIMAL_CURRENCIES.has(ACTIVE_CURRENCY)) : fmtPlain(n));

// The symbol of the active currency ("$", "€"...), for places that build their own short labels (chart axes).
export const currencySymbol = () => (CURRENCIES.find((c) => c.code === ACTIVE_CURRENCY) || CURRENCIES[0]).symbol;

// A short money label for chart axes: 1500 -> "$1.5k", -2000 -> "-$2k". Uses the active currency's symbol.
export const fmtCompactMoney = (v) => {
  const abs = Math.abs(v);
  const body = abs >= 1000 ? `${(abs / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(Math.round(abs));
  // Hidden, even the "k" goes: it would say whether the amount is in the thousands.
  return `${v < 0 ? "-" : ""}${currencySymbol()}${AMOUNTS_HIDDEN ? MASK_NO_DECIMALS : body}`;
};

// Formats a whole number of months as "Xy Ym" / "X months" for payoff timelines.
export const fmtMonths = (months) => {
  const m = Math.max(0, Math.round(Number(months) || 0));
  const years = Math.floor(m / 12);
  const rem = m % 12;
  if (years === 0) return `${rem} ${rem === 1 ? "month" : "months"}`;
  if (rem === 0) return `${years} ${years === 1 ? "year" : "years"}`;
  return `${years}${years === 1 ? "yr" : "yrs"} ${rem}mo`;
};

const shortDateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export const fmtDate = (d) => {
  const dt = new Date(d + "T00:00:00");
  // A record with a blank/damaged date would otherwise render the literal text "Invalid Date".
  if (Number.isNaN(dt.getTime())) return "No date";
  return shortDateFormat.format(dt);
};

export const fmtDateTime = (iso) => {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  } catch (e) {
    return "Never";
  }
};

export const formatBytes = (bytes) => {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  const units = ["KB", "MB", "GB"];
  let val = b / 1024;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) { val /= 1024; i++; }
  return `${val.toFixed(1)} ${units[i]}`;
};
