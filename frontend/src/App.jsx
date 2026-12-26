import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "./context/AuthProvider";
import { TransactionsProvider } from "./context/TransactionsProvider";
import { ToastProvider } from "./context/ToastProvider";
import { AiProvider } from "./context/AiProvider";
import { useAuth } from "./context/hooks";
import { AppLayout } from "./components/AppLayout";
import { AppearanceSync } from "./components/AppearanceSync";
import { FullPageLoader, OfflineScreen } from "./components/FullPageStatus";
import { Dashboard } from "./pages/Dashboard";
import { Transactions } from "./pages/Transactions";
import { Analytics } from "./pages/Analytics";
import { Calendar } from "./pages/Calendar";
import { Settings } from "./pages/Settings";
import { Ask } from "./pages/Ask";
import { ForgotPassword, Login, ResetPassword, Signup } from "./pages/AuthPages";
import { Landing } from "./pages/Landing";
import { maybeSignedIn } from "./lib/session";
import "./App.css";

// Signed-out visitors see the landing page at "/", and are sent to /login
// (and brought back afterwards) from anywhere else.
function RequireAuth({ children }) {
    const { user, status, retry } = useAuth();
    const location = useLocation();

    if (user) return children;
    if (location.pathname === "/") return <Landing />;
    if (status === "loading") return <FullPageLoader />;
    if (status === "offline") return <OfflineScreen onRetry={retry} />;

    return <Navigate to="/login" replace state={{ from: location }} />;
}

// Signed-in users have no reason to see the login/signup pages.
function SignedOutOnly({ children }) {
    const { user } = useAuth();
    return user ? <Navigate to="/" replace /> : children;
}

function AppRoutes() {
    const { status, retry } = useAuth();

    // Only someone who was signed in here waits for the server. Everyone else
    // gets the landing and sign-in pages at once, while the check (which also
    // wakes a sleeping server) carries on in the background.
    if (status !== "ready" && maybeSignedIn()) {
        return status === "loading" ? <FullPageLoader /> : <OfflineScreen onRetry={retry} />;
    }

    return (
        <Routes>
            <Route path="/login" element={<SignedOutOnly><Login /></SignedOutOnly>} />
            <Route path="/signup" element={<SignedOutOnly><Signup /></SignedOutOnly>} />
            <Route path="/forgot-password" element={<SignedOutOnly><ForgotPassword /></SignedOutOnly>} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route
                element={
                    <RequireAuth>
                        <TransactionsProvider>
                            <AiProvider>
                                <AppLayout />
                            </AiProvider>
                        </TransactionsProvider>
                    </RequireAuth>
                }
            >
                <Route index element={<Dashboard />} />
                <Route path="transactions" element={<Transactions />} />
                {/* Old address from before income existed. */}
                <Route path="expenses" element={<Navigate to="/transactions" replace />} />
                <Route path="calendar" element={<Calendar />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="ask" element={<Ask />} />
                <Route path="settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <ToastProvider>
                <AuthProvider>
                    <AppearanceSync />
                    <AppRoutes />
                </AuthProvider>
            </ToastProvider>
        </BrowserRouter>
    );
}
