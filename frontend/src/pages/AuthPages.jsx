import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { api } from "../api";
import { useAuth, useToast } from "../context/hooks";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordInput } from "../components/PasswordInput";

// Shared submit handling: disables the button and shows the server's message on failure.
// `slow` turns true when it's taking a while, usually because the server was asleep.
function useSubmit(action) {
    const [pending, setPending] = useState(false);
    const [slow, setSlow] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!pending) return undefined;

        const timer = setTimeout(() => setSlow(true), 3000);
        return () => {
            clearTimeout(timer);
            setSlow(false);
        };
    }, [pending]);

    const onSubmit = async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);

        try {
            await action();
        } catch (err) {
            setError(err.message);
        } finally {
            setPending(false);
        }
    };

    return { pending, slow, error, onSubmit };
}

function WakingNote({ show }) {
    return (
        <p className="waking-note" role="status">
            {show && "Waking up the server. This can take up to a minute..."}
        </p>
    );
}

export function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    // Go back to the page that sent you here, if any.
    const destination = location.state?.from?.pathname || "/";

    const { pending, slow, error, onSubmit } = useSubmit(async () => {
        await login(email, password);
        navigate(destination, { replace: true });
    });

    return (
        <AuthLayout
            title="Welcome back"
            subtitle="Sign in to see where your money is going."
            footer={
                <>
                    New to Expensely? <Link to="/signup">Create an account</Link>
                </>
            }
        >
            <form className="form" onSubmit={onSubmit}>
                <label>
                    Email
                    <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoFocus
                        required
                    />
                </label>

                <label>
                    <span className="label-row">
                        Password
                        <Link to="/forgot-password" className="text-link">
                            Forgot password?
                        </Link>
                    </span>
                    <PasswordInput
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                </label>

                {error && <p className="form-error">{error}</p>}

                <button className="btn btn-primary" disabled={pending}>
                    {pending ? "Signing in..." : "Sign in"}
                </button>
                <WakingNote show={slow} />
            </form>
        </AuthLayout>
    );
}

export function Signup() {
    const { signup } = useAuth();
    const navigate = useNavigate();
    const toast = useToast();
    const [values, setValues] = useState({ name: "", email: "", password: "" });

    const set = (field) => (e) => setValues({ ...values, [field]: e.target.value });

    const { pending, slow, error, onSubmit } = useSubmit(async () => {
        await signup(values.name, values.email, values.password);
        toast.success("Account created. Welcome to Expensely!");
        navigate("/", { replace: true });
    });

    return (
        <AuthLayout
            title="Create your account"
            subtitle="Track every rupee in under a minute a day."
            footer={
                <>
                    Already have an account? <Link to="/login">Sign in</Link>
                </>
            }
        >
            <form className="form" onSubmit={onSubmit}>
                <label>
                    Name
                    <input autoComplete="name" value={values.name} onChange={set("name")} maxLength={60} autoFocus required />
                </label>

                <label>
                    Email
                    <input type="email" autoComplete="email" value={values.email} onChange={set("email")} required />
                </label>

                <label>
                    Password
                    <PasswordInput
                        autoComplete="new-password"
                        value={values.password}
                        onChange={set("password")}
                        minLength={8}
                        maxLength={72}
                        required
                    />
                    <span className="hint">At least 8 characters.</span>
                </label>

                {error && <p className="form-error">{error}</p>}

                <button className="btn btn-primary" disabled={pending}>
                    {pending ? "Creating account..." : "Create account"}
                </button>
                <WakingNote show={slow} />
            </form>
        </AuthLayout>
    );
}

export function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [sentMessage, setSentMessage] = useState(null);

    const { pending, error, onSubmit } = useSubmit(async () => {
        const data = await api.post("/auth/forgot-password", { email });
        setSentMessage(data.message);
    });

    const backToLogin = (
        <Link to="/login" className="back-link">
            <ArrowLeft size={15} /> Back to sign in
        </Link>
    );

    if (sentMessage) {
        return (
            <AuthLayout title="Check your email" footer={backToLogin}>
                <div className="notice success">
                    <CircleCheck size={18} />
                    <p>{sentMessage} The link expires in 30 minutes. Check your spam folder too.</p>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout
            title="Forgot your password?"
            subtitle="Enter your account's email and we'll send you a link to choose a new one."
            footer={backToLogin}
        >
            <form className="form" onSubmit={onSubmit}>
                <label>
                    Email
                    <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
                </label>

                {error && <p className="form-error">{error}</p>}

                <button className="btn btn-primary" disabled={pending}>
                    {pending ? "Sending..." : "Send reset link"}
                </button>
            </form>
        </AuthLayout>
    );
}

export function ResetPassword() {
    const [params] = useSearchParams();
    const token = params.get("token") || "";
    const { setUser } = useAuth();
    const navigate = useNavigate();
    const toast = useToast();
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");

    const { pending, error, onSubmit } = useSubmit(async () => {
        if (password !== confirm) {
            throw new Error("Passwords don't match");
        }

        const data = await api.post("/auth/reset-password", { token, password });
        setUser(data.user);
        toast.success("Password changed. You're signed in.");
        navigate("/", { replace: true });
    });

    if (!/^[a-f0-9]{64}$/.test(token)) {
        return (
            <AuthLayout
                title="Invalid reset link"
                subtitle="This link is incomplete or broken. Request a new one and use the latest email."
                footer={<Link to="/forgot-password">Request a new link</Link>}
            />
        );
    }

    return (
        <AuthLayout
            title="Choose a new password"
            subtitle="You'll be signed out everywhere else."
            footer={<Link to="/login">Back to sign in</Link>}
        >
            <form className="form" onSubmit={onSubmit}>
                <label>
                    New password
                    <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={72} autoFocus required />
                    <span className="hint">At least 8 characters.</span>
                </label>

                <label>
                    Confirm new password
                    <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} maxLength={72} required />
                </label>

                {error && (
                    <p className="form-error">
                        {error} {error.includes("expired") && <Link to="/forgot-password">Request a new link</Link>}
                    </p>
                )}

                <button className="btn btn-primary" disabled={pending}>
                    {pending ? "Saving..." : "Set new password"}
                </button>
            </form>
        </AuthLayout>
    );
}
