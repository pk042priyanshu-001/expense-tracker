import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, Mic, Sparkles, Square, X } from "lucide-react";
import { api } from "../api";
import { KINDS, currencySymbol } from "../lib/constants";
import { todayISO } from "../lib/format";
import { prepareBillPhoto } from "../lib/image";
import { MAX_RECORDING_SECONDS, canRecordAudio, startRecording } from "../lib/audio";

const VOICE_EXAMPLES = {
    expense: "450 on dinner yesterday",
    income: "Got 50,000 salary today",
};

const formatSeconds = (seconds) => `0:${String(seconds).padStart(2, "0")}`;

function initialValues(entry, kind, defaultDate) {
    if (!entry) {
        return { amount: "", category: "", description: "", date: defaultDate || todayISO() };
    }

    return {
        amount: String(Number(entry.amount)),
        // Old records may use a category that no longer exists: make them pick again.
        category: KINDS[kind].categories.includes(entry.category) ? entry.category : "",
        description: entry.description || "",
        date: entry.date,
    };
}

// One dialog for adding or editing an expense or an income.
//   entry:       the entry to edit (has `kind`), or null to add a new one
//   defaultKind: "expense" | "income" when adding (can be switched in the dialog)
//   defaultDate: "YYYY-MM-DD" to pre-fill when adding, e.g. from the calendar
//   scanEnabled: show AI entry, by photo or voice (only when the server has a Gemini key)
export function TransactionFormModal({
    entry,
    defaultKind = "expense",
    defaultDate,
    currency,
    scanEnabled = false,
    onSubmit,
    onClose,
}) {
    const isEdit = Boolean(entry);
    const [kind, setKind] = useState(entry?.kind || defaultKind);
    const [values, setValues] = useState(() => initialValues(entry, entry?.kind || defaultKind, defaultDate));
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);
    // AI entry: status is idle | recording | reading | done | error,
    // source is "photo" | "voice".
    const [scan, setScan] = useState({ status: "idle" });
    const [preview, setPreview] = useState(null);
    const [elapsed, setElapsed] = useState(0);
    const recorderRef = useRef(null);
    const [voiceSupported] = useState(canRecordAudio);

    const config = KINDS[kind];
    const reading = scan.status === "reading";
    const recording = scan.status === "recording";
    const busy = reading || recording;

    // Free the photo preview's memory when it changes or the dialog closes.
    useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
    const noun = config.label.toLowerCase();

    useEffect(() => {
        const onKey = (event) => event.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const set = (field) => (event) => setValues({ ...values, [field]: event.target.value });

    const switchKind = (next) => {
        setKind(next);
        // Categories differ between expenses and income.
        setValues((current) => ({ ...current, category: "" }));
        setError(null);
    };

    // Fill in what the AI found; keep anything it couldn't work out.
    const applyResult = useCallback((result, source) => {
        setValues((current) => ({
            amount: result.amount ?? current.amount,
            category: result.category ?? current.category,
            description: result.description ?? current.description,
            date: result.date || current.date,
        }));
        setScan({
            status: "done",
            source,
            transcript: result.transcript,
            dateFound: result.dateFound,
            categoryFound: Boolean(result.category),
        });
    }, []);

    const handlePhoto = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = ""; // allow choosing the same photo again
        if (!file) return;

        setError(null);
        setPreview(URL.createObjectURL(file));
        setScan({ status: "reading", source: "photo" });

        try {
            const photo = await prepareBillPhoto(file);
            const result = await api.post("/scan", {
                kind,
                image: photo.base64,
                mimeType: photo.mimeType,
                today: todayISO(),
            });

            applyResult(result, "photo");
        } catch (err) {
            setScan({ status: "error", source: "photo", message: err.message });
        }
    };

    const startVoice = async () => {
        setError(null);

        try {
            recorderRef.current = await startRecording();
        } catch (err) {
            setScan({ status: "error", source: "voice", message: err.message });
            return;
        }

        setPreview(null);
        setElapsed(0);
        setScan({ status: "recording", source: "voice", startedAt: Date.now() });
    };

    const finishVoice = useCallback(async () => {
        const recorder = recorderRef.current;
        if (!recorder) return;
        recorderRef.current = null;

        setScan({ status: "reading", source: "voice" });

        try {
            const clip = await recorder.stop();
            const result = await api.post("/scan/voice", {
                kind,
                audio: clip.base64,
                mimeType: clip.mimeType,
                today: todayISO(),
            });
            applyResult(result, "voice");
        } catch (err) {
            setScan({ status: "error", source: "voice", message: err.message });
        }
    }, [kind, applyResult]);

    // Recording timer; stops by itself at the time limit.
    useEffect(() => {
        if (scan.status !== "recording") return;

        const timer = setInterval(() => {
            const seconds = (Date.now() - scan.startedAt) / 1000;
            setElapsed(Math.min(MAX_RECORDING_SECONDS, Math.floor(seconds)));
            if (seconds >= MAX_RECORDING_SECONDS) finishVoice();
        }, 250);

        return () => clearInterval(timer);
    }, [scan, finishVoice]);

    // Closing the dialog mid-recording turns the microphone off.
    useEffect(() => () => recorderRef.current?.cancel(), []);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError(null);

        try {
            await onSubmit(kind, { ...values, description: values.description.trim() });
        } catch (err) {
            setError(err.message);
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="entry-modal-title">
                <div className="modal-header">
                    <div>
                        <p className="eyebrow">{isEdit ? "EDIT TRANSACTION" : "NEW TRANSACTION"}</p>
                        <h2 id="entry-modal-title">
                            {isEdit ? `Edit ${noun}` : `Add ${noun}`}
                        </h2>
                    </div>

                    <button className="close-button" onClick={onClose} aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                {!isEdit && (
                    <div className="segmented" role="tablist" aria-label="Transaction type">
                        {Object.entries(KINDS).map(([key, { label }]) => (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={kind === key}
                                className={`${kind === key ? "active" : ""} ${key}`}
                                onClick={() => switchKind(key)}
                                disabled={busy}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                )}

                {!isEdit && scanEnabled && (
                    <div className={`scan-area ${scan.status}`}>
                        <div className="scan-row">
                            {preview ? (
                                <img src={preview} alt="Your photo" className="scan-thumb" />
                            ) : (
                                <div className={`scan-thumb placeholder ${recording ? "listening" : ""}`} aria-hidden="true">
                                    {scan.source === "voice" ? <Mic size={20} /> : scan.source === "photo" ? <Camera size={20} /> : <Sparkles size={20} />}
                                </div>
                            )}

                            <div className="scan-text" aria-live="polite">
                                {scan.status === "idle" && (
                                    <>
                                        <strong>Fill in with AI</strong>
                                        <span>
                                            Snap a {kind === "income" ? "payslip or receipt" : "bill"}
                                            {voiceSupported && <>, or just say it: &ldquo;{VOICE_EXAMPLES[kind]}&rdquo;</>}.
                                        </span>
                                    </>
                                )}
                                {recording && (
                                    <>
                                        <strong className="scan-live">
                                            <span className="rec-dot" /> Listening... {formatSeconds(elapsed)}
                                        </strong>
                                        <span>Say the amount, what it was for and when. Tap Stop when you're done.</span>
                                    </>
                                )}
                                {reading && (
                                    <>
                                        <strong>
                                            <LoaderCircle size={14} className="spin" />
                                            {scan.source === "voice" ? " Working out what you said..." : " Reading your photo..."}
                                        </strong>
                                        <span>This usually takes a few seconds.</span>
                                    </>
                                )}
                                {scan.status === "done" && (
                                    <>
                                        <strong className="scan-ok">
                                            Filled in from {scan.source === "voice" ? "what you said" : "your photo"}
                                        </strong>
                                        {scan.transcript && <span className="scan-heard">Heard: &ldquo;{scan.transcript}&rdquo;</span>}
                                        <span>
                                            Please check it before saving.
                                            {!scan.dateFound && (scan.source === "voice" ? " No day mentioned, so today is used." : " No date found, so today is used.")}
                                            {!scan.categoryFound && ` Pick a ${config.categoryLabel.toLowerCase()}.`}
                                        </span>
                                    </>
                                )}
                                {scan.status === "error" && (
                                    <>
                                        <strong className="scan-bad">
                                            {scan.source === "voice" ? "Couldn't use that recording" : "Couldn't scan that photo"}
                                        </strong>
                                        <span>{scan.message}</span>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="scan-actions">
                            <label className={`btn btn-secondary btn-small scan-pick ${busy ? "disabled" : ""}`}>
                                <Camera size={15} />
                                Photo
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="visually-hidden"
                                    onChange={handlePhoto}
                                    disabled={busy}
                                    aria-label="Choose a photo of a bill to scan"
                                />
                            </label>

                            {voiceSupported &&
                                (recording ? (
                                    <button type="button" className="btn btn-danger btn-small" onClick={finishVoice}>
                                        <Square size={13} fill="currentColor" />
                                        Stop
                                    </button>
                                ) : (
                                    <button type="button" className="btn btn-secondary btn-small" onClick={startVoice} disabled={reading}>
                                        <Mic size={15} />
                                        Speak
                                    </button>
                                ))}
                        </div>

                        <p className="scan-note">
                            {voiceSupported ? "Photos and voice notes are" : "Photos are"} read by Google Gemini and are not stored by Expensely.
                        </p>
                    </div>
                )}

                <form className="form" onSubmit={handleSubmit}>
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
                                value={values.amount}
                                onChange={set("amount")}
                                autoFocus
                                required
                            />
                        </div>
                    </label>

                    <label>
                        {config.categoryLabel}
                        <select value={values.category} onChange={set("category")} required>
                            <option value="">Select {config.categoryLabel.toLowerCase()}</option>
                            {config.categories.map((category) => (
                                <option key={category} value={category}>
                                    {category}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Description{config.descriptionRequired ? "" : " (optional)"}
                        <input
                            type="text"
                            placeholder={kind === "income" ? "e.g. December salary" : "What did you spend on?"}
                            maxLength={200}
                            value={values.description}
                            onChange={set("description")}
                            required={config.descriptionRequired}
                        />
                    </label>

                    <label>
                        Date
                        <input type="date" value={values.date} onChange={set("date")} required />
                    </label>

                    {error && <p className="form-error">{error}</p>}

                    <button className={`btn btn-primary ${kind === "income" ? "btn-income" : ""}`} type="submit" disabled={saving || busy}>
                        {saving ? "Saving..." : isEdit ? "Save changes" : `Add ${noun}`}
                    </button>
                </form>
            </div>
        </div>
    );
}
