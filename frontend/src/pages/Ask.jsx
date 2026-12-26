import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, RotateCcw, Search, Sparkles, Square, Trash2 } from "lucide-react";
import { useAi } from "../context/hooks";
import { AnswerChart } from "../components/AnswerChart";
import { canListen } from "../lib/liveVoice";
import { useVoice } from "../lib/useVoice";

const SUGGESTIONS = [
    "Where did my money go this month?",
    "What were my 5 biggest expenses this year?",
    "How much did I spend on food in the last 3 months?",
    "Am I saving more than last month?",
    "Show my spending week by week this month",
];

// Shown in turn while waiting, so a few seconds of thinking doesn't feel stuck.
const THINKING_STEPS = ["Reading your question", "Looking through your transactions", "Adding things up", "Almost there"];

function prefersReducedMotion() {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function Thinking() {
    const [step, setStep] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => setStep((current) => Math.min(current + 1, THINKING_STEPS.length - 1)), 1800);
        return () => clearInterval(timer);
    }, []);

    return (
        <p className="thinking" role="status">
            <span className="thinking-dots" aria-hidden="true">
                <span />
                <span />
                <span />
            </span>
            {THINKING_STEPS[step]}…
        </p>
    );
}

// Types a new answer out word by word; older answers appear in full.
function TypedText({ text, animate, onDone }) {
    const words = text.split(" ");
    const [count, setCount] = useState(animate && !prefersReducedMotion() ? 0 : words.length);

    useEffect(() => {
        if (count >= words.length) {
            onDone?.();
            return undefined;
        }

        const timer = setTimeout(() => setCount((current) => current + 1), 28);
        return () => clearTimeout(timer);
    }, [count, words.length, onDone]);

    const typing = count < words.length;

    return (
        <>
            <p className="answer-text" aria-hidden="true">
                {words.slice(0, count).join(" ")}
                {typing && <span className="caret" />}
            </p>
            <p className="sr-only">{text}</p>
        </>
    );
}

