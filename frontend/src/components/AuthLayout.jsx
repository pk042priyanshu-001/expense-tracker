import { Link } from "react-router";
import { ArrowLeft, Camera, Car, Gift, Keyboard, MessageSquareText, Mic, Utensils } from "lucide-react";
import "../marketing.css";

const EXAMPLE = [
    { icon: Utensils, label: "Dinner with Rahul", meta: "Food · Yesterday", amount: "₹450" },
    { icon: Car, label: "Auto", meta: "Travel · Today", amount: "₹80" },
    { icon: Gift, label: "Money from mom", meta: "Gift · Today", amount: "+₹2,000", income: true },
];

// The sign in / sign up / password reset pages: the form on one side and, on
// wide screens, a short reminder of what Expensely does on the other.
export function AuthLayout({ title, subtitle, children, footer }) {
    return (
        <div className="auth-split">
            <div className="auth-page">
                <Link to="/" className="auth-home">
                    <ArrowLeft size={16} aria-hidden="true" />
                    Home
                </Link>

                <div className="auth-card">
                    <div className="auth-brand">
                        <div className="brand-mark">₹</div>
                        <span>Expensely</span>
                    </div>

                    <h1>{title}</h1>
                    {subtitle && <p className="auth-subtitle">{subtitle}</p>}

                    {children}
                </div>

                {footer && <p className="auth-footer">{footer}</p>}
            </div>

            <aside className="auth-showcase" aria-hidden="true">
                <h2>One sentence in. Neat entries out.</h2>

                <div className="auth-showcase-card">
                    <p className="auth-showcase-note">&ldquo;dinner with Rahul 450 kal, auto 80, got 2k from mom&rdquo;</p>
                    {EXAMPLE.map(({ icon: Icon, label, meta, amount, income }) => (
                        <div className={`lp-draft ${income ? "income" : ""}`} key={label}>
                            <span className="lp-draft-icon">
                                <Icon size={16} />
                            </span>
                            <span className="lp-draft-text">
                                <strong>{label}</strong>
                                <span>{meta}</span>
                            </span>
                            <span className="lp-draft-amount">{amount}</span>
                        </div>
                    ))}
                </div>

                <ul className="auth-showcase-list">
                    <li>
                        <Keyboard /> Type it, press ⌘K from anywhere
                    </li>
                    <li>
                        <Camera /> Snap a bill, it finds the total
                    </li>
                    <li>
                        <Mic /> Say it in English, Hindi or Hinglish
                    </li>
                    <li>
                        <MessageSquareText /> Ask where your money went
                    </li>
                </ul>
            </aside>
        </div>
    );
}
