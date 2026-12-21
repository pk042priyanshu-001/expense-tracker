import { CircleAlert } from "lucide-react";
import { useExpenses } from "../context/hooks";
import { LoadingPanel } from "./Widgets";

// Shows a spinner or an error with "Try again" until expenses have loaded.
export function ExpensesStatus({ children }) {
    const { status, error, reload } = useExpenses();

    if (status === "loading") {
        return (
            <div className="panel">
                <LoadingPanel text="Loading your expenses..." />
            </div>
        );
    }

    if (status === "error") {
        return (
            <div className="panel">
                <div className="empty-state">
                    <CircleAlert size={32} />
                    <h3>Couldn't load your expenses</h3>
                    <p>{error}</p>
                    <button className="btn btn-secondary" onClick={reload} style={{ marginTop: 16 }}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    return children;
}
