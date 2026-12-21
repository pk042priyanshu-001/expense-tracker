// Sends email through Resend's HTTP API (https://resend.com, free tier).
// Without RESEND_API_KEY in development, emails are printed to the terminal
// instead so you can still click the reset link while testing locally.
const config = require("./config");

async function resendTransport(message) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${config.email.resendApiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            from: config.email.from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
        }),
    });

    if (!response.ok) {
        throw new Error(`Resend returned ${response.status}: ${await response.text()}`);
    }
}

async function consoleTransport(message) {
    console.log(
        `\n[email] (RESEND_API_KEY not set, printing instead)\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`
    );
}

let transport = config.email.resendApiKey ? resendTransport : consoleTransport;

if (config.isProd && !config.email.resendApiKey) {
    console.warn("[email] RESEND_API_KEY is not set: password reset emails will NOT be delivered.");
}

// Lets tests capture emails instead of sending them.
function setTransport(fn) {
    transport = fn;
}

function sendPasswordResetEmail(to, resetUrl) {
    const minutes = config.passwordResetMinutes;

    return transport({
        to,
        subject: "Reset your Expensely password",
        text: [
            "Someone (hopefully you) asked to reset your Expensely password.",
            "",
            `Open this link to choose a new one. It expires in ${minutes} minutes:`,
            resetUrl,
            "",
            "If you didn't ask for this, you can ignore this email; your password won't change.",
        ].join("\n"),
        html: `
            <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#172033">
                <h2 style="margin-bottom:8px">Reset your password</h2>
                <p>Someone (hopefully you) asked to reset your Expensely password.
                   This link expires in ${minutes} minutes.</p>
                <p style="margin:28px 0">
                    <a href="${resetUrl}" style="background:#6d4aff;color:#fff;padding:12px 20px;border-radius:9px;text-decoration:none;font-weight:bold">
                        Choose a new password
                    </a>
                </p>
                <p style="color:#8a92a3;font-size:13px">If you didn't ask for this, ignore this email.
                   Your password won't change.</p>
            </div>`,
    });
}

module.exports = { sendPasswordResetEmail, setTransport };
