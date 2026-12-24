const express = require("express");
const bcrypt = require("bcryptjs");
const config = require("../config");
const db = require("../db");
const { HttpError } = require("../errors");
const { requireAuth } = require("../middleware");
const { startSession, endSession, publicUser } = require("../session");
const { schemas, validate } = require("../validation");

const router = express.Router();

router.use(requireAuth);

router.patch("/me", async (req, res) => {
    const { name, currency, theme, accent, festive } = validate(schemas.updateProfile, req.body);

    // COALESCE keeps the current value for any field that wasn't sent.
    const { rows } = await db.query(
        `UPDATE users
         SET name = COALESCE($1, name),
             currency = COALESCE($2, currency),
             theme = COALESCE($3, theme),
             accent = COALESCE($4, accent),
             festive = COALESCE($5, festive),
             updated_at = now()
         WHERE id = $6
         RETURNING id, name, email, currency, theme, accent, festive, created_at`,
        [name ?? null, currency ?? null, theme ?? null, accent ?? null, festive ?? null, req.user.id]
    );

    res.json({ user: publicUser(rows[0]) });
});

router.post("/me/password", async (req, res) => {
    const { currentPassword, newPassword } = validate(schemas.changePassword, req.body);

    if (!(await bcrypt.compare(currentPassword, req.user.password_hash))) {
        throw new HttpError(400, "Current password is incorrect", {
            currentPassword: "Current password is incorrect",
        });
    }

    const passwordHash = await bcrypt.hash(newPassword, config.bcryptRounds);

    const { rows } = await db.query(
        `UPDATE users
         SET password_hash = $1, token_version = token_version + 1, updated_at = now()
         WHERE id = $2
         RETURNING id, token_version`,
        [passwordHash, req.user.id]
    );

    // Other devices are now signed out; give this one a fresh cookie.
    startSession(res, rows[0]);
    res.json({ message: "Password updated. Other devices have been signed out." });
});

router.delete("/me", async (req, res) => {
    const { password } = validate(schemas.deleteAccount, req.body);

    if (!(await bcrypt.compare(password, req.user.password_hash))) {
        throw new HttpError(400, "Password is incorrect", { password: "Password is incorrect" });
    }

    // ON DELETE CASCADE removes the user's expenses and reset tokens too.
    await db.query("DELETE FROM users WHERE id = $1", [req.user.id]);

    endSession(res);
    res.status(204).end();
});

module.exports = router;
