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

export function sortExpenses(expenses) {
    return [...expenses].sort(
        (a, b) => b.expense_date.localeCompare(a.expense_date) || b.id - a.id
    );
}

export function sumAmounts(expenses) {
    return expenses.reduce((total, expense) => total + Number(expense.amount || 0), 0);
}

export function filterExpenses(expenses, searchTerm) {
    const search = searchTerm.trim().toLowerCase();

    if (!search) {
        return expenses;
    }

    return expenses.filter((expense) =>
        [expense.description, expense.category, String(expense.amount)].some((field) =>
            (field || "").toLowerCase().includes(search)
        )
    );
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
