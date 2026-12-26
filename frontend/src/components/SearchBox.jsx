import { useId, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, Search } from "lucide-react";
import { useMoney, useTransactions } from "../context/hooks";
import { getCategoryIcon } from "../lib/constants";
import { filterTransactions, formatDate, sumAmounts } from "../lib/format";

const SHOWN = 6;

// Finds past entries by description, category or amount, from any page. Matches
// drop down under the box; picking one opens it, and Enter (or "See all") shows
// every match on the Transactions page. That page filters its own list as you
// type, so there's no dropdown there.
export function SearchBox({ value, onChange, onOpenEntry }) {
    const { transactions } = useTransactions();
    const money = useMoney();
    const navigate = useNavigate();
    const onTransactionsPage = useLocation().pathname === "/transactions";
    const listId = useId();
    const inputRef = useRef(null);

    const [open, setOpen] = useState(false);
    // The highlighted row when using the arrow keys; -1 = none.
    const [active, setActive] = useState(-1);

    const matches = useMemo(() => filterTransactions(transactions, value), [transactions, value]);
    const spent = sumAmounts(matches.filter((e) => e.kind === "expense"));
    const received = sumAmounts(matches.filter((e) => e.kind === "income"));

    const showing = open && Boolean(value.trim()) && !onTransactionsPage;
    const shown = matches.slice(0, SHOWN);

    const summary = [
        `${matches.length} ${matches.length === 1 ? "entry" : "entries"}`,
        spent > 0 && `${money(spent)} spent`,
        received > 0 && `${money(received)} received`,
    ]
        .filter(Boolean)
        .join(" · ");

    const pick = (entry) => {
        setOpen(false);
        onOpenEntry(entry);
    };

    const seeAll = () => {
        setOpen(false);
        inputRef.current?.blur();
        navigate("/transactions");
    };

    const onKeyDown = (event) => {
        if (!showing) return;

        if (event.key === "ArrowDown" && shown.length > 0) {
            event.preventDefault();
            setActive((current) => (current + 1) % shown.length);
        } else if (event.key === "ArrowUp" && shown.length > 0) {
            event.preventDefault();
            setActive((current) => (current <= 0 ? shown.length - 1 : current - 1));
        } else if (event.key === "Enter" && matches.length > 0) {
            event.preventDefault();
            if (active >= 0) pick(shown[active]);
            else seeAll();
        } else if (event.key === "Escape") {
            // Close the results but keep what was typed.
            event.preventDefault();
            setOpen(false);
        }
    };

    return (
        <div
            className="search"
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
        >
            <label className="search-box">
                <Search size={18} aria-hidden="true" />
                <input
                    ref={inputRef}
                    type="search"
                    placeholder="Search transactions..."
                    aria-label="Search transactions"
                    role="combobox"
                    aria-expanded={showing}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
                    autoComplete="off"
                    value={value}
                    onChange={(event) => {
                        onChange(event.target.value);
                        setActive(-1);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={onKeyDown}
                />
            </label>

            {showing && (
                // Keeps the focus in the box while a result is being clicked.
                <div className="search-results" onMouseDown={(event) => event.preventDefault()}>
                    <p className="search-summary" role="status">
                        {matches.length > 0 ? summary : `Nothing matches “${value.trim()}”. Try a name, category or amount.`}
                    </p>

                    <ul id={listId} role="listbox" aria-label="Matching transactions">
                        {shown.map((entry, index) => {
                            const Icon = getCategoryIcon(entry.category, entry.kind);

                            return (
                                <li
                                    key={`${entry.kind}-${entry.id}`}
                                    id={`${listId}-${index}`}
                                    role="option"
                                    aria-selected={index === active}
                                    className={`search-result ${entry.kind} ${index === active ? "active" : ""}`}
                                    onClick={() => pick(entry)}
                                    onMouseMove={() => setActive(index)}
                                >
                                    <Icon size={17} aria-hidden="true" />
                                    <span className="search-result-text">
                                        <strong>{entry.description || entry.category}</strong>
                                        <span>
                                            {entry.category} · {formatDate(entry.date)}
                                        </span>
                                    </span>
                                    <b>
                                        {entry.kind === "income" ? "+" : ""}
                                        {money(entry.amount)}
                                    </b>
                                </li>
                            );
                        })}
                    </ul>

                    {matches.length > 0 && (
                        <button type="button" className="search-all" onClick={seeAll}>
                            {matches.length > SHOWN ? `See all ${matches.length} in Transactions` : "Open in Transactions"}
                            <ArrowRight size={15} aria-hidden="true" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
