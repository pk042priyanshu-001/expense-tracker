import { useState } from "react";
import { Check, CodeXml, Heart, KeyRound, LogOut, Palette, ShieldCheck, Trash2, UserRound, Wallet } from "lucide-react";
import { api } from "../api";
import { useAuth, useToast } from "../context/hooks";
import { CURRENCIES } from "../lib/constants";
import { PasswordInput } from "../components/PasswordInput";
import { CopyLinkButton, WhatsAppShareLink } from "../components/ShareWhatsApp";
import { ACCENTS, THEMES, appearanceOf } from "../lib/appearance";
import { nextFestival } from "../lib/festivals";
import { formatDate, todayISO } from "../lib/format";
import { SOURCE_URL } from "../lib/links";

function Section({ icon: Icon, title, description, children, danger = false }) {
    return (
        <section className={`panel settings-section ${danger ? "danger" : ""}`}>
            <div className="settings-heading">
                <div className={`transaction-icon ${danger ? "danger" : ""}`}>
                    <Icon size={18} />
                </div>
                <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function ProfileSection() {
    const { user, setUser } = useAuth();
    const toast = useToast();
    const [name, setName] = useState(user.name);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError(null);

        try {
            const data = await api.patch("/users/me", { name });
            setUser(data.user);
            toast.success("Profile updated");
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Section icon={UserRound} title="Profile" description="How you appear in Expensely">
            <form className="form" onSubmit={save}>
                <label>
                    Name
                    <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
                </label>
                <label>
                    Email
                    <input value={user.email} disabled />
                </label>
                {error && <p className="form-error">{error}</p>}
                <div>
                    <button className="btn btn-primary" disabled={saving || name.trim() === user.name}>
                        {saving ? "Saving..." : "Save profile"}
                    </button>
                </div>
            </form>
        </Section>
    );
}

function CurrencySection() {
    const { user, setUser } = useAuth();
    const toast = useToast();
    const [saving, setSaving] = useState(false);

    const change = async (event) => {
        setSaving(true);

        try {
            const data = await api.patch("/users/me", { currency: event.target.value });
            setUser(data.user);
            toast.success(`Currency set to ${data.user.currency}`);
        } catch (err) {
            toast.error(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Section icon={Wallet} title="Currency" description="Used to display all your amounts. Saved to your account.">
            <div className="form">
                <label>
                    Display currency
                    <select value={user.currency} onChange={change} disabled={saving}>
                        {CURRENCIES.map((c) => (
                            <option key={c.code} value={c.code}>
                                {c.symbol} {c.code} · {c.label}
                            </option>
                        ))}
                    </select>
                </label>
                <p className="muted small">
                    This changes the symbol shown; existing amounts are not converted.
                </p>
            </div>
        </Section>
    );
}

function AppearanceSection() {
    const { user, setUser } = useAuth();
    const toast = useToast();
    const current = appearanceOf(user);
    const upcoming = nextFestival(todayISO());

    // Show the change at once; put it back if saving fails.
    const change = async (update) => {
        const before = user;
        setUser({ ...user, ...update });

        try {
            const data = await api.patch("/users/me", update);
            setUser(data.user);
        } catch (err) {
            setUser(before);
            toast.error(err.message);
        }
    };

    return (
        <Section icon={Palette} title="Appearance" description="How Expensely looks for you. Saved to your account, so it follows you to other devices.">
            <div className="form">
                <div className="appearance-row">
                    <span className="field-label" id="theme-label">Theme</span>
                    <div className="segmented theme-picker" role="radiogroup" aria-labelledby="theme-label">
                        {THEMES.map((theme) => (
                            <button
                                key={theme.id}
                                type="button"
                                role="radio"
                                aria-checked={current.theme === theme.id}
                                className={current.theme === theme.id ? "active" : ""}
                                onClick={() => change({ theme: theme.id })}
                            >
                                {theme.label}
                            </button>
                        ))}
                    </div>
                    <p className="muted small">Auto follows your phone or computer's light/dark setting.</p>
                </div>

                <div className="appearance-row">
                    <span className="field-label" id="accent-label">Accent colour</span>
                    <div className="accent-picker" role="radiogroup" aria-labelledby="accent-label">
                        {ACCENTS.map((accent) => (
                            <button
                                key={accent.id}
                                type="button"
                                role="radio"
                                aria-checked={current.accent === accent.id}
                                aria-label={accent.label}
                                title={accent.label}
                                className={`accent-swatch ${current.accent === accent.id ? "active" : ""}`}
                                style={{ "--swatch": accent.swatch }}
                                onClick={() => change({ accent: accent.id })}
                            >
                                {current.accent === accent.id && <Check size={16} strokeWidth={3} />}
                            </button>
                        ))}
                    </div>
                </div>

                <label className="switch-row">
                    <span>
                        <strong>Festive decorations</strong>
                        <span className="muted small">
                            {!current.festive
                                ? "Off. Turn on for greetings and decorations on festival days."
                                : upcoming
                                ? upcoming.today
                                    ? `${upcoming.name} decorations are on the Dashboard now.`
                                    : `Next up: ${upcoming.name}, from ${formatDate(upcoming.startsOn)}.`
                                : "Greetings and decorations for Diwali, Holi, Independence Day, Christmas and New Year."}
                        </span>
                    </span>
                    <input
                        type="checkbox"
                        role="switch"
                        className="switch"
                        checked={current.festive}
                        onChange={(event) => change({ festive: event.target.checked })}
                    />
                </label>
            </div>
        </Section>
    );
}

function PasswordSection() {
    const toast = useToast();
    const empty = { currentPassword: "", newPassword: "", confirm: "" };
    const [values, setValues] = useState(empty);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const set = (field) => (e) => setValues({ ...values, [field]: e.target.value });

    const save = async (event) => {
        event.preventDefault();
        setError(null);

        if (values.newPassword !== values.confirm) {
            setError("New passwords don't match");
            return;
        }

        setSaving(true);

        try {
            const data = await api.post("/users/me/password", {
                currentPassword: values.currentPassword,
                newPassword: values.newPassword,
            });
            setValues(empty);
            toast.success(data.message);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Section icon={KeyRound} title="Password" description="Changing it signs you out on every other device.">
            <form className="form" onSubmit={save}>
                <label>
                    Current password
                    <PasswordInput value={values.currentPassword} onChange={set("currentPassword")} autoComplete="current-password" required />
                </label>
                <label>
                    New password
                    <PasswordInput value={values.newPassword} onChange={set("newPassword")} autoComplete="new-password" minLength={8} required />
                </label>
                <label>
                    Confirm new password
                    <PasswordInput value={values.confirm} onChange={set("confirm")} autoComplete="new-password" minLength={8} required />
                </label>
                {error && <p className="form-error">{error}</p>}
                <div>
                    <button className="btn btn-primary" disabled={saving}>
                        {saving ? "Updating..." : "Update password"}
                    </button>
                </div>
            </form>
        </Section>
    );
}

function SessionSection() {
    const { logout } = useAuth();

    return (
        <Section icon={ShieldCheck} title="Session" description="Sign out of Expensely on this device.">
            <div>
                <button className="btn btn-secondary" onClick={logout}>
                    <LogOut size={16} />
                    Sign out
                </button>
            </div>
        </Section>
    );
}

function DeleteAccountSection() {
    const { setUser } = useAuth();
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState(null);

    const remove = async (event) => {
        event.preventDefault();
        setDeleting(true);
        setError(null);

        try {
            await api.delete("/users/me", { password });
            setUser(null);
        } catch (err) {
            setError(err.message);
            setDeleting(false);
        }
    };

    return (
        <Section
            danger
            icon={Trash2}
            title="Delete account"
            description="Permanently deletes your account and every expense in it. This can't be undone."
        >
            {!open ? (
                <div>
                    <button className="btn btn-danger" onClick={() => setOpen(true)}>
                        Delete my account
                    </button>
                </div>
            ) : (
                <form className="form" onSubmit={remove}>
                    <label>
                        Enter your password to confirm
                        <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required autoFocus />
                    </label>
                    {error && <p className="form-error">{error}</p>}
                    <div className="button-row">
                        <button className="btn btn-danger" disabled={deleting}>
                            {deleting ? "Deleting..." : "Permanently delete"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                            Cancel
                        </button>
                    </div>
                </form>
            )}
        </Section>
    );
}

function ShareSection() {
    return (
        <Section icon={Heart} title="Share with friends" description="Know someone who'd like Expensely? Send them a link on WhatsApp.">
            <div className="share-actions">
                <WhatsAppShareLink className="btn" />
                <CopyLinkButton />
            </div>
        </Section>
    );
}

function AboutSection() {
    return (
        <Section icon={CodeXml} title="How it's built" description="React, Express, PostgreSQL, Gemini and Deepgram. The code is open for anyone to read.">
            <div>
                <a className="btn btn-secondary link-button" href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                    View source on GitHub
                    <span className="sr-only"> (opens in a new tab)</span>
                </a>
            </div>
        </Section>
    );
}

export function Settings() {
    return (
        <>
            <section className="welcome">
                <p className="eyebrow">ACCOUNT</p>
                <h1>Settings</h1>
                <p>Manage your profile, preferences and security.</p>
            </section>

            <div className="settings-grid">
                <ProfileSection />
                <CurrencySection />
                <AppearanceSection />
                <ShareSection />
                <AboutSection />
                <PasswordSection />
                <SessionSection />
                <DeleteAccountSection />
            </div>
        </>
    );
}
