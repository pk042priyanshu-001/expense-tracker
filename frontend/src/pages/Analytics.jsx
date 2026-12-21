import { useMemo } from "react";
import { BarChart3, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { useMoney, useTransactions } from "../context/hooks";
import { CategoryBreakdown, MonthlyComparison, StatCard } from "../components/Widgets";
import { LoadStatus } from "../components/LoadStatus";
import { sumAmounts } from "../lib/format";

export function Analytics() {
    const { expenses, incomes } = useTransactions();
    const money = useMoney();

    const stats = useMemo(() => {
        const income = sumAmounts(incomes);
        const spent = sumAmounts(expenses);

        const byCategory = {};
        for (const e of expenses) {
            byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount);
        }
        const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

        return {
            income,
            spent,
            saved: income - spent,
            // Share of income not spent; only meaningful once there is income.
            savingsRate: income > 0 ? Math.round(((income - spent) / income) * 100) : null,
            average: expenses.length ? spent / expenses.length : 0,
            topCategory: top ? top[0] : "N/A",
            topAmount: top ? top[1] : 0,
        };
    }, [expenses, incomes]);

    return (
        <>
            <section className="welcome">
                <p className="eyebrow">INSIGHTS</p>
                <h1>Analytics</h1>
                <p>The story behind your money.</p>
            </section>

            <LoadStatus>
                <section className="stats-grid four">
                    <StatCard icon={TrendingUp} tone="green" label="Total income" value={money(stats.income)} tag="All time" />
                    <StatCard icon={TrendingDown} tone="purple" label="Total spending" value={money(stats.spent)} tag="All time" />
                    <StatCard
                        primary
                        icon={PiggyBank}
                        label={stats.saved >= 0 ? "Saved" : "Overspent"}
                        value={money(Math.abs(stats.saved))}
                        tag={stats.savingsRate === null ? "All time" : `${stats.savingsRate}% of income`}
                    />
                    <StatCard icon={BarChart3} label="Average expense" value={money(stats.average)} tag="Mean" />
                </section>

                <section className="panel section-gap">
                    <div className="panel-header">
                        <div>
                            <h3>Income vs spending</h3>
                            <p>The last 6 months</p>
                        </div>
                    </div>
                    <MonthlyComparison expenses={expenses} incomes={incomes} />
                </section>

                <section className="analytics-grid">
                    <div className="panel">
                        <div className="panel-header">
                            <div>
                                <h3>Spending by category</h3>
                                <p>Share of your total spending</p>
                            </div>
                        </div>
                        <CategoryBreakdown expenses={expenses} />
                    </div>

                    <div className="panel">
                        <div className="panel-header">
                            <div>
                                <h3>Top spending category</h3>
                                <p>Your biggest expense bucket</p>
                            </div>
                        </div>
                        <div className="overview-number">{stats.topCategory}</div>
                        {stats.topAmount > 0 && (
                            <p className="muted">
                                {money(stats.topAmount)} ({Math.round((stats.topAmount / stats.spent) * 100)}% of all
                                spending)
                            </p>
                        )}
                    </div>
                </section>
            </LoadStatus>
        </>
    );
}
