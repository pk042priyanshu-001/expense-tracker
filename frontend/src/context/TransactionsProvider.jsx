import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { sortExpenses } from "../lib/format";
import { ExpensesContext } from "./hooks";

// Holds the signed-in user's expenses and the actions that change them.
// Mounted only inside the signed-in part of the app, so it starts fresh for
// every login.
export function ExpensesProvider({ children }) {
    const [expenses, setExpenses] = useState([]);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let active = true;

        api.get("/expenses")
            .then((data) => {
                if (active) {
                    setExpenses(sortExpenses(data));
                    setStatus("ready");
                }
            })
            .catch((err) => {
                if (active) {
                    setError(err.message);
                    setStatus("error");
                }
            });

        return () => {
            active = false;
        };
    }, [reloadKey]);

    const reload = useCallback(() => {
        setStatus("loading");
        setError(null);
        setReloadKey((n) => n + 1);
    }, []);

    const addExpense = useCallback(async (values) => {
        const created = await api.post("/expenses", values);
        setExpenses((current) => sortExpenses([created, ...current]));
        return created;
    }, []);

    const updateExpense = useCallback(async (id, values) => {
        const updated = await api.put(`/expenses/${id}`, values);
        setExpenses((current) =>
            sortExpenses(current.map((expense) => (expense.id === id ? updated : expense)))
        );
        return updated;
    }, []);

    const deleteExpense = useCallback(async (id) => {
        await api.delete(`/expenses/${id}`);
        setExpenses((current) => current.filter((expense) => expense.id !== id));
    }, []);

    const value = useMemo(
        () => ({ expenses, status, error, reload, addExpense, updateExpense, deleteExpense }),
        [expenses, status, error, reload, addExpense, updateExpense, deleteExpense]
    );

    return <ExpensesContext.Provider value={value}>{children}</ExpensesContext.Provider>;
}
