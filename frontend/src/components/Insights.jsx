import { useEffect, useMemo, useState } from "react";
import {
    BellRing,
    CalendarDays,
    ChartPie,
    Coffee,
    Coins,
    Gauge,
    Lightbulb,
    PiggyBank,
    RefreshCw,
    Repeat,
    Sparkles,
} from "lucide-react";
import { api } from "../api";
import { todayISO } from "../lib/format";

const ICONS = {
    pace: Gauge,
    category: ChartPie,
    weekend: CalendarDays,
    recurring: Repeat,
    reminder: BellRing,
    savings: PiggyBank,
    habit: Coffee,
    small: Coins,
    start: Sparkles,
};

// Insight cards and money tips worked out from the user's own history.
// Re-fetched (after a short pause) whenever their expenses or income change.
export function InsightsPanel({ expenses, incomes }) {
    const [state, setState] = useState({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    // Changes whenever an entry is added, edited or removed.
    const signature = useMemo(() => {
        const describe = (rows) => rows.map((e) => `${e.id}:${e.amount}:${e.date}:${e.category}:${e.description}`).join("|");
        return `${describe(expenses)}#${describe(incomes)}`;
    }, [expenses, incomes]);

    useEffect(() => {
        let active = true;

        const timer = setTimeout(() => {
            api.get(`/insights?today=${todayISO()}`)
                .then((data) => active && setState({ status: "ready", data }))
                .catch((error) => active && setState((current) => (current.data ? current : { status: "error", message: error.message })));
        }, 600);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [signature, attempt]);

    const data = state.data;

    return (
        <section className="panel insights-panel" aria-labelledby="insights-title">
            <div className="panel-header">
                <div>
                    <h3 id="insights-title">Insights</h3>
                    <p>Patterns in your spending, refreshed as you add entries</p>
                </div>
                {data?.aiWritten && (
                    <span className="period-pill insights-badge">
                        <Sparkles size={12} /> AI-written
                    </span>
                )}
            </div>

            {state.status === "loading" && (
                <div className="insight-grid" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                        <div className="insight-card skeleton" key={i} />
                    ))}
                </div>
            )}

            {state.status === "error" && (
                <div className="insights-error">
                    <span>Insights couldn't load right now.</span>
                    <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => {
                            setState({ status: "loading" });
                            setAttempt((n) => n + 1);
                        }}
                    >
                        <RefreshCw size={14} /> Try again
                    </button>
                </div>
            )}

            {data && (
                <>
                    <div className="insight-grid">
                        {data.cards.map((card) => {
                            const Icon = ICONS[card.kind] || Sparkles;

                            return (
                                <article className={`insight-card ${card.tone}`} key={card.id}>
                                    <div className="insight-icon">
                                        <Icon size={18} />
                                    </div>
                                    <div>
                                        <h4>{card.title}</h4>
                                        <p>{card.body}</p>
                                    </div>
                                </article>
                            );
                        })}
                    </div>

                    {data.tips.length > 0 && (
                        <div className="money-tips">
                            <h4>
                                <Lightbulb size={15} /> Money tips
                            </h4>
                            <ul>
                                {data.tips.map((tip) => (
                                    <li key={tip.id}>
                                        <strong>{tip.title}</strong>
                                        <span>{tip.body}</span>
                                    </li>
                                ))}
                            </ul>
                            <p className="tips-note">General budgeting guidance based on your entries, not professional financial advice.</p>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
