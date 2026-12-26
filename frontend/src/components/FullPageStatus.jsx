import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";

// Shown while the app asks the server who is signed in. Render's free plan
// sleeps after inactivity and can take ~50s to wake, so explain long waits.
export function FullPageLoader() {
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSlow(true), 4000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="auth-page">
            <div className="full-page-status" role="status">
                <div className="brand-mark splash-mark" aria-hidden="true">
                    ₹
                </div>
                <p>{slow ? "Waking up the server. This can take up to a minute..." : "Loading..."}</p>
            </div>
        </div>
    );
}

export function OfflineScreen({ onRetry }) {
    return (
        <div className="auth-page">
            <div className="full-page-status">
                <CircleAlert size={30} />
                <h2>Can't reach Expensely</h2>
                <p>The server didn't respond. Check your connection and try again.</p>
                <button className="btn btn-primary" onClick={onRetry}>
                    Try again
                </button>
            </div>
        </div>
    );
}
