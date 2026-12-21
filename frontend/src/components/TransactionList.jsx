import { Pencil, Receipt, Trash2 } from "lucide-react";
import { useMoney } from "../context/hooks";
import { getCategoryIcon } from "../lib/constants";
import { formatDate } from "../lib/format";

// A list of expenses and/or incomes. Income amounts show in green with a "+".
export function TransactionList({ entries, onEdit, onDelete, emptyTitle, emptyText }) {
    const money = useMoney();

    if (entries.length === 0) {
        return (
            <div className="empty-state">
                <Receipt size={32} />
                <h3>{emptyTitle}</h3>
                <p>{emptyText}</p>
            </div>
        );
    }

    return (
        <ul className="transaction-list">
            {entries.map((entry) => {
                const Icon = getCategoryIcon(entry.category, entry.kind);
                const isIncome = entry.kind === "income";
                const noun = isIncome ? "income" : "expense";

                return (
                    // Expense 5 and income 5 are different rows, so the key includes the kind.
                    <li className={`transaction-row ${entry.kind}`} key={`${entry.kind}-${entry.id}`}>
                        <div className="transaction-left">
                            <div className="transaction-icon">
                                <Icon size={18} />
                            </div>

                            <div>
                                <strong>{entry.description || entry.category}</strong>
                                <span>
                                    {isIncome ? `Income · ${entry.category}` : entry.category} • {formatDate(entry.date)}
                                </span>
                            </div>
                        </div>

                        <div className="transaction-right">
                            <strong className="transaction-amount">
                                {isIncome ? "+" : ""}
                                {money(entry.amount)}
                            </strong>

                            <div className="transaction-actions">
                                <button onClick={() => onEdit(entry)} title="Edit" aria-label={`Edit ${noun}`}>
                                    <Pencil size={16} />
                                </button>
                                <button
                                    className="delete-action"
                                    onClick={() => onDelete(entry)}
                                    title="Delete"
                                    aria-label={`Delete ${noun}`}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
