import { useEffect, useState } from "react";
import { api } from "../api";
import { NavLink, Outlet, useLocation } from "react-router";
import {
    BarChart3,
    CalendarDays,
    LayoutDashboard,
    LogOut,
    Plus,
    Receipt,
    Search,
    Settings,
    Sparkles,
} from "lucide-react";
import { useAi, useAuth, useToast, useTransactions } from "../context/hooks";
import { TransactionFormModal } from "./TransactionFormModal";
import { MagicAdd } from "./MagicAdd";
import { WhatsAppShareLink } from "./ShareWhatsApp";

// `ai`: shown only when AI is switched on. `phone: false`: left out of the
// phone tab bar when AI is on, to keep it at five tabs (a gear icon in the
// phone's top bar opens Settings instead).
const NAV_ITEMS = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/transactions", label: "Transactions", icon: Receipt },
    { to: "/ask", label: "Ask AI", icon: Sparkles, ai: true },
    { to: "/calendar", label: "Calendar", icon: CalendarDays },
    { to: "/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/settings", label: "Settings", icon: Settings, phone: false },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function navClass({ isActive }) {
    return `nav-item ${isActive ? "active" : ""}`;
}

// The frame around every signed-in page: sidebar, top bar, phone tab bar and
// the add/edit dialog. Pages receive shared actions via <Outlet context>.
export function AppLayout() {
    const { user, logout } = useAuth();
    const { saveEntry, deleteEntry } = useTransactions();
    const { status: ai } = useAi();
    const toast = useToast();
    const location = useLocation();

    const [searchTerm, setSearchTerm] = useState("");
    // Whether the server can scan bill photos (it has a Gemini API key).
    const [scanEnabled, setScanEnabled] = useState(false);

    useEffect(() => {
        let active = true;
        api.get("/scan/status")
            .then((data) => active && setScanEnabled(Boolean(data.enabled)))
            .catch(() => {}); // scanning is optional: hide it if unsure
        return () => {
            active = false;
        };
    }, []);
    // null = closed, { entry: null, kind, date? } = adding, { entry } = editing.
    const [editor, setEditor] = useState(null);
    const [quickAdd, setQuickAdd] = useState(false);

    const showSearch = location.pathname === "/" || location.pathname === "/transactions";
    const navItems = NAV_ITEMS.filter((item) => !item.ai || ai.enabled);
    const phoneNavItems = navItems.filter((item) => !ai.enabled || item.phone !== false);

    // ⌘K / Ctrl+K opens Quick add from anywhere.
    useEffect(() => {
        if (!ai.enabled) return undefined;

        const onKey = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !editor) {
                event.preventDefault();
                setQuickAdd(true);
            }
        };

        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [ai.enabled, editor]);

    // kind: "expense" | "income". date ("YYYY-MM-DD") is optional: the calendar
    // passes the selected day.
    const openAdd = (kind = "expense", date) => setEditor({ entry: null, kind, date });
    const openEdit = (entry) => setEditor({ entry });

    const saveFromEditor = async (kind, values) => {
        const label = kind === "income" ? "Income" : "Expense";
        await saveEntry(kind, values, editor.entry?.id);
        toast.success(`${label} ${editor.entry ? "updated" : "added"}`);
        setEditor(null);
    };

    const removeEntry = async (entry) => {
        const label = entry.kind === "income" ? "income" : "expense";

        if (!window.confirm(`Delete this ${label} ("${entry.description || entry.category}")? This can't be undone.`)) {
            return;
        }

        try {
            await deleteEntry(entry.kind, entry.id);
            toast.success(`${label === "income" ? "Income" : "Expense"} deleted`);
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
                    {navItems.map(({ to, label, icon: Icon, end }) => (
                        <NavLink key={to} to={to} end={end} className={navClass}>
                            <Icon size={19} />
                            {label}
                        </NavLink>
                    ))}
                </nav>

                <div className="sidebar-bottom">
                    <div className="sidebar-tip share-tip">
                        <div>
                            <strong>Enjoying Expensely?</strong>
                            <p>Send it to a friend who's always asking where their money went.</p>
                            <WhatsAppShareLink className="share-tip-link" iconSize={15} />
                        </div>
                    </div>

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
                                placeholder="Search transactions..."
                                aria-label="Search transactions"
                                value={searchTerm}
                                onChange={(event) => setSearchTerm(event.target.value)}
                            />
                        </label>
                    ) : (
                        <div />
                    )}

                    <div className="add-buttons">
                        {ai.enabled && (
                            <button
                                className="magic-button"
                                onClick={() => setQuickAdd(true)}
                                aria-label="Quick add with AI"
                                aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
                            >
                                <Sparkles size={17} />
                                <span>Quick add</span>
                                <kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd>
                            </button>
                        )}
                        {ai.enabled && (
                            <NavLink to="/settings" className="icon-button phone-settings" aria-label="Settings">
                                <Settings size={19} />
                            </NavLink>
                        )}
                        <button className="add-button income" onClick={() => openAdd("income")}>
                            <Plus size={18} />
                            <span>Add Income</span>
                        </button>
                        <button className="add-button" onClick={() => openAdd("expense")} aria-label="Add expense">
                            <Plus size={18} />
                            <span>Add Expense</span>
                        </button>
                    </div>
                </header>

                <Outlet context={{ searchTerm, openAdd, openEdit, removeEntry }} />
            </main>

            <nav className="mobile-nav" aria-label="Main">
                {phoneNavItems.map(({ to, label, icon: Icon, end }) => (
                    <NavLink key={to} to={to} end={end} className={navClass}>
                        <Icon size={20} />
                        <span>{label}</span>
                    </NavLink>
                ))}
            </nav>

            {editor && (
                <TransactionFormModal
                    entry={editor.entry}
                    defaultKind={editor.kind}
                    defaultDate={editor.date}
                    currency={user.currency}
                    scanEnabled={scanEnabled}
                    onSubmit={saveFromEditor}
                    onClose={() => setEditor(null)}
                />
            )}

            {quickAdd && <MagicAdd currency={user.currency} onClose={() => setQuickAdd(false)} />}
        </div>
    );
}
