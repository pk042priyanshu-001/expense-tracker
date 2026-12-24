// Small decorative illustrations for the Dashboard's festive greeting.
// Purely decorative: hidden from screen readers, and the animations stop for
// people who've asked their device for reduced motion (see App.css).

function Christmas() {
    const bulbs = [
        [22, 22, "#ef4444"], [52, 31, "#f59e0b"], [84, 36, "#22c55e"], [118, 37, "#3b82f6"],
        [152, 34, "#ef4444"], [184, 28, "#f59e0b"], [214, 19, "#22c55e"], [240, 10, "#3b82f6"],
    ];
    const snow = [[30, 70], [70, 96], [110, 60], [150, 104], [205, 84], [236, 58], [180, 66], [58, 50]];

    return (
        <>
            <path d="M6 12 Q 130 58 254 4" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
            {bulbs.map(([x, y, color], i) => (
                <g key={i} className="twinkle" style={{ animationDelay: `${(i % 4) * 0.35}s` }}>
                    <rect x={x - 2} y={y - 6} width="4" height="4" rx="1" fill="currentColor" opacity="0.5" />
                    <ellipse cx={x} cy={y + 3} rx="4.5" ry="6" fill={color} />
                </g>
            ))}
            <g transform="translate(196 50)">
                <polygon points="22,0 40,26 31,26 46,48 35,48 50,70 -6,70 9,48 -2,48 13,26 4,26" fill="#16a34a" />
                <rect x="17" y="70" width="10" height="9" rx="1.5" fill="#92400e" />
                <polygon points="22,-9 25,-2 32,-2 26.5,2.5 28.5,9.5 22,5.5 15.5,9.5 17.5,2.5 12,-2 19,-2" fill="#facc15" className="twinkle" />
                <circle cx="14" cy="38" r="3" fill="#ef4444" />
                <circle cx="31" cy="54" r="3" fill="#facc15" />
                <circle cx="19" cy="60" r="2.6" fill="#3b82f6" />
                <circle cx="28" cy="30" r="2.4" fill="#f8fafc" />
            </g>
            {snow.map(([x, y], i) => (
                <circle key={i} className="snowflake" cx={x} cy={y} r={i % 3 === 0 ? 2.6 : 1.8} fill="#cbd5e1" style={{ animationDelay: `${i * 0.6}s` }} />
            ))}
        </>
    );
}

function NewYear() {
    const burst = (cx, cy, r, color, delay) => (
        <g className="burst" style={{ animationDelay: delay, transformOrigin: `${cx}px ${cy}px` }}>
            {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                return (
                    <line
                        key={i}
                        x1={cx + Math.cos(a) * r * 0.35}
                        y1={cy + Math.sin(a) * r * 0.35}
                        x2={cx + Math.cos(a) * r}
                        y2={cy + Math.sin(a) * r}
                        stroke={color}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                    />
                );
            })}
        </g>
    );
    const confetti = [[40, 90, "#f43f5e"], [80, 104, "#facc15"], [120, 86, "#22c55e"], [170, 100, "#3b82f6"], [215, 92, "#a855f7"], [60, 70, "#f97316"], [235, 112, "#14b8a6"]];

    return (
        <>
            {burst(70, 38, 26, "#facc15", "0s")}
            {burst(160, 30, 22, "#f472b6", "0.7s")}
            {burst(225, 52, 18, "#60a5fa", "1.3s")}
            {confetti.map(([x, y, color], i) => (
                <rect key={i} className="confetti" x={x} y={y} width="7" height="3.5" rx="1" fill={color} style={{ animationDelay: `${i * 0.4}s`, transformOrigin: `${x + 3}px ${y + 2}px` }} />
            ))}
        </>
    );
}

