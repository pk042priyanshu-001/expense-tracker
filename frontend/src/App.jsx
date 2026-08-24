import { useEffect, useMemo, useState } from "react";
import {
    LayoutDashboard,
    Receipt,
    BarChart3,
    Settings,
    Plus,
    Search,
    Pencil,
    Trash2,
    X,
    Utensils,
    Car,
    ShoppingBag,
    Film,
    MoreHorizontal,
    Wallet,
    TrendingDown,
    CalendarDays,
} from "lucide-react";

import "./App.css";

const API_URL = "https://expense-tracker-api-0myg.onrender.com/api/expenses";

function getCategoryIcon(category) {
    const icons = {
        Food: Utensils,
        Travel: Car,
        Shopping: ShoppingBag,
        Entertainment: Film,
    };

    return icons[category] || MoreHorizontal;
}

function App() {
    const [expenses, setExpenses] = useState([]);

    const [form, setForm] = useState({
        amount: "",
        category: "",
        description: "",
        expense_date: "",
    });

    const [selectedExpense, setSelectedExpense] = useState(null);
    const [editingExpense, setEditingExpense] = useState(null);
    const [showAddForm, setShowAddForm] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [activePage, setActivePage] = useState("dashboard");
    const [currency, setCurrency] = useState({
        code: "INR",
        symbol: "₹",
    });
    const [showCurrencySelector, setShowCurrencySelector] = useState(false);

    // GET expenses
    useEffect(() => {
        fetch(API_URL)
            .then((response) => response.json())
            .then((data) => setExpenses(data))
            .catch((error) => console.error(error));
    }, []);

    // Statistics
    const totalSpent = useMemo(() => {
        return expenses.reduce(
            (total, expense) => total + Number(expense.amount),
            0
        );
    }, [expenses]);

    const todaySpent = useMemo(() => {
        const today = new Date().toISOString().slice(0, 10);

        return expenses
            .filter((expense) => expense.expense_date.slice(0, 10) === today)
            .reduce(
                (total, expense) => total + Number(expense.amount),
                0
            );
    }, [expenses]);

    // Category totals
    const categoryTotals = useMemo(() => {
        const totals = {};

        expenses.forEach((expense) => {
            const category = expense.category || "Other";

            totals[category] =
                (totals[category] || 0) + Number(expense.amount);
        });

        return Object.entries(totals).sort((a, b) => b[1] - a[1]);
    }, [expenses]);

    // Filter transactions
    const filteredExpenses = useMemo(() => {
        const search = searchTerm.trim().toLowerCase();

        if (!search) {
            return expenses;
        }

        return expenses.filter((expense) => {
            const description = (
                expense.description || ""
            ).toLowerCase();
            const category = (expense.category || "").toLowerCase();
            const amount = String(expense.amount || "").toLowerCase();

            return (
                description.includes(search) ||
                category.includes(search) ||
                amount.includes(search)
            );
        });
    }, [expenses, searchTerm]);

    const analyticsData = useMemo(() => {
        const source = filteredExpenses.length > 0 ? filteredExpenses : expenses;

        if (source.length === 0) {
            return {
                total: 0,
                count: 0,
                highest: 0,
                average: 0,
                topCategory: "N/A",
            };
        }

        const totals = source.reduce((acc, expense) => {
            const category = expense.category || "Other";
            acc[category] = (acc[category] || 0) + Number(expense.amount || 0);
            return acc;
        }, {});

        const total = source.reduce(
            (sum, expense) => sum + Number(expense.amount || 0),
            0
        );
        const highest = source.reduce(
            (max, expense) =>
                Math.max(max, Number(expense.amount || 0)),
            0
        );
        const average = total / source.length;
        const topCategory = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];

        return {
            total,
            count: source.length,
            highest,
            average,
            topCategory: topCategory ? topCategory[0] : "N/A",
        };
    }, [expenses, filteredExpenses]);

    // Add expense
    const handleSubmit = async (event) => {
        event.preventDefault();

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(form),
            });

            if (!response.ok) {
                throw new Error("Failed to create expense");
            }

            const newExpense = await response.json();

            setExpenses([newExpense, ...expenses]);

            setForm({
                amount: "",
                category: "",
                description: "",
                expense_date: "",
            });

            setShowAddForm(false);
        } catch (error) {
            console.error(error);
        }
    };

    // Delete expense
    const handleDelete = async (id) => {
        const confirmed = window.confirm(
            "Are you sure you want to delete this expense?"
        );

        if (!confirmed) {
            return;
        }

        try {
            const response = await fetch(`${API_URL}/${id}`, {
                method: "DELETE",
            });

            if (!response.ok) {
                throw new Error("Failed to delete expense");
            }

            setExpenses(
                expenses.filter((expense) => expense.id !== id)
            );
        } catch (error) {
            console.error(error);
        }
    };

    // Start editing
    const handleEdit = (expense) => {
        setEditingExpense({
            id: expense.id,
            amount: expense.amount,
            category: expense.category,
            description: expense.description,
            expense_date: expense.expense_date.slice(0, 10),
        });
    };

    // Update expense
    const handleUpdate = async (event) => {
        event.preventDefault();

        try {
            const response = await fetch(
                `${API_URL}/${editingExpense.id}`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        amount: editingExpense.amount,
                        category: editingExpense.category,
                        description: editingExpense.description,
                        expense_date: editingExpense.expense_date,
                    }),
                }
            );

            if (!response.ok) {
                throw new Error("Failed to update expense");
            }

            const updatedExpense = await response.json();

            setExpenses(
                expenses.map((expense) =>
                    expense.id === updatedExpense.id
                        ? updatedExpense
                        : expense
                )
            );

            setEditingExpense(null);
        } catch (error) {
            console.error(error);
        }
    };

    const formatDate = (date) => {
        return new Date(date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    };

    const formatCurrency = (amount) => {
        const numericAmount = Number(amount || 0);

        return `${currency.symbol}${numericAmount.toLocaleString("en-IN")}`;
    };

    const currencyOptions = [
        { code: "INR", symbol: "₹" },
        { code: "USD", symbol: "$" },
        { code: "EUR", symbol: "€" },
    ];

    const handleCurrencyChange = (event) => {
        const selectedCurrency = currencyOptions.find(
            (option) => option.code === event.target.value
        );

        if (selectedCurrency) {
            setCurrency(selectedCurrency);
        }
    };

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <div
                    className="brand"
                    onClick={() => setActivePage("dashboard")}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setActivePage("dashboard");
                        }
                    }}
                    role="button"
                    tabIndex={0}
                >
                    <div className="brand-mark">₹</div>
                    <span>Expensely</span>
                </div>

                <nav className="navigation">
                    {[
                        {
                            id: "dashboard",
                            label: "Dashboard",
                            icon: <LayoutDashboard size={19} />,
                        },
                        {
                            id: "expenses",
                            label: "Expenses",
                            icon: <Receipt size={19} />,
                        },
                        {
                            id: "analytics",
                            label: "Analytics",
                            icon: <BarChart3 size={19} />,
                        },
                        {
                            id: "settings",
                            label: "Settings",
                            icon: <Settings size={19} />,
                        },
                    ].map((item) => (
                        <button
                            key={item.id}
                            className={`nav-item ${
                                activePage === item.id ? "active" : ""
                            }`}
                            onClick={() => setActivePage(item.id)}
                        >
                            {item.icon}
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="sidebar-bottom">
                    <div className="sidebar-tip">
                        <Wallet size={20} />
                        <div>
                            <strong>Stay on track</strong>
                            <p>Every expense tells a story.</p>
                        </div>
                    </div>
                </div>
            </aside>

            <main className="main-content">
                <header className="topbar">
                    <div className="search-box">
                        <Search size={18} />
                        <input
                            type="text"
                            placeholder="Search expenses..."
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                        />
                    </div>

                    <button
                        className="add-button"
                        onClick={() => setShowAddForm(true)}
                    >
                        <Plus size={18} />
                        Add Expense
                    </button>
                </header>

                {activePage === "dashboard" && (
                    <>
                        <section className="welcome">
                            <div>
                                <p className="eyebrow">FINANCIAL OVERVIEW</p>
                                <h1>Good afternoon.</h1>
                                <p>Here's where your money is going.</p>
                            </div>
                        </section>

                        <section className="stats-grid">
                            <div className="stat-card primary">
                                <div className="stat-icon">
                                    <Wallet size={20} />
                                </div>

                                <div>
                                    <p>Total spending</p>
                                    <h2>{formatCurrency(totalSpent)}</h2>
                                </div>

                                <span className="stat-label">All time</span>
                            </div>

                            <div className="stat-card">
                                <div className="stat-icon green">
                                    <TrendingDown size={20} />
                                </div>

                                <div>
                                    <p>Spent today</p>
                                    <h2>{formatCurrency(todaySpent)}</h2>
                                </div>

                                <span className="stat-label">Today</span>
                            </div>

                            <div className="stat-card">
                                <div className="stat-icon purple">
                                    <Receipt size={20} />
                                </div>

                                <div>
                                    <p>Transactions</p>
                                    <h2>{expenses.length}</h2>
                                </div>

                                <span className="stat-label">Records</span>
                            </div>
                        </section>

                        <section className="analytics-grid">
                            <div className="panel">
                                <div className="panel-header">
                                    <div>
                                        <h3>Spending by category</h3>
                                        <p>Where your money is going</p>
                                    </div>
                                </div>

                                <div className="category-list">
                                    {categoryTotals.length === 0 ? (
                                        <p className="empty-text">
                                            No expenses yet.
                                        </p>
                                    ) : (
                                        categoryTotals.map(
                                            ([category, amount]) => {
                                                const percentage =
                                                    totalSpent > 0
                                                        ? (amount / totalSpent) * 100
                                                        : 0;

                                                const Icon =
                                                    getCategoryIcon(category);

                                                return (
                                                    <div
                                                        className="category-row"
                                                        key={category}
                                                    >
                                                        <div className="category-name">
                                                            <div className="category-icon">
                                                                <Icon size={17} />
                                                            </div>

                                                            <span>{category}</span>
                                                        </div>

                                                        <div className="category-progress">
                                                            <div className="progress-track">
                                                                <div
                                                                    className="progress-fill"
                                                                    style={{
                                                                        width: `${percentage}%`,
                                                                    }}
                                                                />
                                                            </div>

                                                            <span>
                                                                {formatCurrency(amount)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                        )
                                    )}
                                </div>
                            </div>

                            <div className="panel spending-panel">
                                <div className="panel-header">
                                    <div>
                                        <h3>Spending overview</h3>
                                        <p>Your expense activity</p>
                                    </div>

                                    <span className="period-pill">All time</span>
                                </div>

                                <div className="overview-number">
                                    {formatCurrency(totalSpent)}
                                </div>

                                <div className="mini-chart">
                                    {expenses.slice(0, 7).reverse().map((expense) => (
                                        <div
                                            className="chart-column"
                                            key={expense.id}
                                        >
                                            <div
                                                className="chart-bar"
                                                style={{
                                                    height: `${Math.max(
                                                        20,
                                                        Math.min(
                                                            100,
                                                            (Number(expense.amount) /
                                                                Math.max(
                                                                    ...expenses.map(
                                                                        (e) =>
                                                                            Number(
                                                                                e.amount
                                                                            )
                                                                    )
                                                                )) *
                                                                100
                                                        )
                                                    )}%`,
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="chart-footer">
                                    <span>
                                        <CalendarDays size={14} />
                                        Expense activity
                                    </span>

                                    <span>{expenses.length} transactions</span>
                                </div>
                            </div>
                        </section>

                        <section className="transactions-panel">
                            <div className="panel-header">
                                <div>
                                    <h3>Recent transactions</h3>
                                    <p>Your latest recorded expenses</p>
                                </div>

                                <span className="transaction-count">
                                    {filteredExpenses.length} records
                                </span>
                            </div>

                            <div className="transaction-list">
                                {filteredExpenses.length === 0 ? (
                                    <div className="empty-state">
                                        <Receipt size={32} />
                                        <h3>No expenses found</h3>
                                        <p>Add your first expense to get started.</p>
                                    </div>
                                ) : (
                                    filteredExpenses.map((expense) => {
                                        const Icon = getCategoryIcon(expense.category);

                                        return (
                                            <div
                                                className="transaction-row"
                                                key={expense.id}
                                            >
                                                <div className="transaction-left">
                                                    <div className="transaction-icon">
                                                        <Icon size={18} />
                                                    </div>

                                                    <div>
                                                        <strong>
                                                            {expense.description}
                                                        </strong>

                                                        <span>
                                                            {expense.category}
                                                            {" • "}
                                                            {formatDate(
                                                                expense.expense_date
                                                            )}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="transaction-right">
                                                    <strong>
                                                        {formatCurrency(
                                                            expense.amount
                                                        )}
                                                    </strong>

                                                    <div className="transaction-actions">
                                                        <button
                                                            onClick={() =>
                                                                handleEdit(expense)
                                                            }
                                                            title="Edit"
                                                        >
                                                            <Pencil size={16} />
                                                        </button>

                                                        <button
                                                            className="delete-action"
                                                            onClick={() =>
                                                                handleDelete(
                                                                    expense.id
                                                                )
                                                            }
                                                            title="Delete"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </section>
                    </>
                )}

                {activePage === "expenses" && (
                    <section className="transactions-panel">
                        <div className="panel-header">
                            <div>
                                <h3>All expenses</h3>
                                <p>Manage your transactions</p>
                            </div>
                            <span className="transaction-count">
                                {filteredExpenses.length} records
                            </span>
                        </div>

                        <div className="transaction-list">
                            {filteredExpenses.length === 0 ? (
                                <div className="empty-state">
                                    <Receipt size={32} />
                                    <h3>No expenses found</h3>
                                    <p>Try another search or add a new expense.</p>
                                </div>
                            ) : (
                                filteredExpenses.map((expense) => {
                                    const Icon = getCategoryIcon(expense.category);

                                    return (
                                        <div
                                            className="transaction-row"
                                            key={expense.id}
                                        >
                                            <div className="transaction-left">
                                                <div className="transaction-icon">
                                                    <Icon size={18} />
                                                </div>

                                                <div>
                                                    <strong>
                                                        {expense.description}
                                                    </strong>
                                                    <span>
                                                        {expense.category} • {formatDate(expense.expense_date)}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="transaction-right">
                                                <strong>
                                                    {formatCurrency(expense.amount)}
                                                </strong>

                                                <div className="transaction-actions">
                                                    <button
                                                        onClick={() =>
                                                            handleEdit(expense)
                                                        }
                                                        title="Edit"
                                                    >
                                                        <Pencil size={16} />
                                                    </button>

                                                    <button
                                                        className="delete-action"
                                                        onClick={() =>
                                                            handleDelete(expense.id)
                                                        }
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </section>
                )}

                {activePage === "analytics" && (
                    <section className="panel">
                        <div className="panel-header">
                            <div>
                                <h3>Analytics</h3>
                                <p>Expense insights</p>
                            </div>
                        </div>

                        <div className="stats-grid">
                            <div className="stat-card primary">
                                <div className="stat-icon">
                                    <Wallet size={20} />
                                </div>
                                <div>
                                    <p>Total spending</p>
                                    <h2>{formatCurrency(analyticsData.total)}</h2>
                                </div>
                                <span className="stat-label">All time</span>
                            </div>

                            <div className="stat-card">
                                <div className="stat-icon purple">
                                    <Receipt size={20} />
                                </div>
                                <div>
                                    <p>Transactions</p>
                                    <h2>{analyticsData.count}</h2>
                                </div>
                                <span className="stat-label">Records</span>
                            </div>

                            <div className="stat-card">
                                <div className="stat-icon green">
                                    <TrendingDown size={20} />
                                </div>
                                <div>
                                    <p>Highest expense</p>
                                    <h2>{formatCurrency(analyticsData.highest)}</h2>
                                </div>
                                <span className="stat-label">Peak</span>
                            </div>

                            <div className="stat-card">
                                <div className="stat-icon">
                                    <BarChart3 size={20} />
                                </div>
                                <div>
                                    <p>Average expense</p>
                                    <h2>
                                        {formatCurrency(
                                            analyticsData.average
                                        )}
                                    </h2>
                                </div>
                                <span className="stat-label">Mean</span>
                            </div>
                        </div>

                        <div className="panel" style={{ marginTop: "24px" }}>
                            <div className="panel-header">
                                <div>
                                    <h3>Top spending category</h3>
                                    <p>Your biggest expense bucket</p>
                                </div>
                            </div>
                            <div className="overview-number">
                                {analyticsData.topCategory}
                            </div>
                        </div>
                    </section>
                )}

                {activePage === "settings" && (
                    <section className="panel">
                        <div className="panel-header">
                            <div>
                                <h3>Settings</h3>
                                <p>Personalize your experience</p>
                            </div>
                        </div>

                        <div className="transaction-list">
                            <div className="transaction-row">
                                <div className="transaction-left">
                                    <div className="transaction-icon">
                                        <Settings size={18} />
                                    </div>
                                    <div>
                                        <strong>Application name</strong>
                                        <span>Expensely</span>
                                    </div>
                                </div>
                            </div>

                            <div
                                className="transaction-row"
                                onClick={() =>
                                    setShowCurrencySelector(
                                        (current) => !current
                                    )
                                }
                                style={{ cursor: "pointer" }}
                            >
                                <div className="transaction-left">
                                    <div className="transaction-icon">
                                        <Wallet size={18} />
                                    </div>
                                    <div>
                                        <strong>Currency</strong>
                                        <span>
                                            {currency.code} ({currency.symbol})
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {showCurrencySelector && (
                                <div
                                    style={{
                                        marginTop: "12px",
                                        padding: "0 12px 12px",
                                    }}
                                >
                                    <label>
                                        <span style={{ display: "block", marginBottom: "8px" }}>
                                            Select currency
                                        </span>
                                        <select
                                            value={currency.code}
                                            onChange={handleCurrencyChange}
                                            style={{
                                                width: "100%",
                                                padding: "10px 12px",
                                                borderRadius: "10px",
                                                border: "1px solid #dfe4ea",
                                            }}
                                        >
                                            {currencyOptions.map((option) => (
                                                <option
                                                    key={option.code}
                                                    value={option.code}
                                                >
                                                    {option.code} ({option.symbol})
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                </div>
                            )}
                        </div>

                        <div className="empty-state" style={{ marginTop: "20px" }}>
                            <Settings size={32} />
                            <h3>Settings coming soon</h3>
                            <p>More customization options will appear here.</p>
                        </div>
                    </section>
                )}
            </main>

            {showAddForm && (
                <div className="modal-overlay">
                    <div className="modal">
                        <div className="modal-header">
                            <div>
                                <p className="eyebrow">NEW TRANSACTION</p>
                                <h2>Add expense</h2>
                            </div>

                            <button
                                className="close-button"
                                onClick={() => setShowAddForm(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <label>
                                Amount
                                <div className="input-prefix">
                                    <span>{currency.symbol}</span>
                                    <input
                                        type="number"
                                        name="amount"
                                        placeholder="0.00"
                                        value={form.amount}
                                        onChange={(event) =>
                                            setForm({
                                                ...form,
                                                amount: event.target.value,
                                            })
                                        }
                                        required
                                    />
                                </div>
                            </label>

                            <label>
                                Category
                                <select
                                    name="category"
                                    value={form.category}
                                    onChange={(event) =>
                                        setForm({
                                            ...form,
                                            category: event.target.value,
                                        })
                                    }
                                    required
                                >
                                    <option value="">Select category</option>
                                    <option value="Food">Food</option>
                                    <option value="Travel">Travel</option>
                                    <option value="Shopping">Shopping</option>
                                    <option value="Entertainment">Entertainment</option>
                                    <option value="Bills">Bills</option>
                                    <option value="Other">Other</option>
                                </select>
                            </label>

                            <label>
                                Description
                                <input
                                    type="text"
                                    placeholder="What did you spend on?"
                                    value={form.description}
                                    onChange={(event) =>
                                        setForm({
                                            ...form,
                                            description: event.target.value,
                                        })
                                    }
                                    required
                                />
                            </label>

                            <label>
                                Date
                                <input
                                    type="date"
                                    value={form.expense_date}
                                    onChange={(event) =>
                                        setForm({
                                            ...form,
                                            expense_date: event.target.value,
                                        })
                                    }
                                    required
                                />
                            </label>

                            <button className="modal-submit" type="submit">
                                Add expense
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {editingExpense && (
                <div className="modal-overlay">
                    <div className="modal">
                        <div className="modal-header">
                            <div>
                                <p className="eyebrow">EDIT TRANSACTION</p>
                                <h2>Edit expense</h2>
                            </div>

                            <button
                                className="close-button"
                                onClick={() => setEditingExpense(null)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleUpdate}>
                            <label>
                                Amount
                                <div className="input-prefix">
                                    <span>{currency.symbol}</span>
                                    <input
                                        type="number"
                                        value={editingExpense.amount}
                                        onChange={(event) =>
                                            setEditingExpense({
                                                ...editingExpense,
                                                amount: event.target.value,
                                            })
                                        }
                                        required
                                    />
                                </div>
                            </label>

                            <label>
                                Category
                                <select
                                    value={editingExpense.category}
                                    onChange={(event) =>
                                        setEditingExpense({
                                            ...editingExpense,
                                            category: event.target.value,
                                        })
                                    }
                                    required
                                >
                                    <option value="Food">Food</option>
                                    <option value="Travel">Travel</option>
                                    <option value="Shopping">Shopping</option>
                                    <option value="Entertainment">Entertainment</option>
                                    <option value="Bills">Bills</option>
                                    <option value="Other">Other</option>
                                </select>
                            </label>

                            <label>
                                Description
                                <input
                                    type="text"
                                    value={editingExpense.description}
                                    onChange={(event) =>
                                        setEditingExpense({
                                            ...editingExpense,
                                            description: event.target.value,
                                        })
                                    }
                                    required
                                />
                            </label>

                            <label>
                                Date
                                <input
                                    type="date"
                                    value={editingExpense.expense_date}
                                    onChange={(event) =>
                                        setEditingExpense({
                                            ...editingExpense,
                                            expense_date: event.target.value,
                                        })
                                    }
                                    required
                                />
                            </label>

                            <button className="modal-submit" type="submit">
                                Save changes
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;