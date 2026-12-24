import { useMemo } from "react";
import { Link, useOutletContext } from "react-router";
import { Scale, TrendingDown, TrendingUp } from "lucide-react";
import { useAuth, useMoney, useTransactions } from "../context/hooks";
import { CategoryBreakdown, LastSevenDays, StatCard } from "../components/Widgets";
import { TransactionList } from "../components/TransactionList";
import { LoadStatus } from "../components/LoadStatus";
import { InsightsPanel } from "../components/Insights";
import { FestiveScene } from "../components/FestiveScene";
import { currentFestival, festiveMessage } from "../lib/festivals";
import { filterTransactions, greeting, monthKey, sumAmounts, todayISO } from "../lib/format";

const RECENT_LIMIT = 8;

export function Dashboard() {
    const { user } = useAuth();
    const { expenses, incomes, transactions } = useTransactions();
    const { searchTerm, openEdit, removeEntry } = useOutletContext();
    const money = useMoney();

    const month = useMemo(() => {
        const current = monthKey(todayISO());
        const income = sumAmounts(incomes.filter((e) => monthKey(e.date) === current));
        const spent = sumAmounts(expenses.filter((e) => monthKey(e.date) === current));
        return { income, spent, balance: income - spent };
    }, [expenses, incomes]);

    const monthName = new Date().toLocaleDateString("en-IN", { month: "long" });
    const filtered = useMemo(() => filterTransactions(transactions, searchTerm), [transactions, searchTerm]);
    const firstName = user.name.split(" ")[0];
    const today = todayISO();
    const festival = user.festive !== false ? currentFestival(today) : null;
    const festive = festival && festiveMessage(festival, firstName, today);

    return (
        <>
            <section className={`welcome ${festival ? `festive festive-${festival.id}` : ""}`}>
                <div className="welcome-text">
                    <p className="eyebrow">{festival ? festival.name.toUpperCase() : "FINANCIAL OVERVIEW"}</p>
                    <h1>{festive ? festive.title : `${greeting()}, ${firstName}.`}</h1>
                    <p>{festive ? festive.line : "Here's where your money is going."}</p>
                </div>
                {festival && <FestiveScene festival={festival.id} />}
            </section>

            <LoadStatus>
                <section className="stats-grid">
                    <StatCard icon={TrendingUp} tone="green" label="Income" value={money(month.income)} tag={monthName} />
                    <StatCard icon={TrendingDown} tone="purple" label="Spent" value={money(month.spent)} tag={monthName} />
                    <StatCard
                        primary
                        icon={Scale}
                        label={month.balance >= 0 ? "Left over" : "Overspent by"}
                        value={money(Math.abs(month.balance))}
                        tag={monthName}
                    />
                </section>

                <InsightsPanel expenses={expenses} incomes={incomes} />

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
                                <p>Your daily spending this week</p>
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
                            <p>Money in and out, newest first</p>
                        </div>
                        {filtered.length > RECENT_LIMIT ? (
                            <Link className="text-link" to="/transactions">
                                View all {filtered.length}
                            </Link>
                        ) : (
                            <span className="transaction-count">{filtered.length} records</span>
                        )}
                    </div>

                    <TransactionList
                        entries={filtered.slice(0, RECENT_LIMIT)}
                        onEdit={openEdit}
                        onDelete={removeEntry}
                        emptyTitle={searchTerm ? "Nothing matches your search" : "No transactions yet"}
                        emptyText={searchTerm ? "Try a different search." : "Add your first expense or income to get started."}
                    />
                </section>
            </LoadStatus>
        </>
    );
}
