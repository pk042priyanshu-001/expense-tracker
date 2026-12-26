import { useEffect, useMemo, useRef, useState } from "react";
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

// The first answer has the app's own wording. If the AI is still rewording the
// cards, ask again after these pauses until its words are ready.
const AI_CHECK_DELAYS = [2000, 2000, 3000, 5000];

// Insight cards and money tips worked out from the user's own history.
// Re-fetched (after a short pause) whenever their expenses or income change.
export function InsightsPanel({ expenses, incomes }) {
    const [state, setState] = useState({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const loadedOnce = useRef(false);

    // Changes whenever an entry is added, edited or removed.
    const signature = useMemo(() => {
        const describe = (rows) => rows.map((e) => `${e.id}:${e.amount}:${e.date}:${e.category}:${e.description}`).join("|");
        return `${describe(expenses)}#${describe(incomes)}`;
    }, [expenses, incomes]);

    useEffect(() => {
        let active = true;
        let timer;

        const load = (checks) => {
            api.get(`/insights?today=${todayISO()}`)
                .then((data) => {
                    if (!active) return;

                    loadedOnce.current = true;
                    setState({ status: "ready", data });

                    if (data.aiPending && checks < AI_CHECK_DELAYS.length) {
                        timer = setTimeout(() => load(checks + 1), AI_CHECK_DELAYS[checks]);
                    }
                })
                .catch((error) => active && setState((current) => (current.data ? current : { status: "error", message: error.message })));
        };

        // Straight away the first time; after that, wait for a pause in the changes.
        timer = setTimeout(() => load(0), loadedOnce.current ? 600 : 0);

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
                        <div className="insight-card skeleton" key={i}>
                            <span className="insight-icon" />
                            <span className="skeleton-lines">
                                <i />
                                <i />
                                <i />
                            </span>
                        </div>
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
                                    {/* The key replays the fade when the AI's wording arrives. */}
                                    <div className="insight-words" key={card.title + card.body}>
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
                                        <span className="insight-words" key={tip.title + tip.body}>
                                            <strong>{tip.title}</strong>
                                            <span>{tip.body}</span>
                                        </span>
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
