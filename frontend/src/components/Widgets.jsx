import { useMemo } from "react";
import { CalendarDays, LoaderCircle } from "lucide-react";
import { useAuth, useMoney } from "../context/hooks";
import { getCategoryIcon } from "../lib/constants";
import { formatCompactCurrency, monthKey, sumAmounts, toISODate } from "../lib/format";

export function StatCard({ icon: Icon, tone = "", label, value, tag, primary = false }) {
    return (
        <div className={`stat-card ${primary ? "primary" : ""}`}>
            <div className={`stat-icon ${tone}`}>
                <Icon size={20} />
            </div>
            <div>
                <p>{label}</p>
                <h2>{value}</h2>
            </div>
            <span className="stat-label">{tag}</span>
        </div>
    );
}

export function CategoryBreakdown({ expenses }) {
    const money = useMoney();

    const totals = useMemo(() => {
        const byCategory = {};

        for (const expense of expenses) {
            const category = expense.category || "Other";
            byCategory[category] = (byCategory[category] || 0) + Number(expense.amount);
        }

        return Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    }, [expenses]);

    const grandTotal = sumAmounts(expenses);

    if (totals.length === 0) {
        return <p className="empty-text">No expenses yet.</p>;
    }

    return (
        <div className="category-list">
            {totals.map(([category, amount]) => {
                const Icon = getCategoryIcon(category);
                const percentage = grandTotal > 0 ? (amount / grandTotal) * 100 : 0;

                return (
                    <div className="category-row" key={category}>
                        <div className="category-name">
                            <div className="category-icon">
                                <Icon size={17} />
                            </div>
                            <span>{category}</span>
                        </div>

                        <div className="category-progress">
                            <div
                                className="progress-track"
                                role="img"
                                aria-label={`${category}: ${Math.round(percentage)}% of spending`}
                            >
                                <div className="progress-fill" style={{ width: `${percentage}%` }} />
                            </div>
                            <span>{money(amount)}</span>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// Bars for each of the last 7 days, today on the right.
export function LastSevenDays({ expenses }) {
    const money = useMoney();

    const days = useMemo(() => {
        const result = [];

        for (let offset = 6; offset >= 0; offset--) {
            const date = new Date();
            date.setDate(date.getDate() - offset);
            const iso = toISODate(date);

            result.push({
                iso,
                label: date.toLocaleDateString("en-IN", { weekday: "short" }),
                total: sumAmounts(expenses.filter((e) => e.date === iso)),
            });
        }

        return result;
    }, [expenses]);

    const max = Math.max(...days.map((day) => day.total));
    const weekTotal = days.reduce((sum, day) => sum + day.total, 0);

    return (
        <>
            <div className="overview-number">{money(weekTotal)}</div>

            <div className="mini-chart">
                {days.map((day) => (
                    <div className="chart-column" key={day.iso} title={`${day.label}: ${money(day.total)}`}>
                        <div className="chart-track">
                            <div
                                className={`chart-bar ${day.total === 0 ? "empty" : ""}`}
                                style={{ height: max > 0 ? `${Math.max(6, (day.total / max) * 100)}%` : "6%" }}
                            />
                        </div>
                        <span className="chart-label">{day.label}</span>
                    </div>
                ))}
            </div>

            <div className="chart-footer">
                <span>
                    <CalendarDays size={14} />
                    Last 7 days
                </span>
            </div>
        </>
    );
}

export function LoadingPanel({ text = "Loading..." }) {
    return (
        <div className="empty-state">
            <LoaderCircle size={28} className="spin" />
            <p>{text}</p>
        </div>
    );
}

// Paired bars per month: income (green) next to spending (purple).
export function MonthlyComparison({ expenses, incomes, months = 6 }) {
    const { user } = useAuth();
    const money = useMoney();

    const data = useMemo(() => {
        const now = new Date();
        const result = [];

        for (let back = months - 1; back >= 0; back--) {
            const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
            const key = monthKey(toISODate(first));

            result.push({
                key,
                label: first.toLocaleDateString("en-IN", { month: "short" }),
                income: sumAmounts(incomes.filter((e) => monthKey(e.date) === key)),
                spent: sumAmounts(expenses.filter((e) => monthKey(e.date) === key)),
            });
        }

        return result;
    }, [expenses, incomes, months]);

    const max = Math.max(1, ...data.flatMap((m) => [m.income, m.spent]));
    const height = (value) => (value > 0 ? `${Math.max(3, (value / max) * 100)}%` : "0%");

    return (
        <>
            <div className="comparison-chart">
                {data.map((m) => (
                    <div
                        className="comparison-month"
                        key={m.key}
                        role="img"
                        aria-label={`${m.label}: income ${money(m.income)}, spent ${money(m.spent)}`}
                    >
                        <div className="comparison-bars">
                            <div className="comparison-bar income" style={{ height: height(m.income) }}>
                                {m.income > 0 && <span>{formatCompactCurrency(m.income, user.currency)}</span>}
                            </div>
                            <div className="comparison-bar spent" style={{ height: height(m.spent) }}>
                                {m.spent > 0 && <span>{formatCompactCurrency(m.spent, user.currency)}</span>}
                            </div>
                        </div>
                        <span className="chart-label">{m.label}</span>
                    </div>
                ))}
            </div>

            <div className="chart-legend">
                <span><i className="income" /> Income</span>
                <span><i className="spent" /> Spending</span>
            </div>
        </>
    );
}
