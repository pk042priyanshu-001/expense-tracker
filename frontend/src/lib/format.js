import { CURRENCIES } from "./constants";

export function formatCurrency(amount, currencyCode = "INR") {
    const value = Number(amount) || 0;
    const locale = CURRENCIES.find((c) => c.code === currencyCode)?.locale || "en-US";
    const decimals = Number.isInteger(value) ? 0 : 2;

    return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: currencyCode,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    }).format(value);
}

function pad(number) {
    return String(number).padStart(2, "0");
}

// "YYYY-MM-DD" for a date in the user's own time zone (not UTC).
export function toISODate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
    return toISODate(new Date());
}

// Turns "YYYY-MM-DD" into a local Date without any time zone shift.
export function parseISODate(value) {
    const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
    return new Date(year, month - 1, day);
}

export function formatDate(value) {
    return parseISODate(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export function greeting(date = new Date()) {
    const hour = date.getHours();

    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

// Newest first. Entries carry a normalised `date` (see TransactionsProvider).
// Same-day ties: newest created first.
export function sortByDate(entries) {
    return [...entries].sort(
        (a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || "")
    );
}

export function sumAmounts(entries) {
    return entries.reduce((total, entry) => total + Number(entry.amount || 0), 0);
}

export function filterTransactions(entries, searchTerm) {
    // "1,240" finds 1240, since that's how amounts are shown.
    const words = searchTerm.toLowerCase().replace(/(\d),(?=\d)/g, "$1").split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        return entries;
    }

    // Every word has to appear somewhere: "uber 230" finds an Uber ride for 230.
    return entries.filter((entry) => {
        const text = `${entry.description || ""} ${entry.category} ${entry.amount}`.toLowerCase();
        return words.every((word) => text.includes(word));
    });
}

// "2026-12" for any "YYYY-MM-DD"; handy for grouping by month.
export function monthKey(isoDate) {
    return isoDate.slice(0, 7);
}

// Short form for tight spaces: ₹1.2K, ₹3.4L, $2.5M.
export function formatCompactCurrency(amount, currencyCode = "INR") {
    const locale = CURRENCIES.find((c) => c.code === currencyCode)?.locale || "en-US";

    return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: currencyCode,
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(Number(amount) || 0);
}

// "December 2026"
export function formatMonth(year, month) {
    return new Date(year, month, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

// "Monday, 21 December 2026"
export function formatLongDate(value) {
    return parseISODate(value).toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}
