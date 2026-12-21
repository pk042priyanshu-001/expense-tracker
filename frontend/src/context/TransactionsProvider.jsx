import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { KINDS } from "../lib/constants";
import { sortByDate } from "../lib/format";
import { TransactionsContext } from "./hooks";

// The API uses expense_date / income_date. In the app every entry gets the same
// shape: { ...row, kind: "expense" | "income", date: "YYYY-MM-DD" }, so lists,
// the calendar and the form can treat both kinds alike.
function normalise(kind, row) {
    return { ...row, kind, date: String(row[KINDS[kind].dateField]).slice(0, 10) };
}

function toPayload(kind, values) {
    return {
        amount: values.amount,
        category: values.category,
        description: values.description,
        [KINDS[kind].dateField]: values.date,
    };
}

// Holds the signed-in user's expenses and incomes and the actions that change
// them. Mounted only inside the signed-in part of the app, so it starts fresh
// for every login.
export function TransactionsProvider({ children }) {
    const [entries, setEntries] = useState({ expense: [], income: [] });
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let active = true;

        Promise.all([api.get(KINDS.expense.path), api.get(KINDS.income.path)])
            .then(([expenseRows, incomeRows]) => {
                if (active) {
                    setEntries({
                        expense: sortByDate(expenseRows.map((row) => normalise("expense", row))),
                        income: sortByDate(incomeRows.map((row) => normalise("income", row))),
                    });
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

    // Creates when `id` is missing, otherwise updates.
    const saveEntry = useCallback(async (kind, values, id) => {
        const { path } = KINDS[kind];
        const row = id
            ? await api.put(`${path}/${id}`, toPayload(kind, values))
            : await api.post(path, toPayload(kind, values));
        const saved = normalise(kind, row);

        setEntries((current) => ({
            ...current,
            [kind]: sortByDate(id ? current[kind].map((e) => (e.id === id ? saved : e)) : [saved, ...current[kind]]),
        }));

        return saved;
    }, []);

    const deleteEntry = useCallback(async (kind, id) => {
        await api.delete(`${KINDS[kind].path}/${id}`);
        setEntries((current) => ({ ...current, [kind]: current[kind].filter((e) => e.id !== id) }));
    }, []);

    const value = useMemo(
        () => ({
            expenses: entries.expense,
            incomes: entries.income,
            // Both kinds together, newest first.
            transactions: sortByDate([...entries.expense, ...entries.income]),
            status,
            error,
            reload,
            saveEntry,
            deleteEntry,
        }),
        [entries, status, error, reload, saveEntry, deleteEntry]
    );

    return <TransactionsContext.Provider value={value}>{children}</TransactionsContext.Provider>;
}
