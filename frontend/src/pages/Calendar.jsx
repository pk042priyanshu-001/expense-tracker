import { useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Receipt, Wallet } from "lucide-react";
import { useAuth, useExpenses, useMoney } from "../context/hooks";
import { ExpenseList } from "../components/ExpenseList";
import { ExpensesStatus } from "../components/ExpensesStatus";
import { StatCard } from "../components/Widgets";
import {
    formatCompactCurrency,
    formatDate,
    formatLongDate,
    formatMonth,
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

// 0 (nothing spent) to 4 (the month's biggest day): how dark to shade a day.
function intensity(total, max) {
    if (total <= 0 || max <= 0) return 0;
    return Math.max(1, Math.ceil((total / max) * 4));
}

function monthOf(isoDate) {
    const date = parseISODate(isoDate);
    return { year: date.getFullYear(), month: date.getMonth() };
}

export function Calendar() {
    const { user } = useAuth();
    const { expenses } = useExpenses();
    const { openAdd, openEdit, removeExpense } = useOutletContext();
    const money = useMoney();

    const today = todayISO();
    const [selected, setSelected] = useState(today);
    const [view, setView] = useState(() => monthOf(today));

    // Expenses grouped by day: "2026-12-21" -> { total, items }.
    const byDate = useMemo(() => {
        const map = new Map();

        for (const expense of expenses) {
            const key = expense.expense_date.slice(0, 10);
            const entry = map.get(key) || { total: 0, items: [] };
            entry.total += Number(expense.amount);
            entry.items.push(expense);
            map.set(key, entry);
        }

        return map;
    }, [expenses]);

    const cells = useMemo(() => buildMonthGrid(view.year, view.month), [view]);

    const monthStats = useMemo(() => {
        const prefix = toISODate(new Date(view.year, view.month, 1)).slice(0, 7); // "2026-12"
        let total = 0;
        let count = 0;
        let biggest = null;

        for (const [date, entry] of byDate) {
            if (!date.startsWith(prefix)) continue;

            total += entry.total;
            count += entry.items.length;

            if (!biggest || entry.total > biggest.total) {
                biggest = { date, total: entry.total };
            }
        }

        return { total, count, biggest };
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

    const selectedEntry = byDate.get(selected);
    const monthName = formatMonth(view.year, view.month);
    const maxDay = monthStats.biggest?.total || 0;

    return (
        <>
            <section className="welcome">
                <p className="eyebrow">CALENDAR</p>
                <h1>Your spending, day by day</h1>
                <p>Pick a day to see what you spent.</p>
            </section>

            <ExpensesStatus>
                <section className="stats-grid">
                    <StatCard
                        primary
                        icon={Wallet}
                        label={`Spent in ${monthName.split(" ")[0]}`}
                        value={money(monthStats.total)}
                        tag="This month"
                    />
                    <StatCard
                        icon={Receipt}
                        tone="purple"
                        label="Expenses"
                        value={monthStats.count}
                        tag="This month"
                    />
                    <StatCard
                        icon={CalendarDays}
                        tone="green"
                        label="Biggest day"
                        value={monthStats.biggest ? money(monthStats.biggest.total) : "N/A"}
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
                                const entry = byDate.get(cell.iso);
                                const total = entry?.total || 0;
                                const count = entry?.items.length || 0;

                                const classes = [
                                    "calendar-day",
                                    `level-${cell.inMonth ? intensity(total, maxDay) : 0}`,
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
                                        aria-label={`${formatLongDate(cell.iso)}: ${
                                            count ? `${money(total)} across ${count} expense${count > 1 ? "s" : ""}` : "no expenses"
                                        }`}
                                    >
                                        <span className="day-number">{cell.day}</span>
                                        {total > 0 && (
                                            <span className="day-amount">
                                                {formatCompactCurrency(total, user.currency)}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="calendar-legend" aria-hidden="true">
                            <span>Less</span>
                            {[0, 1, 2, 3, 4].map((level) => (
                                <i key={level} className={`level-${level}`} />
                            ))}
                            <span>More</span>
                        </div>
                    </div>

                    <div className="transactions-panel day-panel">
                        <div className="panel-header">
                            <div>
                                <h3>{formatLongDate(selected)}</h3>
                                <p>
                                    {selectedEntry
                                        ? `${money(selectedEntry.total)} across ${selectedEntry.items.length} expense${
                                              selectedEntry.items.length > 1 ? "s" : ""
                                          }`
                                        : "Nothing spent on this day"}
                                </p>
                            </div>

                            <button className="btn btn-secondary btn-small" onClick={() => openAdd(selected)}>
                                <Plus size={15} />
                                Add
                            </button>
                        </div>

                        <ExpenseList
                            expenses={selectedEntry?.items || []}
                            onEdit={openEdit}
                            onDelete={removeExpense}
                            emptyTitle="No expenses"
                            emptyText="Use Add to record something for this day."
                        />
                    </div>
                </section>
            </ExpensesStatus>
        </>
    );
}