function Diwali() {
    const diya = (x, delay) => (
        <g transform={`translate(${x} 62)`} key={x}>
            <ellipse cx="22" cy="2" rx="16" ry="20" fill="#fde68a" opacity="0.25" className="glow" style={{ animationDelay: delay }} />
            <path className="flame" d="M22 -14 C 28 -4 28 4 22 8 C 16 4 16 -4 22 -14 Z" fill="url(#flame)" style={{ animationDelay: delay, transformOrigin: "22px 8px" }} />
            <path d="M2 10 H42 C 40 26 30 32 22 32 C 14 32 4 26 2 10 Z" fill="#c2410c" />
            <path d="M2 10 H42 C 41 14 39 17 36 19 H8 C 5 17 3 14 2 10 Z" fill="#ea580c" />
            <circle cx="12" cy="24" r="1.6" fill="#fde68a" />
            <circle cx="22" cy="27" r="1.6" fill="#fde68a" />
            <circle cx="32" cy="24" r="1.6" fill="#fde68a" />
        </g>
    );

    return (
        <>
            <defs>
                <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fef08a" />
                    <stop offset="0.6" stopColor="#f59e0b" />
                    <stop offset="1" stopColor="#ea580c" />
                </linearGradient>
            </defs>
            {[[20, 28], [60, 18], [100, 30], [140, 16], [180, 26], [220, 20], [245, 34]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="2" fill="#f59e0b" className="twinkle" style={{ animationDelay: `${i * 0.3}s` }} />
            ))}
            {diya(30, "0s")}
            {diya(108, "0.4s")}
            {diya(186, "0.8s")}
        </>
    );
}

function Holi() {
    const splashes = [
        [60, 50, 34, "#ec4899"], [118, 74, 30, "#facc15"], [170, 42, 32, "#22c55e"],
        [222, 76, 28, "#3b82f6"], [96, 30, 20, "#f97316"], [200, 102, 18, "#a855f7"],
    ];

    return (
        <>
            <defs>
                <filter id="holi-soft" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="7" />
                </filter>
            </defs>
            {splashes.map(([x, y, r, color], i) => (
                <circle key={i} className="splash" cx={x} cy={y} r={r} fill={color} opacity="0.55" filter="url(#holi-soft)" style={{ animationDelay: `${i * 0.5}s`, transformOrigin: `${x}px ${y}px` }} />
            ))}
            {splashes.map(([x, y, , color], i) => (
                <circle key={`d${i}`} cx={x + 26} cy={y - 18} r="3" fill={color} />
            ))}
        </>
    );
}

function Independence() {
    return (
        <g transform="translate(70 14)">
            <rect x="0" y="0" width="4" height="100" rx="2" fill="#94a3b8" />
            <g className="wave">
                <path d="M4 4 C 40 -4 70 14 120 6 V 30 C 70 38 40 20 4 28 Z" fill="#ff9933" />
                <path d="M4 28 C 40 20 70 38 120 30 V 54 C 70 62 40 44 4 52 Z" fill="#ffffff" stroke="#e2e8f0" strokeWidth="0.5" />
                <path d="M4 52 C 40 44 70 62 120 54 V 78 C 70 86 40 68 4 76 Z" fill="#138808" />
                <circle cx="62" cy="41" r="9" fill="none" stroke="#1e3a8a" strokeWidth="1.6" />
                {Array.from({ length: 12 }, (_, i) => {
                    const a = (i / 12) * Math.PI * 2;
                    return <line key={i} x1="62" y1="41" x2={62 + Math.cos(a) * 9} y2={41 + Math.sin(a) * 9} stroke="#1e3a8a" strokeWidth="0.8" />;
                })}
            </g>
        </g>
    );
}

const SCENES = { christmas: Christmas, newyear: NewYear, diwali: Diwali, holi: Holi, independence: Independence };

export function FestiveScene({ festival }) {
    const Scene = SCENES[festival];
    if (!Scene) return null;

    return (
        <svg className={`festive-scene ${festival}`} viewBox="0 0 260 130" aria-hidden="true" focusable="false">
            <Scene />
        </svg>
    );
}
