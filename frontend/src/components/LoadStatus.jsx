import { CircleAlert } from "lucide-react";
import { useTransactions } from "../context/hooks";
import { LoadingPanel } from "./Widgets";

// Shows a spinner, or an error with "Try again", until transactions have loaded.
export function LoadStatus({ children }) {
    const { status, error, reload } = useTransactions();

    if (status === "loading") {
        return (
            <div className="panel">
                <LoadingPanel text="Loading your transactions..." />
            </div>
        );
    }

    if (status === "error") {
        return (
            <div className="panel">
                <div className="empty-state">
                    <CircleAlert size={32} />
                    <h3>Couldn't load your transactions</h3>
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
