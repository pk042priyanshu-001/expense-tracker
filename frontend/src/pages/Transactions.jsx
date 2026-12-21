import { useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { useMoney, useTransactions } from "../context/hooks";
import { TransactionList } from "../components/TransactionList";
import { LoadStatus } from "../components/LoadStatus";
import { filterTransactions, sumAmounts } from "../lib/format";

const TABS = [
    { id: "all", label: "All" },
    { id: "expense", label: "Expenses" },
    { id: "income", label: "Income" },
];

export function Transactions() {
    const { transactions, expenses, incomes } = useTransactions();
    const { searchTerm, openEdit, removeEntry } = useOutletContext();
    const money = useMoney();
    const [tab, setTab] = useState("all");

    const source = tab === "expense" ? expenses : tab === "income" ? incomes : transactions;
    const filtered = useMemo(() => filterTransactions(source, searchTerm), [source, searchTerm]);

    const income = sumAmounts(filtered.filter((e) => e.kind === "income"));
    const spent = sumAmounts(filtered.filter((e) => e.kind === "expense"));

    const summary =
        tab === "expense"
            ? `${money(spent)} spent`
            : tab === "income"
              ? `${money(income)} received`
              : `${money(income)} in · ${money(spent)} out`;

    return (
        <LoadStatus>
            <section className="transactions-panel page-top">
                <div className="panel-header">
                    <div>
                        <h3>Transactions</h3>
                        <p>{summary}{searchTerm ? " (matching your search)" : ""}</p>
                    </div>
                    <span className="transaction-count">{filtered.length} records</span>
                </div>

                <div className="tab-bar" role="tablist" aria-label="Filter transactions">
                    {TABS.map(({ id, label }) => (
                        <button
                            key={id}
                            role="tab"
                            aria-selected={tab === id}
                            className={tab === id ? "active" : ""}
                            onClick={() => setTab(id)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <TransactionList
                    entries={filtered}
                    onEdit={openEdit}
                    onDelete={removeEntry}
                    emptyTitle={searchTerm ? "Nothing matches your search" : "Nothing here yet"}
                    emptyText={searchTerm ? "Try another search." : "Use the Add buttons above to record money in or out."}
                />
            </section>
        </LoadStatus>
    );
}
