import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider } from "./context/AuthProvider";
import { ExpensesProvider } from "./context/ExpensesProvider";
import { ToastProvider } from "./context/ToastProvider";
import { useAuth } from "./context/hooks";
import { AppLayout } from "./components/AppLayout";
import { FullPageLoader, OfflineScreen } from "./components/FullPageStatus";
import { Dashboard } from "./pages/Dashboard";
import { Expenses } from "./pages/Expenses";
import { Analytics } from "./pages/Analytics";
import { Calendar } from "./pages/Calendar";
import { Settings } from "./pages/Settings";
import { ForgotPassword, Login, ResetPassword, Signup } from "./pages/AuthPages";
import "./App.css";

// Signed-out visitors are sent to /login (and brought back afterwards).
function RequireAuth({ children }) {
    const { user } = useAuth();
    const location = useLocation();

    if (!user) {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    return children;
}

// Signed-in users have no reason to see the login/signup pages.
function SignedOutOnly({ children }) {
    const { user } = useAuth();
    return user ? <Navigate to="/" replace /> : children;
}

function AppRoutes() {
    const { status, retry } = useAuth();

    if (status === "loading") return <FullPageLoader />;
    if (status === "offline") return <OfflineScreen onRetry={retry} />;

    return (
        <Routes>
            <Route path="/login" element={<SignedOutOnly><Login /></SignedOutOnly>} />
            <Route path="/signup" element={<SignedOutOnly><Signup /></SignedOutOnly>} />
            <Route path="/forgot-password" element={<SignedOutOnly><ForgotPassword /></SignedOutOnly>} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route
                element={
                    <RequireAuth>
                        <ExpensesProvider>
                            <AppLayout />
                        </ExpensesProvider>
                    </RequireAuth>
                }
            >
                <Route index element={<Dashboard />} />
                <Route path="expenses" element={<Expenses />} />
                <Route path="calendar" element={<Calendar />} />
                <Route path="analytics" element={<Analytics />} />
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
                    <AppRoutes />
                </AuthProvider>
            </ToastProvider>
        </BrowserRouter>
    );
}
