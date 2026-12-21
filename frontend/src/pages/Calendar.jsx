import { useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { useAuth, useMoney, useTransactions } from "../context/hooks";
import { TransactionList } from "../components/TransactionList";
import { LoadStatus } from "../components/LoadStatus";
import { StatCard } from "../components/Widgets";
import {
    formatCompactCurrency,
    formatDate,
    formatLongDate,
    formatMonth,
    monthKey,
    parseISODate,
    toISODate,
    todayISO,
} from "../lib/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Every day shown in a month view: whole weeks Monday to Sunday, so the first
// and last rows include a few days from the neighbouring months.
function buildMonthGrid(year, month) {
    const offset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const weeks = Math.ceil((offset + daysInMonth) / 7);

    return Array.from({ length: weeks * 7 }, (_, index) => {
        const date = new Date(year, month, 1 - offset + index);

        return {
            iso: toISODate(date),
            day: date.getDate(),
            inMonth: date.getMonth() === month,
        };
    });
}

// 0 (nothing spent) to 4 (the month's biggest spending day): how dark to shade a day.
function intensity(spent, max) {
    if (spent <= 0 || max <= 0) return 0;
    return Math.max(1, Math.ceil((spent / max) * 4));
}

function monthOf(isoDate) {
    const date = parseISODate(isoDate);
    return { year: date.getFullYear(), month: date.getMonth() };
}

function describeDay({ spent, income }, money) {
    const parts = [];
    if (spent > 0) parts.push(`${money(spent)} spent`);
    if (income > 0) parts.push(`+${money(income)} received`);
    return parts.length ? parts.join(" · ") : "Nothing recorded on this day";
}

export function Calendar() {
    const { user } = useAuth();
    const { transactions } = useTransactions();
    const { openAdd, openEdit, removeEntry } = useOutletContext();
    const money = useMoney();

    const today = todayISO();
    const [selected, setSelected] = useState(today);
    const [view, setView] = useState(() => monthOf(today));

    // Grouped by day: "2026-12-21" -> { spent, income, items } (items newest first).
    const byDate = useMemo(() => {
        const map = new Map();

        for (const entry of transactions) {
            const day = map.get(entry.date) || { spent: 0, income: 0, items: [] };
            day[entry.kind === "income" ? "income" : "spent"] += Number(entry.amount);
            day.items.push(entry);
            map.set(entry.date, day);
        }

        return map;
    }, [transactions]);

    const cells = useMemo(() => buildMonthGrid(view.year, view.month), [view]);

    const monthStats = useMemo(() => {
        const key = monthKey(toISODate(new Date(view.year, view.month, 1)));
        let spent = 0;
        let income = 0;
        let biggest = null;

        for (const [date, day] of byDate) {
            if (monthKey(date) !== key) continue;

            spent += day.spent;
            income += day.income;

            if (day.spent > 0 && (!biggest || day.spent > biggest.spent)) {
                biggest = { date, spent: day.spent };
            }
        }

        return { spent, income, biggest };
    }, [byDate, view]);

    const changeMonth = (delta) => {
        setView((current) => monthOf(toISODate(new Date(current.year, current.month + delta, 1))));
    };

    const goToToday = () => {
        setView(monthOf(today));
        setSelected(today);
    };

    const selectDay = (cell) => {
        setSelected(cell.iso);

        // Clicking a greyed-out day from the next/previous month opens that month.
        if (!cell.inMonth) {
            setView(monthOf(cell.iso));
        }
    };

    const empty = { spent: 0, income: 0, items: [] };
    const selectedDay = byDate.get(selected) || empty;
    const monthName = formatMonth(view.year, view.month);
    const shortMonth = monthName.split(" ")[0];
    const maxSpent = monthStats.biggest?.spent || 0;
    const compact = (amount) => formatCompactCurrency(amount, user.currency);

    return (
        <>
            <section className="welcome">
                <p className="eyebrow">CALENDAR</p>
                <h1>Your money, day by day</h1>
                <p>Pick a day to see what came in and went out.</p>
            </section>

            <LoadStatus>
                <section className="stats-grid">
                    <StatCard
                        icon={TrendingUp}
                        tone="green"
                        label={`Income in ${shortMonth}`}
                        value={money(monthStats.income)}
                        tag="This month"
                    />
                    <StatCard
                        primary
                        icon={TrendingDown}
                        label={`Spent in ${shortMonth}`}
                        value={money(monthStats.spent)}
                        tag="This month"
                    />
                    <StatCard
                        icon={CalendarDays}
                        tone="purple"
                        label="Biggest spending day"
                        value={monthStats.biggest ? money(monthStats.biggest.spent) : "N/A"}
                        tag={monthStats.biggest ? formatDate(monthStats.biggest.date) : "This month"}
                    />
                </section>

                <section className="calendar-layout">
                    <div className="panel">
                        <div className="calendar-toolbar">
                            <h3 aria-live="polite">{monthName}</h3>

                            <div className="calendar-nav">
                                <button className="btn btn-secondary btn-small" onClick={goToToday}>
                                    Today
                                </button>
                                <button
                                    className="square-button"
                                    onClick={() => changeMonth(-1)}
                                    aria-label="Previous month"
                                    title="Previous month"
                                >
                                    <ChevronLeft size={18} />
                                </button>
                                <button
                                    className="square-button"
                                    onClick={() => changeMonth(1)}
                                    aria-label="Next month"
                                    title="Next month"
                                >
                                    <ChevronRight size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="calendar-grid">
                            {WEEKDAYS.map((day) => (
                                <div className="calendar-weekday" key={day} aria-hidden="true">
                                    {day}
                                </div>
                            ))}

                            {cells.map((cell) => {
                                const day = byDate.get(cell.iso) || empty;

                                const classes = [
                                    "calendar-day",
                                    `level-${cell.inMonth ? intensity(day.spent, maxSpent) : 0}`,
                                    cell.inMonth ? "" : "outside",
                                    cell.iso === today ? "today" : "",
                                    cell.iso === selected ? "selected" : "",
                                ].join(" ");

                                return (
                                    <button
                                        key={cell.iso}
                                        className={classes}
                                        onClick={() => selectDay(cell)}
                                        aria-pressed={cell.iso === selected}
                                        aria-label={`${formatLongDate(cell.iso)}: ${describeDay(day, money)}`}
                                    >
                                        <span className="day-number">{cell.day}</span>
                                        <span className="day-amounts">
                                            {day.income > 0 && <span className="day-income">+{compact(day.income)}</span>}
                                            {day.spent > 0 && <span className="day-amount">{compact(day.spent)}</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="calendar-legend" aria-hidden="true">
                            <span className="legend-income">+ green = income</span>
                            <span>Spending: less</span>
                            {[0, 1, 2, 3, 4].map((level) => (
                                <i key={level} className={`level-${level}`} />
                            ))}
                            <span>more</span>
                        </div>
                    </div>

                    <div className="transactions-panel day-panel">
                        <div className="panel-header">
                            <div>
                                <h3>{formatLongDate(selected)}</h3>
                                <p>{describeDay(selectedDay, money)}</p>
                            </div>
                        </div>

                        <div className="day-actions">
                            <button className="btn btn-secondary btn-small" onClick={() => openAdd("expense", selected)}>
                                <Plus size={15} />
                                Expense
                            </button>
                            <button className="btn btn-secondary btn-small income" onClick={() => openAdd("income", selected)}>
                                <Plus size={15} />
                                Income
                            </button>
                        </div>

                        <TransactionList
                            entries={selectedDay.items}
                            onEdit={openEdit}
                            onDelete={removeEntry}
                            emptyTitle="Nothing on this day"
                            emptyText="Use the buttons above to add an expense or income for this day."
                        />
                    </div>
                </section>
            </LoadStatus>
        </>
    );
}
