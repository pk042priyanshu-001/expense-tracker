// Centered card used by the sign in / sign up / password reset pages.
export function AuthLayout({ title, subtitle, children, footer }) {
    return (
        <div className="auth-page">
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
    );
}
