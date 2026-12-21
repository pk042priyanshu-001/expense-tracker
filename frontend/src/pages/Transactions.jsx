import { useMemo } from "react";
import { useOutletContext } from "react-router";
import { useExpenses, useMoney } from "../context/hooks";
import { ExpenseList } from "../components/ExpenseList";
import { ExpensesStatus } from "../components/ExpensesStatus";
import { filterExpenses, sumAmounts } from "../lib/format";

export function Expenses() {
    const { expenses } = useExpenses();
    const { searchTerm, openEdit, removeExpense } = useOutletContext();
    const money = useMoney();

    const filtered = useMemo(() => filterExpenses(expenses, searchTerm), [expenses, searchTerm]);

    return (
        <ExpensesStatus>
            <section className="transactions-panel page-top">
                <div className="panel-header">
                    <div>
                        <h3>All expenses</h3>
                        <p>
                            {searchTerm
                                ? `${money(sumAmounts(filtered))} across matching expenses`
                                : "Manage your transactions"}
                        </p>
                    </div>
                    <span className="transaction-count">{filtered.length} records</span>
                </div>

                <ExpenseList
                    expenses={filtered}
                    onEdit={openEdit}
                    onDelete={removeExpense}
                    emptyTitle={searchTerm ? "No matching expenses" : "No expenses yet"}
                    emptyText={searchTerm ? "Try another search or add a new expense." : "Add your first expense to get started."}
                />
            </section>
        </ExpensesStatus>
    );
}
