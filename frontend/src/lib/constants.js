import { Car, Film, MoreHorizontal, ShoppingBag, Utensils, Zap } from "lucide-react";

// Must match CATEGORIES / CURRENCIES in backend/src/validation.js.
export const CATEGORIES = ["Food", "Travel", "Shopping", "Entertainment", "Bills", "Other"];

const CATEGORY_ICONS = {
    Food: Utensils,
    Travel: Car,
    Shopping: ShoppingBag,
    Entertainment: Film,
    Bills: Zap,
};

export function getCategoryIcon(category) {
    return CATEGORY_ICONS[category] || MoreHorizontal;
}

export const CURRENCIES = [
    { code: "INR", symbol: "₹", label: "Indian Rupee", locale: "en-IN" },
    { code: "USD", symbol: "$", label: "US Dollar", locale: "en-US" },
    { code: "EUR", symbol: "€", label: "Euro", locale: "en-IE" },
];

export function currencySymbol(code) {
    return CURRENCIES.find((c) => c.code === code)?.symbol || code;
}
