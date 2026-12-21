import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { KINDS, currencySymbol } from "../lib/constants";
import { todayISO } from "../lib/format";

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
export function TransactionFormModal({ entry, defaultKind = "expense", defaultDate, currency, onSubmit, onClose }) {
    const isEdit = Boolean(entry);
    const [kind, setKind] = useState(entry?.kind || defaultKind);
    const [values, setValues] = useState(() => initialValues(entry, entry?.kind || defaultKind, defaultDate));
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    const config = KINDS[kind];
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
                            >
                                {label}
                            </button>
                        ))}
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

                    <button className={`btn btn-primary ${kind === "income" ? "btn-income" : ""}`} type="submit" disabled={saving}>
                        {saving ? "Saving..." : isEdit ? "Save changes" : `Add ${noun}`}
                    </button>
                </form>
            </div>
        </div>
    );
}
