// One-time step after the auth migration: gives every expense that has no
// owner (the ones created before accounts existed) to the account you name,
// then makes user_id required so no ownerless expense can ever exist again.
//
// Usage: npm run claim-expenses -- you@example.com
const { pool } = require("../src/db");

async function main() {
    const email = (process.argv[2] || "").trim().toLowerCase();

    if (!email) {
        throw new Error("Usage: npm run claim-expenses -- you@example.com");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const users = await client.query("SELECT id, name FROM users WHERE lower(email) = $1", [email]);

        if (users.rows.length === 0) {
            throw new Error(`No account found for ${email}. Sign up in the app first, then run this again.`);
        }

        const user = users.rows[0];

        const claimed = await client.query("UPDATE expenses SET user_id = $1 WHERE user_id IS NULL", [user.id]);
        await client.query("ALTER TABLE expenses ALTER COLUMN user_id SET NOT NULL");

        await client.query("COMMIT");

        console.log(`Moved ${claimed.rowCount} expense(s) to ${user.name} <${email}>.`);
        console.log("expenses.user_id is now required.");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

main()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
