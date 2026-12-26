// Spins up a throwaway in-memory Postgres (PGlite) for each test file, so tests
// never touch your real Neon database.
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.DB_SSL = "false";
process.env.APP_URL = "http://app.test";
process.env.GEMINI_API_KEY = "test-key";
process.env.DEEPGRAM_API_KEY = "test-key";
// Safety net: never let tests fall back to the real database in backend/.env.
// (dotenv doesn't overwrite a variable that's already set.) startTestApp()
// replaces this with the throwaway test database before the app connects.
process.env.DATABASE_URL = "postgresql://tests-must-not-use-a-real-database@127.0.0.1:9/none";

async function startTestApp() {
    const { PGlite } = await import("@electric-sql/pglite");
    const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");

    const pglite = await PGlite.create();
    const socketServer = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port: 0 });
    await socketServer.start();

    process.env.DATABASE_URL = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres`;

    // Required only now, so they pick up DATABASE_URL above.
    const { pool } = require("../src/db");
    const { runMigrations } = require("../scripts/migrate");
    const { createApp } = require("../src/app");
    const email = require("../src/email");

    await runMigrations(pool, { log() {} });

    const sentEmails = [];
    email.setTransport(async (message) => sentEmails.push(message));

    return {
        app: createApp(),
        pool,
        sentEmails,
        async stop() {
            await pool.end();
            await socketServer.stop();
            await pglite.close();
        },
    };
}

// A browser-like client: remembers cookies and sends the CSRF header.
function client(app) {
    const agent = request.agent(app);

    const withBody = (method) => (url, body) => {
        const req = agent[method](url).set("X-Requested-With", "fetch");
        return body === undefined ? req : req.send(body);
    };

    return {
        get: (url) => agent.get(url),
        post: withBody("post"),
        put: withBody("put"),
        patch: withBody("patch"),
        delete: withBody("delete"),
    };
}

async function signUp(app, { name = "Test User", email, password = "password123" }) {
    const browser = client(app);
    const res = await browser.post("/api/auth/signup", { name, email, password });

    if (res.status !== 201) {
        throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
    }

    return { browser, user: res.body.user };
}

const sampleExpense = {
    amount: "249.50",
    category: "Food",
    description: "Lunch",
    expense_date: "2026-12-01",
};

module.exports = { startTestApp, client, signUp, sampleExpense, request };
