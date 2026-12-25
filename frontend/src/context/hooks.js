// Contexts and the hooks that read them. Kept apart from the Provider
// components so React Fast Refresh keeps working during development.
import { createContext, useCallback, useContext } from "react";
import { formatCurrency } from "../lib/format";

export const AuthContext = createContext(null);
export const TransactionsContext = createContext(null);
export const ToastContext = createContext(null);
export const AiContext = createContext(null);

function useRequired(context, name) {
    const value = useContext(context);

    if (!value) {
        throw new Error(`${name} must be used inside its Provider`);
    }

    return value;
}

export const useAuth = () => useRequired(AuthContext, "useAuth");
export const useTransactions = () => useRequired(TransactionsContext, "useTransactions");
export const useToast = () => useRequired(ToastContext, "useToast");
export const useAi = () => useRequired(AiContext, "useAi");

// Formats amounts in the signed-in user's chosen currency.
export function useMoney() {
    const { user } = useAuth();
    const currency = user?.currency || "INR";

    return useCallback((amount) => formatCurrency(amount, currency), [currency]);
}