// onTyped: called once a new answer has finished typing and its chart is about to show.
function AnswerCard({ turn, onRetry, onSeen, onTyped }) {
    const [typed, setTyped] = useState(!turn.fresh);

    const finish = () => {
        setTyped(true);

        if (turn.fresh) {
            onSeen(turn.id);
            onTyped();
        }
    };

    return (
        <div className="ai-message">
            <p className="ai-label">
                <Sparkles size={13} aria-hidden="true" /> Expensely AI
            </p>

            {turn.status === "loading" && <Thinking />}

            {turn.status === "error" && (
                <div className="answer-error">
                    <p>{turn.error}</p>
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => onRetry(turn.id)}>
                        <RotateCcw size={14} />
                        Try again
                    </button>
                </div>
            )}

            {turn.status === "done" && (
                <>
                    <TypedText text={turn.answer} animate={turn.fresh} onDone={finish} />

                    {typed && turn.chart && <AnswerChart chart={turn.chart} />}

                    {typed && turn.lookups?.length > 0 && (
                        <div className="lookups">
                            <span>Looked at</span>
                            {turn.lookups.map((lookup) => (
                                <span key={lookup} className="lookup-chip">
                                    <Search size={12} aria-hidden="true" />
                                    {lookup}
                                </span>
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export function Ask() {
    const { status, conversation, ask, captionSession, retry, markSeen, clearConversation } = useAi();
    const [question, setQuestion] = useState("");
    const endRef = useRef(null);
    const inputRef = useRef(null);
    const [voiceError, setVoiceError] = useState(null);

    // The words go into the box rather than being sent, so they can be checked first.
    const voice = useVoice({
        getSession: captionSession,
        needsCaptions: true,
        onError: setVoiceError,
        onStop: async (session) => {
            const words = await session.stopForText();

            if (!words) {
                throw new Error("Couldn't catch that. Try again, or type your question.");
            }

            setQuestion((typed) => [typed.trim(), words].filter(Boolean).join(" ").slice(0, 500));
        },
    });
    const speaking = voice.status !== "idle";

    const toggleVoice = () => {
        setVoiceError(null);
        if (speaking) voice.stop();
        else voice.start();
    };

    // Back to the box, ready to check and send, once the microphone is done.
    useEffect(() => {
        if (!speaking && question) inputRef.current?.focus();
        // Only when speaking ends, not on every keystroke.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [speaking]);

    const busy = conversation.some((turn) => turn.status === "loading");
    const outOfRequests = status.loaded && status.remaining === 0;

    const scrollToEnd = () => {
        // After the next paint, so a chart that just appeared is included.
        requestAnimationFrame(() =>
            endRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "end" })
        );
    };

    useEffect(scrollToEnd, [conversation.length, busy]);

    const send = (text) => {
        const trimmed = text.trim();

        if (trimmed && !busy && !outOfRequests) {
            ask(trimmed);
            setQuestion("");
            inputRef.current?.focus();
        }
    };

    const onKeyDown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            send(question);
        }
    };

    if (status.loaded && !status.enabled) {
        return (
            <section className="panel page-top ask-off">
                <Sparkles size={28} aria-hidden="true" />
                <h2>AI isn't switched on</h2>
                <p className="muted">Whoever runs this server needs to add a Gemini API key to turn on Ask AI.</p>
            </section>
        );
    }

    return (
        <div className="ask-page">
            {conversation.length === 0 ? (
                <section className="ask-hero">
                    <div className="ask-orb" aria-hidden="true">
                        <Sparkles size={30} />
                    </div>
                    <p className="eyebrow">AI ASSISTANT</p>
                    <h1>Ask anything about your money</h1>
                    <p className="muted">
                        Answers come from your own transactions, with a chart when it helps.
                    </p>

                    <div className="ask-suggestions">
                        {SUGGESTIONS.map((suggestion) => (
                            <button
                                key={suggestion}
                                type="button"
                                className="chip"
                                onClick={() => send(suggestion)}
                                disabled={outOfRequests}
                            >
                                {suggestion}
                            </button>
                        ))}
                    </div>
                </section>
            ) : (
                <section className="conversation" aria-label="Conversation">
                    <div className="conversation-top">
                        <p className="eyebrow">AI ASSISTANT</p>
                        <button type="button" className="btn btn-secondary btn-small" onClick={clearConversation} disabled={busy}>
                            <Trash2 size={14} />
                            New chat
                        </button>
                    </div>

                    {conversation.map((turn) => (
                        <div key={turn.id} className="turn">
                            <p className="user-message">{turn.question}</p>
                            <AnswerCard turn={turn} onRetry={retry} onSeen={markSeen} onTyped={scrollToEnd} />
                        </div>
                    ))}
                    <div ref={endRef} className="conversation-end" />
                </section>
            )}

            <div className="ask-dock">
                <form
                    className="ask-composer"
                    onSubmit={(event) => {
                        event.preventDefault();
                        send(question);
                    }}
                >
                    <label htmlFor="ask-input" className="sr-only">
                        Ask a question about your money
                    </label>
                    <textarea
                        id="ask-input"
                        ref={inputRef}
                        rows={1}
                        maxLength={500}
                        placeholder={outOfRequests ? "No AI requests left today" : speaking ? "Listening…" : "Ask about your spending…"}
                        value={speaking ? [question.trim(), voice.text].filter(Boolean).join(" ") : question}
                        readOnly={speaking}
                        onChange={(event) => setQuestion(event.target.value)}
                        onKeyDown={onKeyDown}
                        disabled={outOfRequests}
                    />
                    {status.captions && canListen() && (
                        <button
                            type="button"
                            className={`mic-button ${speaking ? "on" : ""}`}
                            onClick={toggleVoice}
                            disabled={outOfRequests || busy || voice.status === "starting" || voice.status === "finishing"}
                            aria-label={speaking ? "Stop listening" : "Ask by voice"}
                            title={speaking ? "Stop listening" : "Ask by voice"}
                        >
                            {speaking ? <Square size={15} fill="currentColor" /> : <Mic size={19} />}
                        </button>
                    )}
                    <button
                        type="submit"
                        className="send-button"
                        aria-label="Send question"
                        disabled={!question.trim() || busy || outOfRequests || speaking}
                    >
                        <ArrowUp size={19} />
                    </button>
                </form>

                {voiceError && (
                    <p className="form-error ask-voice-error" role="alert">
                        {voiceError}
                    </p>
                )}

                <p className="ask-foot">
                    {outOfRequests
                        ? "You've used today's AI requests. Try again tomorrow."
                        : `Answers are written by AI from your own records, so double-check anything important. ${status.remaining} requests left today.`}
                </p>
            </div>
        </div>
    );
}
