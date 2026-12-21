import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { CATEGORIES, currencySymbol } from "../lib/constants";
import { todayISO } from "../lib/format";

function initialValues(expense, defaultDate) {
    if (!expense) {
        return { amount: "", category: "", description: "", expense_date: defaultDate || todayISO() };
    }

    return {
        amount: String(Number(expense.amount)),
        // Old records may use a category that no longer exists: make them pick again.
        category: CATEGORIES.includes(expense.category) ? expense.category : "",
        description: expense.description || "",
        expense_date: expense.expense_date.slice(0, 10),
    };
}

// One dialog for both adding and editing (pass `expense` to edit).
// `defaultDate` ("YYYY-MM-DD") pre-fills the date when adding, e.g. from the calendar.
export function ExpenseFormModal({ expense, defaultDate, currency, onSubmit, onClose }) {
    const isEdit = Boolean(expense);
    const [values, setValues] = useState(() => initialValues(expense, defaultDate));
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (event) => event.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const set = (field) => (event) => setValues({ ...values, [field]: event.target.value });

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError(null);

        try {
            await onSubmit({ ...values, description: values.description.trim() });
        } catch (err) {
            setError(err.message);
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title">
                <div className="modal-header">
                    <div>
                        <p className="eyebrow">{isEdit ? "EDIT TRANSACTION" : "NEW TRANSACTION"}</p>
                        <h2 id="expense-modal-title">{isEdit ? "Edit expense" : "Add expense"}</h2>
                    </div>

                    <button className="close-button" onClick={onClose} aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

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
                        Category
                        <select value={values.category} onChange={set("category")} required>
                            <option value="">Select category</option>
                            {CATEGORIES.map((category) => (
                                <option key={category} value={category}>
                                    {category}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Description
                        <input
                            type="text"
                            placeholder="What did you spend on?"
                            maxLength={200}
                            value={values.description}
                            onChange={set("description")}
                            required
                        />
                    </label>

                    <label>
                        Date
                        <input type="date" value={values.expense_date} onChange={set("expense_date")} required />
                    </label>

                    {error && <p className="form-error">{error}</p>}

                    <button className="btn btn-primary" type="submit" disabled={saving}>
                        {saving ? "Saving..." : isEdit ? "Save changes" : "Add expense"}
                    </button>
                </form>
            </div>
        </div>
    );
}
