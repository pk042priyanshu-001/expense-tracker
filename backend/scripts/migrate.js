// Applies every .sql file in /migrations that hasn't been applied yet, in
// filename order, and records it in the schema_migrations table.
// Usage: npm run migrate
const fs = require("fs");
const path = require("path");

const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");

async function runMigrations(pool, { log = console.log } = {}) {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            name TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    `);

    const { rows } = await pool.query("SELECT name FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.name));

    const files = fs
        .readdirSync(MIGRATIONS_DIR)
        .filter((file) => file.endsWith(".sql"))
        .sort();

    for (const file of files) {
        if (applied.has(file)) {
            continue;
        }

        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
        const client = await pool.connect();

        try {
            await client.query("BEGIN");
            await client.query(sql);
            await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
            await client.query("COMMIT");
            log(`applied ${file}`);
        } catch (error) {
            await client.query("ROLLBACK");
            throw new Error(`Migration ${file} failed: ${error.message}`);
        } finally {
            client.release();
        }
    }

    log("database is up to date");
}

if (require.main === module) {
    const { pool } = require("../src/db");

    runMigrations(pool)
        .catch((error) => {
            console.error(error.message);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = { runMigrations };
