const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const config = require("../config");
const db = require("../db");
const email = require("../email");
const { HttpError } = require("../errors");
const { requireAuth, rateLimits } = require("../middleware");
const { startSession, endSession, publicUser } = require("../session");
const { schemas, validate } = require("../validation");

const router = express.Router();

// Compared against when an email isn't registered, so a wrong email takes as
// long as a wrong password and attackers can't time which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", config.bcryptRounds);

const USER_COLUMNS = "id, name, email, password_hash, currency, theme, accent, festive, token_version, created_at";

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

router.post("/signup", rateLimits.signup, async (req, res) => {
    const { name, email: address, password } = validate(schemas.signup, req.body);
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

    try {
        const { rows } = await db.query(
            `INSERT INTO users (name, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING ${USER_COLUMNS}`,
            [name, address, passwordHash]
        );

        startSession(res, rows[0]);
        res.status(201).json({ user: publicUser(rows[0]) });
    } catch (error) {
        if (error.code === "23505") {
            throw new HttpError(409, "An account with this email already exists. Try signing in.");
        }

        throw error;
    }
});

router.post("/login", rateLimits.login, async (req, res) => {
    const { email: address, password } = validate(schemas.login, req.body);

    const { rows } = await db.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = $1`,
        [address]
    );

    const user = rows[0];
    const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    if (!user || !passwordMatches) {
        throw new HttpError(401, "Incorrect email or password");
    }

    startSession(res, user);
    res.json({ user: publicUser(user) });
});

router.post("/logout", (req, res) => {
    endSession(res);
    res.status(204).end();
});

router.get("/me", requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
});

// Always answers the same way whether or not the email exists, so this
// endpoint can't be used to discover who has an account.
router.post("/forgot-password", rateLimits.passwordReset, async (req, res) => {
    const { email: address } = validate(schemas.forgotPassword, req.body);

    const { rows } = await db.query("SELECT id, email FROM users WHERE lower(email) = $1", [address]);
    const user = rows[0];

    if (user) {
        // Only the hash is stored: a leaked database can't be used to reset passwords.
        const token = crypto.randomBytes(32).toString("hex");

        await db.withTransaction(async (client) => {
            await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1", [user.id]);
            await client.query(
                `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
                 VALUES ($1, $2, now() + make_interval(mins => $3))`,
                [user.id, hashToken(token), config.passwordResetMinutes]
            );
        });

        const resetUrl = `${config.appUrl}/reset-password?token=${token}`;

        // Not awaited: waiting on the email provider would make "account exists"
        // responses measurably slower than "no account" ones.
        email.sendPasswordResetEmail(user.email, resetUrl).catch((error) => {
            console.error("[email] failed to send password reset:", error.message);
        });
    }

    res.json({
        message: "If an account exists for that email, we've sent a link to reset the password.",
    });
});

router.post("/reset-password", rateLimits.passwordReset, async (req, res) => {
    const { token, password } = validate(schemas.resetPassword, req.body);
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

    const user = await db.withTransaction(async (client) => {
        // Claim the token atomically so it can only ever be used once.
        const claimed = await client.query(
            `UPDATE password_reset_tokens
             SET used_at = now()
             WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
             RETURNING user_id`,
            [hashToken(token)]
        );

        if (claimed.rows.length === 0) {
            throw new HttpError(400, "This reset link is invalid or has expired. Please request a new one.");
        }

        const userId = claimed.rows[0].user_id;

        // token_version + 1 signs out every device that had the old password.
        const updated = await client.query(
            `UPDATE users
             SET password_hash = $1, token_version = token_version + 1, updated_at = now()
             WHERE id = $2
             RETURNING ${USER_COLUMNS}`,
            [passwordHash, userId]
        );

        await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1", [userId]);

        return updated.rows[0];
    });

    startSession(res, user);
    res.json({ user: publicUser(user) });
});

module.exports = router;
