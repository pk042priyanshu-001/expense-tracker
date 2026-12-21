import { Pencil, Receipt, Trash2 } from "lucide-react";
import { useMoney } from "../context/hooks";
import { getCategoryIcon } from "../lib/constants";
import { formatDate } from "../lib/format";

export function ExpenseList({ expenses, onEdit, onDelete, emptyTitle, emptyText }) {
    const money = useMoney();

    if (expenses.length === 0) {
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
            {expenses.map((expense) => {
                const Icon = getCategoryIcon(expense.category);

                return (
                    <li className="transaction-row" key={expense.id}>
                        <div className="transaction-left">
                            <div className="transaction-icon">
                                <Icon size={18} />
                            </div>

                            <div>
                                <strong>{expense.description || "Untitled"}</strong>
                                <span>
                                    {expense.category} • {formatDate(expense.expense_date)}
                                </span>
                            </div>
                        </div>

                        <div className="transaction-right">
                            <strong>{money(expense.amount)}</strong>

                            <div className="transaction-actions">
                                <button onClick={() => onEdit(expense)} title="Edit" aria-label="Edit expense">
                                    <Pencil size={16} />
                                </button>
                                <button
                                    className="delete-action"
                                    onClick={() => onDelete(expense)}
                                    title="Delete"
                                    aria-label="Delete expense"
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
