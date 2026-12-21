import { useCallback, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { ToastContext } from "./hooks";

// Small pop-up messages ("Expense added", "Couldn't delete...") in the corner.
export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(1);

    const dismiss = useCallback((id) => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);

    const show = useCallback(
        (type, message) => {
            const id = nextId.current++;
            setToasts((current) => [...current.slice(-2), { id, type, message }]);
            setTimeout(() => dismiss(id), type === "error" ? 6000 : 3500);
        },
        [dismiss]
    );

    const value = useMemo(
        () => ({
            success: (message) => show("success", message),
            error: (message) => show("error", message),
        }),
        [show]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}

            <div className="toast-stack" role="status" aria-live="polite">
                {toasts.map((toast) => (
                    <div className={`toast toast-${toast.type}`} key={toast.id}>
                        {toast.type === "error" ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
                        <span>{toast.message}</span>
                        <button onClick={() => dismiss(toast.id)} aria-label="Dismiss">
                            <X size={15} />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
