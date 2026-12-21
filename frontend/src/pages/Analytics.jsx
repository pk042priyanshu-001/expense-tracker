import { useMemo } from "react";
import { BarChart3, Receipt, TrendingDown, Wallet } from "lucide-react";
import { useExpenses, useMoney } from "../context/hooks";
import { CategoryBreakdown, StatCard } from "../components/Widgets";
import { ExpensesStatus } from "../components/ExpensesStatus";
import { sumAmounts } from "../lib/format";

export function Analytics() {
    const { expenses } = useExpenses();
    const money = useMoney();

    const stats = useMemo(() => {
        const total = sumAmounts(expenses);
        const highest = expenses.reduce((max, e) => Math.max(max, Number(e.amount)), 0);

        const byCategory = {};
        for (const e of expenses) {
            byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount);
        }
        const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

        return {
            total,
            count: expenses.length,
            highest,
            average: expenses.length ? total / expenses.length : 0,
            topCategory: top ? top[0] : "N/A",
            topAmount: top ? top[1] : 0,
        };
    }, [expenses]);

    return (
        <>
            <section className="welcome">
                <p className="eyebrow">INSIGHTS</p>
                <h1>Analytics</h1>
                <p>The story behind your spending.</p>
            </section>

            <ExpensesStatus>
                <section className="stats-grid four">
                    <StatCard primary icon={Wallet} label="Total spending" value={money(stats.total)} tag="All time" />
                    <StatCard icon={Receipt} tone="purple" label="Transactions" value={stats.count} tag="Records" />
                    <StatCard icon={TrendingDown} tone="green" label="Highest expense" value={money(stats.highest)} tag="Peak" />
                    <StatCard icon={BarChart3} label="Average expense" value={money(stats.average)} tag="Mean" />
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
                                {money(stats.topAmount)} ({Math.round((stats.topAmount / stats.total) * 100)}% of
                                all spending)
                            </p>
                        )}
                    </div>
                </section>
            </ExpensesStatus>
        </>
    );
}
