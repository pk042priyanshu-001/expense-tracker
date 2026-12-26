import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
    ArrowRight,
    CalendarDays,
    Calculator,
    Camera,
    Car,
    Check,
    CodeXml,
    DatabaseZap,
    Gauge,
    Gift,
    ImageOff,
    Keyboard,
    Mic,
    Moon,
    Pause,
    PiggyBank,
    Play,
    Repeat,
    Search,
    Sparkles,
    Sun,
    Trash2,
    Utensils,
} from "lucide-react";
import { ACCENTS, applyAppearance, rememberAppearance, resolveTheme, savedAppearance } from "../lib/appearance";
import { WhatsAppShareLink } from "../components/ShareWhatsApp";
import { SOURCE_URL } from "../lib/links";
import "../marketing.css";

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Adds "is-visible" once the element scrolls into view (for the gentle reveal).
function useReveal() {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const node = ref.current;
        if (!node || !("IntersectionObserver" in window)) {
            setVisible(true);
            return undefined;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { rootMargin: "0px 0px -10% 0px" }
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    return [ref, visible];
}

function Reveal({ as: Tag = "div", className = "", children, ...rest }) {
    const [ref, visible] = useReveal();

    return (
        <Tag ref={ref} className={`lp-reveal ${visible ? "is-visible" : ""} ${className}`} {...rest}>
            {children}
        </Tag>
    );
}

// ---------- Hero: a Quick add demo that types itself ----------

const SENTENCE = "dinner with Rahul 450 kal, auto 80, got 2k from mom";

const DRAFTS = [
    { icon: Utensils, label: "Dinner with Rahul", meta: "Food · Yesterday", amount: "₹450" },
    { icon: Car, label: "Auto", meta: "Travel · Today", amount: "₹80" },
    { icon: Gift, label: "Money from mom", meta: "Gift · Today", amount: "+₹2,000", income: true },
];

// typing -> reading -> done, then starts again. With reduced motion it simply
// shows the finished state.
function QuickAddDemo() {
    const reduced = prefersReducedMotion();
    const [state, setState] = useState(reduced ? { chars: SENTENCE.length, phase: "done" } : { chars: 0, phase: "typing" });
    const [paused, setPaused] = useState(reduced);
    const [onScreen, setOnScreen] = useState(true);
    const rootRef = useRef(null);

    // Stop the loop while the demo is scrolled out of view.
    useEffect(() => {
        const node = rootRef.current;
        if (!node || !("IntersectionObserver" in window)) return undefined;
        const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (paused || !onScreen) return undefined;

        const next = {
            typing: () =>
                state.chars < SENTENCE.length
                    ? [{ chars: state.chars + 1, phase: "typing" }, 38]
                    : [{ ...state, phase: "reading" }, 500],
            reading: () => [{ ...state, phase: "done" }, 1100],
            done: () => [{ chars: 0, phase: "typing" }, 4200],
        }[state.phase]();

        const timer = setTimeout(() => setState(next[0]), next[1]);
        return () => clearTimeout(timer);
    }, [state, paused, onScreen]);

    const done = state.phase === "done";

    return (
        <div className="lp-window lp-quickadd" ref={rootRef}>
            <div className="lp-window-head">
                <span className="lp-eyebrow-small">
                    <Sparkles size={13} aria-hidden="true" /> AI quick add
                </span>
                {!reduced && (
                    <button
                        type="button"
                        className="lp-pause"
                        onClick={() => setPaused((value) => !value)}
                        aria-label={paused ? "Play the demo" : "Pause the demo"}
                    >
                        {paused ? <Play size={13} /> : <Pause size={13} />}
                    </button>
                )}
            </div>

            <div className="lp-typed" aria-hidden="true">
                {SENTENCE.slice(0, state.chars)}
                {state.phase === "typing" && <span className="lp-caret" />}
            </div>
            <p className="sr-only">
                Example: you type &ldquo;{SENTENCE}&rdquo; and Expensely makes three entries: dinner with Rahul ₹450 yesterday,
                auto ₹80 today, and ₹2,000 received from mom today.
            </p>

            <div className="lp-drafts" aria-hidden="true">
                {state.phase === "reading" && (
                    <p className="lp-reading">
                        <span className="lp-dots">
                            <span />
                            <span />
                            <span />
                        </span>
                        Reading your note…
                    </p>
                )}

                {done &&
                    DRAFTS.map(({ icon: Icon, label, meta, amount, income }, index) => (
                        <div className={`lp-draft ${income ? "income" : ""}`} key={label} style={{ "--i": index }}>
                            <span className="lp-draft-icon">
                                <Icon size={16} />
                            </span>
                            <span className="lp-draft-text">
                                <strong>{label}</strong>
                                <span>{meta}</span>
                            </span>
                            <span className="lp-draft-amount">{amount}</span>
                        </div>
                    ))}
            </div>

            <div className={`lp-window-foot ${done ? "show" : ""}`} aria-hidden="true">
                <span>Made by AI. Check before saving.</span>
                <span className="lp-fake-button">Save 3 entries</span>
            </div>
        </div>
    );
}

function Donut({ parts, size = 84 }) {
    const stops = parts.map(({ value, color }, index) => {
        const start = parts.slice(0, index).reduce((total, part) => total + part.value, 0);
        return `${color} ${start}% ${start + value}%`;
    });

    return <span className="lp-donut" style={{ "--size": `${size}px`, background: `conic-gradient(${stops.join(", ")})` }} aria-hidden="true" />;
}

const SPEND_PARTS = [
    { label: "Bills", value: 56, color: "var(--series-1)" },
    { label: "Food", value: 25, color: "var(--series-2)" },
    { label: "Shopping", value: 8, color: "var(--series-3)" },
    { label: "Travel", value: 7, color: "var(--series-4)" },
    { label: "Fun", value: 4, color: "var(--series-5)" },
];

function Hero() {
    return (
        <section className="lp-hero" aria-labelledby="hero-title">
            <div className="lp-hero-copy">
                <p className="lp-chip">
                    <Sparkles size={14} aria-hidden="true" />
                    New: AI that understands Hinglish
                </p>
                <h1 id="hero-title">
                    Say what you spent.
                    <span className="lp-gradient-text"> Expensely does the rest.</span>
                </h1>
                <p className="lp-lead">
                    Type a sentence, snap a bill or send a voice note in English, Hindi or Hinglish. Expensely turns it into
                    neat entries, then shows you where your money really goes.
                </p>

                <div className="lp-actions">
                    <Link to="/signup" className="lp-btn lp-btn-primary">
                        Start for free
                        <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                    <Link to="/login" className="lp-btn lp-btn-ghost">
                        I have an account
                    </Link>
                </div>

                <ul className="lp-ticks">
                    <li>
                        <Check size={15} aria-hidden="true" /> Free to use
                    </li>
                    <li>
                        <Check size={15} aria-hidden="true" /> No bank login needed
                    </li>
                    <li>
                        <Check size={15} aria-hidden="true" /> Works on your phone
                    </li>
                </ul>
            </div>

            <div className="lp-hero-visual">
                <div className="lp-float lp-float-insight" aria-hidden="true">
                    <span className="lp-float-icon positive">
                        <Gauge size={16} />
                    </span>
                    <span>
                        <strong>Spending is 18% lower</strong>
                        <span>than usual by this date. Nice going.</span>
                    </span>
                </div>

                <QuickAddDemo />

                <div className="lp-float lp-float-ask" aria-hidden="true">
                    <p className="lp-ask-q">Where did my money go this month?</p>
                    <div className="lp-ask-body">
                        <Donut parts={SPEND_PARTS} size={64} />
                        <ul>
                            {SPEND_PARTS.slice(0, 3).map((part) => (
                                <li key={part.label}>
                                    <i style={{ background: part.color }} />
                                    {part.label}
                                    <b>{part.value}%</b>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ---------- Three ways to add ----------

function WaysToAdd() {
    return (
        <section className="lp-section" id="features" aria-labelledby="ways-title">
            <Reveal className="lp-section-head">
                <p className="lp-eyebrow">Add in seconds</p>
                <h2 id="ways-title">Three ways in. Zero forms to fill.</h2>
                <p className="lp-sub">Use whichever is quickest right now. You always get to check before anything is saved.</p>
            </Reveal>

            <div className="lp-ways">
                <Reveal as="article" className="lp-card lp-way">
                    <span className="lp-icon-badge">
                        <Keyboard size={20} aria-hidden="true" />
                    </span>
                    <h3>Type it</h3>
                    <p>One line with everything in it. Press ⌘K from anywhere.</p>
                    <div className="lp-mini" aria-hidden="true">
                        <div className="lp-mini-input">chai 20, metro 45, petrol 500</div>
                        <div className="lp-mini-chips">
                            <span>Food ₹20</span>
                            <span>Travel ₹45</span>
                            <span>Travel ₹500</span>
                        </div>
                    </div>
                </Reveal>

                <Reveal as="article" className="lp-card lp-way" style={{ "--delay": "80ms" }}>
                    <span className="lp-icon-badge">
                        <Camera size={20} aria-hidden="true" />
                    </span>
                    <h3>Snap it</h3>
                    <p>Photograph a bill or payslip. It finds the grand total, not the subtotal.</p>
                    <div className="lp-mini lp-receipt" aria-hidden="true">
                        <span className="lp-receipt-line" />
                        <b>CHAAYOS CAFE</b>
                        <span>Masala chai x2 ...... 260</span>
                        <span>Poha x1 ............. 180</span>
                        <span>GST ................. 29</span>
                        <b className="lp-receipt-total">
                            Total ₹609 <Check size={14} />
                        </b>
                    </div>
                </Reveal>

                <Reveal as="article" className="lp-card lp-way" style={{ "--delay": "160ms" }}>
                    <span className="lp-icon-badge">
                        <Mic size={20} aria-hidden="true" />
                    </span>
                    <h3>Say it</h3>
                    <p>Speak like you normally do. &ldquo;Kal&rdquo; means yesterday, &ldquo;dedh sau&rdquo; means 150.</p>
                    <div className="lp-mini" aria-hidden="true">
                        <div className="lp-wave">
                            {Array.from({ length: 24 }, (_, i) => (
                                <span key={i} style={{ "--i": i }} />
                            ))}
                        </div>
                        <p className="lp-heard">&ldquo;Kal Barbeque Nation pe 1,800 ka dinner&rdquo;</p>
                    </div>
                </Reveal>
            </div>
        </section>
    );
}

// ---------- Ask AI ----------

const FOOD_MONTHS = [
    { label: "Oct", value: 9294 },
    { label: "Nov", value: 9829 },
    { label: "Dec", value: 8128 },
];

function AskSection() {
    const max = Math.max(...FOOD_MONTHS.map((m) => m.value));

    return (
        <section className="lp-section lp-split" aria-labelledby="ask-title">
            <Reveal className="lp-split-copy">
                <p className="lp-eyebrow">Ask AI</p>
                <h2 id="ask-title">Ask your money anything.</h2>
                <p className="lp-sub">
                    Questions in plain words, answers from your own records, with a chart when it helps. It even replies in
                    Hinglish if you ask in Hinglish.
                </p>
                <ul className="lp-examples">
                    <li>Where did my money go this month?</li>
                    <li>What were my 5 biggest expenses this year?</li>
                    <li>Am I saving more than last month?</li>
                </ul>
            </Reveal>

            <Reveal className="lp-window lp-chat" aria-hidden="true">
                <p className="lp-bubble">food pe kitna kharch hua pichle 3 mahine mein?</p>
                <div className="lp-answer">
                    <p className="lp-eyebrow-small">
                        <Sparkles size={13} /> Expensely AI
                    </p>
                    <p>
                        Pichle 3 mahine mein aapne Food par <b>₹27,251</b> kharch kiye. Sabse zyada November mein, ₹9,829.
                    </p>
                    <div className="lp-bars">
                        {FOOD_MONTHS.map((m, i) => (
                            <div className="lp-bar" key={m.label}>
                                <span className="lp-bar-value">₹{m.value.toLocaleString("en-IN")}</span>
                                <span className="lp-bar-fill" style={{ "--h": `${(m.value / max) * 100}%`, "--i": i }} />
                                <span className="lp-bar-label">{m.label}</span>
                            </div>
                        ))}
                    </div>
                    <p className="lp-looked">
                        <Search size={12} /> Expenses by month (Food), 1 Oct – 25 Dec
                    </p>
                </div>
            </Reveal>
        </section>
    );
}

// ---------- Insights bento ----------

function AccentPicker() {
    const [accent, setAccent] = useState(() => document.documentElement.dataset.accent || "purple");

    const choose = (id) => {
        const appearance = { ...savedAppearance(), accent: id };
        applyAppearance(appearance);
        rememberAppearance(appearance);
        setAccent(id);
    };

    return (
        <div className="lp-swatches" role="group" aria-label="Try an accent colour">
            {ACCENTS.map(({ id, label, swatch }) => (
                <button
                    key={id}
                    type="button"
                    className={`lp-swatch ${accent === id ? "active" : ""}`}
                    style={{ "--swatch": swatch }}
                    onClick={() => choose(id)}
                    aria-pressed={accent === id}
                    aria-label={label}
                    title={label}
                />
            ))}
        </div>
    );
}

// A month of made-up spending, shaded like the app's calendar.
const HEAT = [0, 2, 1, 0, 3, 1, 0, 1, 2, 4, 1, 0, 2, 3, 1, 1, 0, 2, 1, 3, 4, 2, 0, 1, 1, 2, 0, 3, 1, 2];

function InsightsBento() {
    return (
        <section className="lp-section" id="insights" aria-labelledby="insights-title">
            <Reveal className="lp-section-head">
                <p className="lp-eyebrow">Insights</p>
                <h2 id="insights-title">It notices what you'd miss.</h2>
                <p className="lp-sub">
                    Patterns from your own history, worked out by the app itself. The AI only puts them into friendly words, so
                    the numbers are always real.
                </p>
            </Reveal>

            <div className="lp-bento">
                <Reveal as="article" className="lp-card lp-tile lp-tile-wide">
                    <span className="lp-float-icon warning">
                        <Gauge size={18} aria-hidden="true" />
                    </span>
                    <h3>Food is up 34% this month</h3>
                    <p>₹9,200 so far, against about ₹6,900 by this date usually.</p>
                    <div className="lp-pace" aria-hidden="true">
                        <span style={{ "--w": "100%" }} className="now" />
                        <span style={{ "--w": "75%" }} className="usual" />
                    </div>
                    <p className="lp-legend" aria-hidden="true">
                        <i className="now" /> This month <i className="usual" /> Usual
                    </p>
                </Reveal>

                <Reveal as="article" className="lp-card lp-tile" style={{ "--delay": "60ms" }}>
                    <span className="lp-float-icon">
                        <Repeat size={18} aria-hidden="true" />
                    </span>
                    <h3>Netflix renews in 3 days</h3>
                    <p>It spots your monthly regulars and reminds you before they're due.</p>
                </Reveal>

                <Reveal as="article" className="lp-card lp-tile" style={{ "--delay": "120ms" }}>
                    <span className="lp-float-icon positive">
                        <PiggyBank size={18} aria-hidden="true" />
                    </span>
                    <h3>You kept 34% of your income</h3>
                    <p>Last month's savings rate, every month, without a spreadsheet.</p>
                </Reveal>

                <Reveal as="article" className="lp-card lp-tile" style={{ "--delay": "60ms" }}>
                    <span className="lp-float-icon">
                        <CalendarDays size={18} aria-hidden="true" />
                    </span>
                    <h3>See your month at a glance</h3>
                    <div className="lp-heat" aria-hidden="true">
                        {HEAT.map((level, i) => (
                            <span key={i} className={`h${level}`} />
                        ))}
                    </div>
                </Reveal>

                <Reveal as="article" className="lp-card lp-tile lp-tile-theme" style={{ "--delay": "120ms" }}>
                    <div className="lp-theme-top">
                        <div>
                            <h3>Make it yours</h3>
                            <p>Light, dark or automatic, five accent colours, and a little festive touch for Diwali, Holi and more. Try one:</p>
                        </div>
                        <AccentPicker />
                    </div>
                    <div className="lp-theme-previews" aria-hidden="true">
                        {["light", "dark"].map((mode) => (
                            <div className={`lp-theme-preview ${mode}`} key={mode}>
                                <span className="lp-tp-side">
                                    <i />
                                    <i />
                                    <i />
                                </span>
                                <span className="lp-tp-main">
                                    <i className="lp-tp-title" />
                                    <span className="lp-tp-bars">
                                        {[60, 85, 45, 100, 70, 55, 90].map((h, i) => (
                                            <i key={i} style={{ height: `${h}%` }} />
                                        ))}
                                    </span>
                                </span>
                                <b>{mode === "light" ? "Light" : "Dark"}</b>
                            </div>
                        ))}
                    </div>
                </Reveal>
            </div>
        </section>
    );
}

// ---------- How it works ----------

const STEPS = [
    { title: "Create a free account", body: "Just a name, email and password. No bank details, no card." },
    { title: "Add as you go", body: "Type, snap or say it. Check the drafts, save in one tap." },
    { title: "See where it goes", body: "Insights on your Dashboard, and answers whenever you ask." },
];

function Steps() {
    return (
        <section className="lp-section" id="how" aria-labelledby="how-title">
            <Reveal className="lp-section-head">
                <p className="lp-eyebrow">How it works</p>
                <h2 id="how-title">Up and running in a minute.</h2>
            </Reveal>

            <ol className="lp-steps">
                {STEPS.map((step, index) => (
                    <Reveal as="li" className="lp-step" key={step.title} style={{ "--delay": `${index * 80}ms` }}>
                        <span className="lp-step-number" aria-hidden="true">
                            {index + 1}
                        </span>
                        <h3>{step.title}</h3>
                        <p>{step.body}</p>
                    </Reveal>
                ))}
            </ol>
        </section>
    );
}

// ---------- Privacy ----------

const PROMISES = [
    {
        icon: Calculator,
        title: "The app does the maths",
        body: "Totals and insights are calculated by Expensely itself. An AI rewording that changes a figure is thrown away.",
    },
    {
        icon: DatabaseZap,
        title: "AI never touches your data directly",
        body: "Ask AI can only run fixed, read-only lookups on your own account. Nobody else's data, nothing changed.",
    },
    {
        icon: ImageOff,
        title: "We don't store photos or voice notes",
        body: "They go to Google's Gemini (and Deepgram for live captions) to be read, and are never saved by Expensely. Only the entry you save is stored.",
    },
    {
        icon: Trash2,
        title: "Your account, your call",
        body: "Passwords are hashed, sessions use secure cookies, and you can delete your account and data any time.",
    },
];

function Privacy() {
    return (
        <section className="lp-section" id="privacy" aria-labelledby="privacy-title">
            <Reveal className="lp-section-head">
                <p className="lp-eyebrow">Privacy</p>
                <h2 id="privacy-title">Smart, without being nosy.</h2>
            </Reveal>

            <div className="lp-promises">
                {PROMISES.map(({ icon: Icon, title, body }, index) => (
                    <Reveal as="article" className="lp-promise" key={title} style={{ "--delay": `${index * 60}ms` }}>
                        <span className="lp-icon-badge">
                            <Icon size={20} aria-hidden="true" />
                        </span>
                        <div>
                            <h3>{title}</h3>
                            <p>{body}</p>
                        </div>
                    </Reveal>
                ))}
            </div>
        </section>
    );
}

// ---------- How it's built ----------

const STACK = ["React 19", "Vite", "Express 5", "PostgreSQL", "Gemini", "Deepgram", "Netlify", "Render"];

const CHOICES = [
    {
        title: "The AI never does the sums",
        body: "Insights are plain arithmetic in code. Gemini only rewords them, and any rewording with a number the app didn't supply is rejected.",
    },
    {
        title: "Ask AI can't run its own SQL",
        body: "It picks from two read-only lookups. The queries are fixed and parameterised, and always limited to the signed-in user.",
    },
    {
        title: "It copes when things are slow",
        body: "If one AI model is busy the next one is tried, voice notes work without live captions, and pages show up straight away while the free server wakes from sleep.",
    },
    {
        title: "Tested end to end",
        body: "100+ API tests run against a real in-memory Postgres, with the AI faked so they're quick and free to run.",
    },
];

function HowItsBuilt() {
    return (
        <section className="lp-section" id="built" aria-labelledby="built-title">
            <Reveal className="lp-built">
                <div className="lp-built-head">
                    <div>
                        <p className="lp-eyebrow">Under the hood</p>
                        <h2 id="built-title">How it's built.</h2>
                        <p className="lp-sub">A full-stack project by Priyanshu Katiyar. The code is public, so have a look around.</p>
                    </div>
                    <a className="lp-btn lp-btn-ghost" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                        <CodeXml size={18} aria-hidden="true" />
                        View source on GitHub
                        <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                </div>

                <ul className="lp-stack" aria-label="Built with">
                    {STACK.map((name) => (
                        <li key={name}>{name}</li>
                    ))}
                </ul>

                <div className="lp-choices">
                    {CHOICES.map(({ title, body }) => (
                        <div key={title}>
                            <h3>{title}</h3>
                            <p>{body}</p>
                        </div>
                    ))}
                </div>
            </Reveal>
        </section>
    );
}

// ---------- Page ----------

function ThemeToggle() {
    const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || resolveTheme(savedAppearance().theme));
    const next = theme === "dark" ? "light" : "dark";

    const toggle = () => {
        const appearance = { ...savedAppearance(), theme: next };
        applyAppearance(appearance);
        rememberAppearance(appearance);
        setTheme(next);
    };

    return (
        <button type="button" className="lp-icon-button" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
    );
}

export function Landing() {
    useEffect(() => {
        document.title = "Expensely: track every rupee by just saying it";
        return () => {
            document.title = "Expensely: Expense Tracker";
        };
    }, []);

    return (
        <div className="lp">
            <a href="#main" className="lp-skip">
                Skip to content
            </a>

            <header className="lp-nav">
                <Link to="/" className="lp-brand" aria-label="Expensely home">
                    <span className="brand-mark">₹</span>
                    <span>Expensely</span>
                </Link>

                <nav className="lp-nav-links" aria-label="Sections">
                    <a href="#features">Features</a>
                    <a href="#insights">Insights</a>
                    <a href="#how">How it works</a>
                    <a href="#privacy">Privacy</a>
                    <a href="#built">How it's built</a>
                </nav>

                <div className="lp-nav-actions">
                    <ThemeToggle />
                    <Link to="/login" className="lp-nav-signin">
                        Sign in
                    </Link>
                    <Link to="/signup" className="lp-btn lp-btn-primary lp-btn-small">
                        Get started
                    </Link>
                </div>
            </header>

            <main id="main">
                <Hero />
                <WaysToAdd />
                <AskSection />
                <InsightsBento />
                <Steps />
                <Privacy />
                <HowItsBuilt />

                <Reveal as="section" className="lp-cta" aria-labelledby="cta-title">
                    <h2 id="cta-title">Know where every rupee goes.</h2>
                    <p>Free, quick to start, and nicer than a spreadsheet.</p>
                    <div className="lp-actions">
                        <Link to="/signup" className="lp-btn lp-btn-light">
                            Create your free account
                            <ArrowRight size={18} aria-hidden="true" />
                        </Link>
                        <Link to="/login" className="lp-btn lp-btn-outline-light">
                            Sign in
                        </Link>
                    </div>
                    <WhatsAppShareLink className="lp-cta-share">Know someone who needs this? Share it on WhatsApp</WhatsAppShareLink>
                </Reveal>
            </main>

            <footer className="lp-footer">
                <span className="lp-brand">
                    <span className="brand-mark">₹</span>
                    <span>Expensely</span>
                </span>
                <span>Made in India for people who'd rather not do maths.</span>
                <nav aria-label="Account">
                    <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                        Source code
                    </a>
                    <WhatsAppShareLink iconSize={15}>Share</WhatsAppShareLink>
                    <Link to="/login">Sign in</Link>
                    <Link to="/signup">Create account</Link>
                </nav>
            </footer>
        </div>
    );
}
