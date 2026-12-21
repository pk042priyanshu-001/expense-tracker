import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { BarChart3, CalendarDays, LayoutDashboard, LogOut, Plus, Receipt, Search, Settings } from "lucide-react";
import { useAuth, useExpenses, useToast } from "../context/hooks";
import { ExpenseFormModal } from "./ExpenseFormModal";

const NAV_ITEMS = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/expenses", label: "Expenses", icon: Receipt },
    { to: "/calendar", label: "Calendar", icon: CalendarDays },
    { to: "/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/settings", label: "Settings", icon: Settings },
];

function navClass({ isActive }) {
    return `nav-item ${isActive ? "active" : ""}`;
}

// The frame around every signed-in page: sidebar, top bar, phone tab bar and
// the add/edit expense dialog. Pages receive shared actions via <Outlet context>.
export function AppLayout() {
    const { user, logout } = useAuth();
    const { addExpense, updateExpense, deleteExpense } = useExpenses();
    const toast = useToast();
    const location = useLocation();

    const [searchTerm, setSearchTerm] = useState("");
    // null = closed, { expense: null, date? } = adding, { expense } = editing.
    const [editor, setEditor] = useState(null);

    const showSearch = location.pathname === "/" || location.pathname === "/expenses";

    // `date` ("YYYY-MM-DD") is optional: the calendar passes the selected day.
    const openAdd = (date) => setEditor({ expense: null, date });
    const openEdit = (expense) => setEditor({ expense });

    const saveExpense = async (values) => {
        if (editor.expense) {
            await updateExpense(editor.expense.id, values);
            toast.success("Expense updated");
        } else {
            await addExpense(values);
            toast.success("Expense added");
        }

        setEditor(null);
    };

    const removeExpense = async (expense) => {
        if (!window.confirm(`Delete "${expense.description}"? This can't be undone.`)) {
            return;
        }

        try {
            await deleteExpense(expense.id);
            toast.success("Expense deleted");
        } catch (error) {
            toast.error(error.message);
        }
    };

    const firstLetter = (user.name || user.email).trim().charAt(0).toUpperCase();

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <NavLink to="/" className="brand">
                    <div className="brand-mark">₹</div>
                    <span>Expensely</span>
                </NavLink>

                <nav className="navigation" aria-label="Main">
                    {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                        <NavLink key={to} to={to} end={end} className={navClass}>
                            <Icon size={19} />
                            {label}
                        </NavLink>
                    ))}
                </nav>

                <div className="sidebar-bottom">
                    <div className="user-card">
                        <div className="avatar" aria-hidden="true">
                            {firstLetter}
                        </div>
                        <div className="user-card-text">
                            <strong>{user.name}</strong>
                            <span>{user.email}</span>
                        </div>
                        <button className="icon-button" onClick={logout} title="Sign out" aria-label="Sign out">
                            <LogOut size={17} />
                        </button>
                    </div>
                </div>
            </aside>

            <main className="main-content">
                <header className="topbar">
                    <NavLink to="/" className="mobile-brand" aria-label="Expensely home">
                        <div className="brand-mark">₹</div>
                    </NavLink>

                    {showSearch ? (
                        <label className="search-box">
                            <Search size={18} />
                            <input
                                type="search"
                                placeholder="Search expenses..."
                                aria-label="Search expenses"
                                value={searchTerm}
                                onChange={(event) => setSearchTerm(event.target.value)}
                            />
                        </label>
                    ) : (
                        <div />
                    )}

                    <button className="add-button" onClick={() => openAdd()}>
                        <Plus size={18} />
                        <span>Add Expense</span>
                    </button>
                </header>

                <Outlet context={{ searchTerm, openAdd, openEdit, removeExpense }} />
            </main>

            <nav className="mobile-nav" aria-label="Main">
                {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                    <NavLink key={to} to={to} end={end} className={navClass}>
                        <Icon size={20} />
                        <span>{label}</span>
                    </NavLink>
                ))}
            </nav>

            {editor && (
                <ExpenseFormModal
                    expense={editor.expense}
                    defaultDate={editor.date}
                    currency={user.currency}
                    onSubmit={saveExpense}
                    onClose={() => setEditor(null)}
                />
            )}
        </div>
    );
}
