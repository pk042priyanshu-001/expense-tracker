import {
    Briefcase,
    Car,
    Film,
    Gift,
    Laptop,
    MoreHorizontal,
    RotateCcw,
    ShoppingBag,
    TrendingUp,
    Utensils,
    Wallet,
    Zap,
} from "lucide-react";

// Must match CATEGORIES / INCOME_SOURCES / CURRENCIES in backend/src/validation.js.
export const CATEGORIES = ["Food", "Travel", "Shopping", "Entertainment", "Bills", "Other"];
export const INCOME_SOURCES = ["Salary", "Freelance", "Business", "Investments", "Gift", "Refund", "Other"];

// Everything that differs between an expense and an income.
export const KINDS = {
    expense: {
        label: "Expense",
        path: "/expenses",
        dateField: "expense_date",
        categories: CATEGORIES,
        categoryLabel: "Category",
        descriptionRequired: true,
    },
    income: {
        label: "Income",
        path: "/incomes",
        dateField: "income_date",
        categories: INCOME_SOURCES,
        categoryLabel: "Source",
        descriptionRequired: false,
    },
};

const ICONS = {
    expense: {
        Food: Utensils,
        Travel: Car,
        Shopping: ShoppingBag,
        Entertainment: Film,
        Bills: Zap,
    },
    income: {
        Salary: Wallet,
        Freelance: Laptop,
        Business: Briefcase,
        Investments: TrendingUp,
        Gift: Gift,
        Refund: RotateCcw,
    },
};

export function getCategoryIcon(category, kind = "expense") {
    return ICONS[kind][category] || MoreHorizontal;
}

export const CURRENCIES = [
    { code: "INR", symbol: "₹", label: "Indian Rupee", locale: "en-IN" },
    { code: "USD", symbol: "$", label: "US Dollar", locale: "en-US" },
    { code: "EUR", symbol: "€", label: "Euro", locale: "en-IE" },
];

export function currencySymbol(code) {
    return CURRENCIES.find((c) => c.code === code)?.symbol || code;
}
