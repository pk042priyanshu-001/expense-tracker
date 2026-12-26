import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, CornerDownLeft, Mic, Sparkles, Square, Trash2, X } from "lucide-react";
import { useAi, useToast, useTransactions } from "../context/hooks";
import { KINDS, currencySymbol } from "../lib/constants";
import { prepareBillPhoto } from "../lib/image";
import { MAX_RECORDING_SECONDS } from "../lib/audio";
import { canListen } from "../lib/liveVoice";
import { useVoice } from "../lib/useVoice";

const EXAMPLES = [
    "Dinner with Rahul 450 yesterday",
    "Uber 230 and coffee 180",
    "Got my salary of 85k today",
    "Electricity bill 1,240 on Monday",
];

function draftKey() {
    return Math.random().toString(36).slice(2);
}

// One editable draft. Mirrors the fields of TransactionFormModal.
function DraftCard({ draft, index, currency, onChange, onRemove }) {
    const config = KINDS[draft.kind];
    const set = (field) => (event) => onChange({ ...draft, [field]: event.target.value, error: null });

    const switchKind = (kind) => {
        // Keep the category only if it also exists for the other kind ("Other" does).
        const category = KINDS[kind].categories.includes(draft.category) ? draft.category : "";
        onChange({ ...draft, kind, category, error: null });
    };

    return (
        <li className={`draft-card ${draft.kind}`} style={{ "--i": index }}>
            <div className="draft-top">
                <div className="draft-kind" role="group" aria-label={`Draft ${index + 1} type`}>
                    {Object.entries(KINDS).map(([key, { label }]) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={draft.kind === key}
                            className={draft.kind === key ? `active ${key}` : ""}
                            onClick={() => switchKind(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className="icon-button"
                    onClick={onRemove}
                    aria-label={`Remove draft ${index + 1}`}
                    title="Remove"
                >
                    <Trash2 size={16} />
                </button>
            </div>

            <div className="draft-fields">
                <label>
                    Amount
                    <div className="input-prefix">
                        <span>{currencySymbol(currency)}</span>
                        <input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            step="0.01"
                            max="9999999999"
                            placeholder="0.00"
                            value={draft.amount}
                            onChange={set("amount")}
                            required
                        />
                    </div>
                </label>

                <label>
                    {config.categoryLabel}
                    <select value={draft.category} onChange={set("category")} required>
                        <option value="">Select</option>
                        {config.categories.map((category) => (
                            <option key={category} value={category}>
                                {category}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="draft-wide">
                    Description{config.descriptionRequired ? "" : " (optional)"}
                    <input
                        type="text"
                        maxLength={200}
                        value={draft.description}
                        onChange={set("description")}
                        required={config.descriptionRequired}
                    />
                </label>

                <label>
                    Date
                    <input type="date" value={draft.date} onChange={set("date")} required />
                </label>
            </div>

            {draft.error && <p className="form-error">{draft.error}</p>}
        </li>
    );
}

// The ⌘K "Quick add" dialog. Type a sentence, say it, or add a receipt photo, check the
// drafts the AI makes, then save them all at once.
export function MagicAdd({ currency, onClose }) {
    const { status, draftsFromText, draftsFromVoice, captionSession, draftsFromReceipt } = useAi();
    const { saveEntry } = useTransactions();
    const toast = useToast();

    const dialogRef = useRef(null);
    const fileRef = useRef(null);

    // "write" -> "reading" -> "review"
    const [step, setStep] = useState("write");
    const [text, setText] = useState("");
    const [photo, setPhoto] = useState(null);
    const [drafts, setDrafts] = useState([]);
    const [note, setNote] = useState(null);
    // What the drafts were made from: "note" | "photo" | "voice".
    const [source, setSource] = useState("note");
    const [heard, setHeard] = useState("");
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(null);
    const [dragging, setDragging] = useState(false);

    // A native <dialog> keeps keyboard focus inside, closes on Escape and
    // returns focus to the button that opened it.
    // No close() on cleanup: removing the element ends the modal, and closing it
    // would fire onClose (React's development mode runs effects twice).
    useEffect(() => {
        if (!dialogRef.current.open) {
            dialogRef.current.showModal();
        }
    }, []);

    const showResult = ({ drafts: found, note: message }) => {
        setNote(message);

        if (found.length === 0) {
            setStep("write");
            setError(message || "No transactions found there. Try adding an amount.");
            return;
        }

        setDrafts(found.map((draft) => ({ ...draft, key: draftKey(), error: null })));
        setStep("review");
    };

    const read = async (request) => {
        setError(null);
        setNote(null);
        setStep("reading");

        try {
            showResult(await request());
        } catch (err) {
            setError(err.message);
            setStep("write");
        }
    };

    // The captions are only a preview: the drafts come from the recording itself,
    // which is more accurate and works even if the captions don't.
    const voice = useVoice({
        getSession: status.captions ? captionSession : null,
        onError: setError,
        onStop: async (session) => {
            const recording = await session.stopForNote();
            setPhoto(null);
            setSource("voice");
            setHeard(voice.text);
            await read(async () => {
                const result = await draftsFromVoice(recording, text.trim());
                setHeard(result.transcript || "");
                return result;
            });
        },
    });

    const startSpeaking = () => {
        setError(null);
        voice.start();
    };

    const submitText = (event) => {
        event?.preventDefault();

        if (text.trim()) {
            setPhoto(null);
            setSource("note");
            read(() => draftsFromText(text.trim()));
        }
    };

    const readPhoto = async (file) => {
        if (!file) return;

        try {
            const prepared = await prepareBillPhoto(file);
            setPhoto({ ...prepared, previewUrl: `data:${prepared.mimeType};base64,${prepared.base64}` });
            setSource("photo");
            read(() => draftsFromReceipt(prepared));
        } catch (err) {
            setError(err.message);
        }
    };

    const onKeyDown = (event) => {
        // Enter sends; Shift+Enter adds a new line.
        if (event.key === "Enter" && !event.shiftKey) {
            submitText(event);
        }
    };

    const onPaste = (event) => {
        const file = [...event.clipboardData.files].find((f) => f.type.startsWith("image/"));

        if (file && step === "write" && !speaking) {
            event.preventDefault();
            readPhoto(file);
        }
    };

    const onDrop = (event) => {
        event.preventDefault();
        setDragging(false);

        if (step === "write" && !speaking) {
            readPhoto(event.dataTransfer.files[0]);
        }
    };

    const updateDraft = (key, next) => setDrafts((current) => current.map((d) => (d.key === key ? next : d)));
    const removeDraft = (key) => setDrafts((current) => current.filter((d) => d.key !== key));

    const saveAll = async (event) => {
        event.preventDefault();
        const failed = [];
        let saved = 0;

        for (const [index, draft] of drafts.entries()) {
            setSaving({ done: index, total: drafts.length });

            try {
                await saveEntry(draft.kind, { ...draft, description: draft.description.trim() });
                saved += 1;
            } catch (err) {
                failed.push({ ...draft, error: err.message });
            }
        }

        setSaving(null);

        if (saved > 0) {
            toast.success(saved === 1 ? "1 transaction added" : `${saved} transactions added`);
        }

        if (failed.length === 0) {
            onClose();
        } else {
            setDrafts(failed);
        }
    };

    const backToWrite = () => {
        // Put what was said in the box, so a misheard word can be fixed by typing.
        if (source === "voice") {
            setText((typed) => [typed.trim(), heard].filter(Boolean).join(", ").slice(0, 500));
        }

        setStep("write");
        setDrafts([]);
        setNote(null);
    };

    const outOfRequests = status.remaining === 0;
    const speaking = step === "write" && voice.status !== "idle";

    return (
        <dialog
            ref={dialogRef}
            className="magic-dialog"
            aria-labelledby="magic-title"
            onClose={onClose}
            onMouseDown={(event) => event.target === dialogRef.current && onClose()}
            onPaste={onPaste}
            onDragOver={(event) => {
                event.preventDefault();
                setDragging(step === "write" && !speaking);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
        >
            <div className={`magic-panel ${dragging ? "dragging" : ""}`}>
                <div className="modal-header">
                    <div>
                        <p className="eyebrow ai-eyebrow">
                            <Sparkles size={13} aria-hidden="true" /> AI QUICK ADD
                        </p>
                        <h2 id="magic-title">
                            {step === "review"
                                ? `Check ${drafts.length === 1 ? "this draft" : `these ${drafts.length} drafts`}`
                                : speaking
                                  ? "I'm listening"
                                  : "Just say it, or type it"}
                        </h2>
                    </div>

                    <button className="close-button" onClick={onClose} aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                {speaking && (
                    <div className="voice-panel">
                        <div className={`voice-orb ${voice.status}`} aria-hidden="true">
                            <Mic size={26} />
                        </div>

                        <p className={`voice-words ${voice.text ? "" : "waiting"}`} aria-live="polite">
                            {voice.text ||
                                (voice.status === "starting"
                                    ? "Starting the microphone…"
                                    : !voice.captions && voice.seconds > 1
                                      ? "Recording. Say everything, then tap Done."
                                      : "Try “dinner 450 kal, auto 80, mom ne 2,000 diye”")}
                        </p>

                        <p className="magic-foot">
                            {MAX_RECORDING_SECONDS - voice.seconds} seconds left
                        </p>

                        <div className="magic-actions">
                            <button type="button" className="btn btn-secondary" onClick={voice.cancel}>
                                Cancel
                            </button>
                            <button type="button" className="btn btn-primary" onClick={voice.stop} disabled={voice.status !== "listening"} autoFocus>
                                <Square size={14} fill="currentColor" aria-hidden="true" />
                                Done
                            </button>
                        </div>
                    </div>
                )}

                {step === "write" && !speaking && (
                    <form className="magic-write" onSubmit={submitText}>
                        <label htmlFor="magic-input" className="sr-only">
                            Describe what you spent or received
                        </label>
                        <textarea
                            id="magic-input"
                            className="magic-input"
                            rows={3}
                            maxLength={500}
                            placeholder="e.g. Spent 450 on dinner with Rahul yesterday and 120 on an auto"
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            onKeyDown={onKeyDown}
                            autoFocus
                        />

                        <div className="magic-examples" aria-label="Examples">
                            {EXAMPLES.map((example) => (
                                <button key={example} type="button" className="chip" onClick={() => setText(example)}>
                                    {example}
                                </button>
                            ))}
                        </div>

                        {error && (
                            <p className="form-error" role="alert">
                                {error}
                            </p>
                        )}

                        <div className="magic-actions">
                            <div className="magic-inputs">
                                {canListen() && (
                                    <button type="button" className="btn btn-secondary" onClick={startSpeaking} disabled={outOfRequests}>
                                        <Mic size={17} />
                                        Speak
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => fileRef.current.click()}
                                    disabled={outOfRequests}
                                >
                                    <Camera size={17} />
                                    Scan a receipt
                                </button>
                            </div>
                            <input
                                ref={fileRef}
                                type="file"
                                accept="image/*"
                                hidden
                                onChange={(event) => {
                                    readPhoto(event.target.files[0]);
                                    event.target.value = "";
                                }}
                            />

                            <button className="btn btn-primary" type="submit" disabled={!text.trim() || outOfRequests}>
                                Create drafts
                                <CornerDownLeft size={16} aria-hidden="true" />
                            </button>
                        </div>

                        <p className="magic-foot">
                            {outOfRequests
                                ? "You've used today's AI requests. Try again tomorrow."
                                : `You can also drop or paste a receipt photo here. ${status.remaining} AI requests left today.`}
                        </p>
                    </form>
                )}

                {step === "reading" && (
                    <div className="magic-reading" role="status">
                        {photo ? (
                            <div className="receipt-scan">
                                <img src={photo.previewUrl} alt="Your receipt" />
                                <span className="scan-line" aria-hidden="true" />
                            </div>
                        ) : (
                            <blockquote className="magic-quote">{source === "voice" ? heard || "Your voice note" : text}</blockquote>
                        )}

                        <p className="thinking">
                            <Sparkles size={16} aria-hidden="true" />
                            {photo ? "Reading your receipt…" : "Turning that into transactions…"}
                        </p>

                        {!photo && (
                            <div className="draft-skeleton-stack" aria-hidden="true">
                                <span className="draft-skeleton" />
                                <span className="draft-skeleton short" />
                            </div>
                        )}
                    </div>
                )}

                {step === "review" && (
                    <form onSubmit={saveAll}>
                        {note && <p className="notice">{note}</p>}
                        {source === "voice" && heard && <blockquote className="magic-quote heard">{heard}</blockquote>}

                        <ul className="draft-list">
                            {drafts.map((draft, index) => (
                                <DraftCard
                                    key={draft.key}
                                    draft={draft}
                                    index={index}
                                    currency={currency}
                                    onChange={(next) => updateDraft(draft.key, next)}
                                    onRemove={() => removeDraft(draft.key)}
                                />
                            ))}
                        </ul>

                        <p className="magic-foot">Made by AI from your {source === "voice" ? "voice note" : source}. Check before saving.</p>

                        <div className="magic-actions">
                            <button type="button" className="btn btn-secondary" onClick={backToWrite} disabled={Boolean(saving)}>
                                <ArrowLeft size={17} />
                                Start over
                            </button>

                            <button className="btn btn-primary" type="submit" disabled={drafts.length === 0 || Boolean(saving)}>
                                {saving
                                    ? `Saving ${saving.done + 1} of ${saving.total}…`
                                    : drafts.length === 1
                                      ? "Save transaction"
                                      : `Save ${drafts.length} transactions`}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </dialog>
    );
}
