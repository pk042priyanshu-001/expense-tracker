const { Pool, types } = require("pg");
const config = require("./config");

// Postgres DATE columns are plain calendar days (no time zone). By default `pg`
// turns them into JavaScript Date objects at local midnight, which can shift
// the day by one when converted to JSON. Return the raw "YYYY-MM-DD" string.
const DATE_OID = 1082;
types.setTypeParser(DATE_OID, (value) => value);

const { db } = config;

const pool = new Pool({
    ...(db.connectionString
        ? { connectionString: db.connectionString }
        : {
              host: db.host,
              port: db.port,
              database: db.database,
              user: db.user,
              password: db.password,
          }),
    ssl: db.ssl ? { rejectUnauthorized: true } : false,
    max: db.poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
});

// An idle connection dropping (e.g. Neon suspending) must not crash the server.
pool.on("error", (error) => {
    console.error("[db] idle client error:", error.message);
});

function query(text, params) {
    return pool.query(text, params);
}

// Runs `fn` inside BEGIN/COMMIT, rolling back if anything throws.
async function withTransaction(fn) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { pool, query, withTransaction };
