import { useMemo } from "react";
import { Link, useOutletContext } from "react-router";
import { Receipt, TrendingDown, Wallet } from "lucide-react";
import { useAuth, useExpenses, useMoney } from "../context/hooks";
import { CategoryBreakdown, LastSevenDays, StatCard } from "../components/Widgets";
import { ExpenseList } from "../components/ExpenseList";
import { ExpensesStatus } from "../components/ExpensesStatus";
import { filterExpenses, greeting, sumAmounts, todayISO } from "../lib/format";

const RECENT_LIMIT = 8;

export function Dashboard() {
    const { user } = useAuth();
    const { expenses } = useExpenses();
    const { searchTerm, openEdit, removeExpense } = useOutletContext();
    const money = useMoney();

    const totalSpent = useMemo(() => sumAmounts(expenses), [expenses]);
    const todaySpent = useMemo(() => {
        const today = todayISO();
        return sumAmounts(expenses.filter((e) => e.expense_date.slice(0, 10) === today));
    }, [expenses]);

    const filtered = useMemo(() => filterExpenses(expenses, searchTerm), [expenses, searchTerm]);
    const firstName = user.name.split(" ")[0];

    return (
        <>
            <section className="welcome">
                <p className="eyebrow">FINANCIAL OVERVIEW</p>
                <h1>
                    {greeting()}, {firstName}.
                </h1>
                <p>Here's where your money is going.</p>
            </section>

            <ExpensesStatus>
                <section className="stats-grid">
                    <StatCard primary icon={Wallet} label="Total spending" value={money(totalSpent)} tag="All time" />
                    <StatCard icon={TrendingDown} tone="green" label="Spent today" value={money(todaySpent)} tag="Today" />
                    <StatCard icon={Receipt} tone="purple" label="Transactions" value={expenses.length} tag="Records" />
                </section>

                <section className="analytics-grid">
                    <div className="panel">
                        <div className="panel-header">
                            <div>
                                <h3>Spending by category</h3>
                                <p>Where your money is going</p>
                            </div>
                        </div>
                        <CategoryBreakdown expenses={expenses} />
                    </div>

                    <div className="panel spending-panel">
                        <div className="panel-header">
                            <div>
                                <h3>Spending overview</h3>
                                <p>Your daily activity this week</p>
                            </div>
                            <span className="period-pill">7 days</span>
                        </div>
                        <LastSevenDays expenses={expenses} />
                    </div>
                </section>

                <section className="transactions-panel">
                    <div className="panel-header">
                        <div>
                            <h3>Recent transactions</h3>
                            <p>Your latest recorded expenses</p>
                        </div>
                        {filtered.length > RECENT_LIMIT ? (
                            <Link className="text-link" to="/expenses">
                                View all {filtered.length}
                            </Link>
                        ) : (
                            <span className="transaction-count">{filtered.length} records</span>
                        )}
                    </div>

                    <ExpenseList
                        expenses={filtered.slice(0, RECENT_LIMIT)}
                        onEdit={openEdit}
                        onDelete={removeExpense}
                        emptyTitle={searchTerm ? "No matching expenses" : "No expenses yet"}
                        emptyText={searchTerm ? "Try a different search." : "Add your first expense to get started."}
                    />
                </section>
            </ExpensesStatus>
        </>
    );
}
