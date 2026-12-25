import { useState } from "react";
import { useMoney } from "../context/hooks";

// Colours for the parts of a donut, always used in this order. Checked for
// colour-blind separation; values are always written out too, so colour is
// never the only way to tell the parts apart.
// Defined in App.css so they follow the theme and accent colour.
const SERIES = [1, 2, 3, 4, 5, 6].map((n) => `var(--series-${n})`);

function percent(value, total) {
    return total > 0 ? Math.round((value / total) * 100) : 0;
}

function Donut({ points, money }) {
    const [active, setActive] = useState(null);
    const total = points.reduce((sum, point) => sum + point.value, 0);

    const radius = 70;
    const circumference = 2 * Math.PI * radius;
    const gap = points.length > 1 ? 3 : 0;

    // Where each part starts and how long it is, along the ring.
    const lengths = points.map((point) => (point.value / total) * circumference);
    const starts = lengths.map((_, index) => lengths.slice(0, index).reduce((sum, length) => sum + length, 0));

    return (
        <div className="donut-chart">
            <svg viewBox="0 0 200 200" className="donut-svg" aria-hidden="true">
                <circle cx="100" cy="100" r={radius} className="donut-track" />
                {points.map((point, index) => (
                    <circle
                        key={`${index}:${point.label}`}
                        cx="100"
                        cy="100"
                        r={radius}
                        className={`donut-segment ${active !== null && active !== index ? "faded" : ""}`}
                        strokeDasharray={`${Math.max(lengths[index] - gap, 0.5)} ${circumference}`}
                        strokeDashoffset={-starts[index]}
                        style={{ "--i": index, stroke: SERIES[index] }}
                        onPointerEnter={() => setActive(index)}
                        onPointerLeave={() => setActive(null)}
                    />
                ))}
                <text x="100" y="96" className="donut-total">
                    {money(active === null ? total : points[active].value)}
                </text>
                <text x="100" y="118" className="donut-caption">
                    {active === null ? "Total" : points[active].label}
                </text>
            </svg>

            <ul className="chart-key">
                {points.map((point, index) => (
                    <li
                        key={`${index}:${point.label}`}
                        className={active === index ? "active" : ""}
                        onPointerEnter={() => setActive(index)}
                        onPointerLeave={() => setActive(null)}
                    >
                        <span className="key-swatch" style={{ background: SERIES[index] }} aria-hidden="true" />
                        <span className="key-label">{point.label}</span>
                        <span className="key-value">{money(point.value)}</span>
                        <span className="key-percent">{percent(point.value, total)}%</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function Bars({ points, money }) {
    const max = Math.max(...points.map((point) => point.value), 0);

    return (
        <ul className="bar-rows">
            {points.map((point, index) => (
                <li key={`${index}:${point.label}`} style={{ "--i": index }}>
                    <span className="bar-label" title={point.label}>
                        {point.label}
                    </span>
                    <span className="bar-track">
                        <span className="bar-fill" style={{ width: `${max > 0 ? (point.value / max) * 100 : 0}%` }} />
                    </span>
                    <span className="bar-value">{money(point.value)}</span>
                </li>
            ))}
        </ul>
    );
}

// Lines are drawn in a stretched SVG; dots, labels and the tooltip are HTML on
// top so they keep their shape at any width.
function Line({ points, money }) {
    const [active, setActive] = useState(null);
    const values = points.map((point) => point.value);
    const low = Math.min(0, ...values);
    const high = Math.max(...values) * 1.12 || 1;

    const x = (index) => (points.length === 1 ? 50 : (index / (points.length - 1)) * 100);
    const y = (value) => 100 - ((value - low) / (high - low)) * 100;
    const path = points.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point.value)}`).join(" ");

    const pick = (event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const fraction = (event.clientX - box.left) / box.width;
        setActive(Math.min(points.length - 1, Math.max(0, Math.round(fraction * (points.length - 1)))));
    };

    const onKeyDown = (event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            const step = event.key === "ArrowRight" ? 1 : -1;
            setActive((current) => Math.min(points.length - 1, Math.max(0, (current ?? -step) + step)));
        }
    };

    // Label every point when there are few, otherwise every other one.
    const showLabel = (index) => points.length <= 6 || index % 2 === 0 || index === points.length - 1;

    return (
        <div className="line-chart">
            <div
                className="line-plot"
                tabIndex={0}
                aria-label="Chart. Use the left and right arrow keys to read each point."
                onPointerMove={pick}
                onPointerLeave={() => setActive(null)}
                onKeyDown={onKeyDown}
                onBlur={() => setActive(null)}
            >
                <span className="line-gridlabel top">{money(Math.round(high))}</span>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                        <linearGradient id="line-area" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" style={{ stopColor: "var(--accent-bright)" }} stopOpacity="0.18" />
                            <stop offset="100%" style={{ stopColor: "var(--accent-bright)" }} stopOpacity="0" />
                        </linearGradient>
                    </defs>
                    <line x1="0" x2="100" y1="0" y2="0" className="line-grid" />
                    <line x1="0" x2="100" y1="50" y2="50" className="line-grid" />
                    <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="line-baseline" />
                    <path d={`${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill="url(#line-area)" />
                    <path d={path} className="line-path" />
                    {active !== null && (
                        <line x1={x(active)} x2={x(active)} y1="0" y2="100" className="line-crosshair" />
                    )}
                </svg>

                {points.map((point, index) => (
                    <span
                        key={`${index}:${point.label}`}
                        className={`line-dot ${active === index ? "active" : ""}`}
                        style={{ left: `${x(index)}%`, top: `${y(point.value)}%` }}
                    />
                ))}

                {active !== null && (
                    <div
                        className={`chart-tooltip ${x(active) > 70 ? "left" : ""}`}
                        style={{ left: `${x(active)}%`, top: `${y(points[active].value)}%` }}
                        role="status"
                    >
                        <span>{points[active].label}</span>
                        <strong>{money(points[active].value)}</strong>
                    </div>
                )}
            </div>

            <div className="line-labels" aria-hidden="true">
                {points.map((point, index) => (
                    <span key={`${index}:${point.label}`} style={{ left: `${x(index)}%` }}>
                        {showLabel(index) ? point.label : ""}
                    </span>
                ))}
            </div>
        </div>
    );
}

// The chart that comes with an AI answer: { type, title, points: [{label, value}] }.
export function AnswerChart({ chart }) {
    const money = useMoney();
    const positive = chart.points.filter((point) => point.value > 0);

    // Donuts and bars only make sense for positive parts; a donut with more
    // than six parts is hard to read, so it becomes a bar chart.
    let type = chart.type;
    if (type === "donut" && positive.length > SERIES.length) type = "bar";
    const points = type === "line" ? chart.points : positive;

    if (points.length === 0) {
        return null;
    }

    return (
        <figure className="answer-chart">
            <figcaption>{chart.title}</figcaption>

            {type === "donut" && <Donut points={points} money={money} />}
            {type === "bar" && <Bars points={points} money={money} />}
            {type === "line" && <Line points={points} money={money} />}

            <table className="sr-only">
                <caption>{chart.title}</caption>
                <tbody>
                    {points.map((point, index) => (
                        <tr key={`${index}:${point.label}`}>
                            <th scope="row">{point.label}</th>
                            <td>{money(point.value)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
}
