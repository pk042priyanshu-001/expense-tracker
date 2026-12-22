import { useEffect, useState } from "react";
import { Camera, LoaderCircle, X } from "lucide-react";
import { api } from "../api";
import { KINDS, currencySymbol } from "../lib/constants";
import { todayISO } from "../lib/format";
import { prepareBillPhoto } from "../lib/image";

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
//   scanEnabled: show "Scan a bill" (only when the server has a Gemini key)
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
    // Bill scanning: idle | reading | done | error
    const [scan, setScan] = useState({ status: "idle" });
    const [preview, setPreview] = useState(null);

    const config = KINDS[kind];
    const reading = scan.status === "reading";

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

    const handlePhoto = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = ""; // allow choosing the same photo again
        if (!file) return;

        setError(null);
        setPreview(URL.createObjectURL(file));
        setScan({ status: "reading" });

        try {
            const photo = await prepareBillPhoto(file);
            const result = await api.post("/scan", {
                kind,
                image: photo.base64,
                mimeType: photo.mimeType,
                today: todayISO(),
            });

            // Fill in what was found; keep anything the AI couldn't read.
            setValues((current) => ({
                amount: result.amount ?? current.amount,
                category: result.category ?? current.category,
                description: result.description ?? current.description,
                date: result.date || current.date,
            }));
            setScan({ status: "done", dateFound: result.dateFound, categoryFound: Boolean(result.category) });
        } catch (err) {
            setScan({ status: "error", message: err.message });
        }
    };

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
                                disabled={reading}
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
                                <div className="scan-thumb placeholder" aria-hidden="true">
                                    <Camera size={20} />
                                </div>
                            )}

                            <div className="scan-text" aria-live="polite">
                                {scan.status === "idle" && (
                                    <>
                                        <strong>Scan a {kind === "income" ? "payslip or receipt" : "bill"}</strong>
                                        <span>Take or choose a photo and the form fills itself in.</span>
                                    </>
                                )}
                                {scan.status === "reading" && (
                                    <>
                                        <strong>
                                            <LoaderCircle size={14} className="spin" /> Reading your photo...
                                        </strong>
                                        <span>This usually takes a few seconds.</span>
                                    </>
                                )}
                                {scan.status === "done" && (
                                    <>
                                        <strong className="scan-ok">Filled in from your photo</strong>
                                        <span>
                                            Please check it before saving.
                                            {!scan.dateFound && " No date found, so today is used."}
                                            {!scan.categoryFound && ` Pick a ${config.categoryLabel.toLowerCase()}.`}
                                        </span>
                                    </>
                                )}
                                {scan.status === "error" && (
                                    <>
                                        <strong className="scan-bad">Couldn't scan that photo</strong>
                                        <span>{scan.message}</span>
                                    </>
                                )}
                            </div>

                            <label className={`btn btn-secondary btn-small scan-pick ${reading ? "disabled" : ""}`}>
                                <Camera size={15} />
                                {preview ? "Another" : "Photo"}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="visually-hidden"
                                    onChange={handlePhoto}
                                    disabled={reading}
                                    aria-label="Choose a photo of a bill to scan"
                                />
                            </label>
                        </div>

                        <p className="scan-note">Photos are read by Google Gemini and are not stored by Expensely.</p>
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

                    <button className={`btn btn-primary ${kind === "income" ? "btn-income" : ""}`} type="submit" disabled={saving || reading}>
                        {saving ? "Saving..." : isEdit ? "Save changes" : `Add ${noun}`}
                    </button>
                </form>
            </div>
        </div>
    );
}
