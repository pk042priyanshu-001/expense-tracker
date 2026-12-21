const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const { startTestApp, client, signUp, sampleExpense, request } = require("./helpers");

let ctx;

before(async () => {
    ctx = await startTestApp();
});

after(async () => {
    await ctx.stop();
});

describe("auth", () => {
    test("signup signs you in, logout signs you out", async () => {
        const { browser, user } = await signUp(ctx.app, { name: "Asha", email: "Asha@Example.com" });

        assert.equal(user.email, "asha@example.com", "email is stored lowercase");
        assert.equal(user.currency, "INR");
        assert.equal(user.password_hash, undefined, "password hash is never sent");

        const me = await browser.get("/api/auth/me");
        assert.equal(me.status, 200);
        assert.equal(me.body.user.name, "Asha");

        assert.equal((await browser.post("/api/auth/logout")).status, 204);
        assert.equal((await browser.get("/api/auth/me")).status, 401);
    });

    test("session cookie is httpOnly", async () => {
        const res = await client(ctx.app).post("/api/auth/signup", {
            name: "Cookie",
            email: "cookie@example.com",
            password: "password123",
        });

        const cookie = res.headers["set-cookie"].join(";");
        assert.match(cookie, /expensely_session=/);
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Lax/i);
    });

    test("duplicate email (any case) is rejected", async () => {
        await signUp(ctx.app, { email: "dupe@example.com" });

        const res = await client(ctx.app).post("/api/auth/signup", {
            name: "Again",
            email: "DUPE@example.com",
            password: "password123",
        });

        assert.equal(res.status, 409);
    });

    test("signup validates input", async () => {
        const res = await client(ctx.app).post("/api/auth/signup", {
            name: "",
            email: "not-an-email",
            password: "short",
        });

        assert.equal(res.status, 400);
        assert.ok(res.body.details.name);
        assert.ok(res.body.details.email);
        assert.ok(res.body.details.password);
    });

    test("login works with the right password only", async () => {
        await signUp(ctx.app, { email: "login@example.com", password: "correct-horse" });

        const wrong = await client(ctx.app).post("/api/auth/login", {
            email: "login@example.com",
            password: "wrong-password",
        });
        assert.equal(wrong.status, 401);

        const unknown = await client(ctx.app).post("/api/auth/login", {
            email: "nobody@example.com",
            password: "whatever1",
        });
        assert.equal(unknown.status, 401);
        assert.equal(unknown.body.error, wrong.body.error, "same message: no account enumeration");

        const browser = client(ctx.app);
        const right = await browser.post("/api/auth/login", {
            email: " LOGIN@example.com ",
            password: "correct-horse",
        });
        assert.equal(right.status, 200);
        assert.equal((await browser.get("/api/auth/me")).status, 200);
    });

    test("a forged or garbage cookie is rejected", async () => {
        const res = await request(ctx.app)
            .get("/api/auth/me")
            .set("Cookie", "expensely_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.");

        assert.equal(res.status, 401);
    });
});

describe("CSRF protection", () => {
    test("state-changing requests without the custom header are blocked", async () => {
        const res = await request(ctx.app)
            .post("/api/auth/login")
            .send({ email: "a@example.com", password: "x" });

        assert.equal(res.status, 403);
    });
});

describe("expenses", () => {
    test("require sign in", async () => {
        assert.equal((await request(ctx.app).get("/api/expenses")).status, 401);
    });

    test("full create / read / update / delete", async () => {
        const { browser } = await signUp(ctx.app, { email: "crud@example.com" });

        const created = await browser.post("/api/expenses", sampleExpense);
        assert.equal(created.status, 201);
        assert.equal(created.body.amount, "249.50");
        assert.equal(created.body.expense_date, "2026-12-01", "DATE comes back without timezone shift");

        const list = await browser.get("/api/expenses");
        assert.equal(list.body.length, 1);

        const updated = await browser.put(`/api/expenses/${created.body.id}`, {
            ...sampleExpense,
            amount: 300,
            description: "Dinner",
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.description, "Dinner");
        assert.equal(Number(updated.body.amount), 300);

        assert.equal((await browser.delete(`/api/expenses/${created.body.id}`)).status, 204);
        assert.equal((await browser.get("/api/expenses")).body.length, 0);
    });

    test("users can never see or change each other's expenses", async () => {
        const alice = await signUp(ctx.app, { email: "alice@example.com" });
        const bob = await signUp(ctx.app, { email: "bob@example.com" });

        const aliceExpense = (await alice.browser.post("/api/expenses", sampleExpense)).body;

        assert.deepEqual((await bob.browser.get("/api/expenses")).body, []);
        assert.equal(
            (await bob.browser.put(`/api/expenses/${aliceExpense.id}`, sampleExpense)).status,
            404
        );
        assert.equal((await bob.browser.delete(`/api/expenses/${aliceExpense.id}`)).status, 404);

        assert.equal((await alice.browser.get("/api/expenses")).body.length, 1, "still there");
    });

    test("rejects invalid expenses", async () => {
        const { browser } = await signUp(ctx.app, { email: "invalid@example.com" });

        const cases = [
            { amount: -5 },
            { amount: "0" },
            { amount: "12.345" },
            { amount: "abc" },
            { category: "Bribes" },
            { description: "   " },
            { description: "x".repeat(201) },
            { expense_date: "2026-02-30" },
            { expense_date: "yesterday" },
        ];

        for (const override of cases) {
            const res = await browser.post("/api/expenses", { ...sampleExpense, ...override });
            assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(override)}`);
        }

        assert.equal((await browser.put("/api/expenses/not-a-number", sampleExpense)).status, 400);
    });
});

describe("account settings", () => {
    test("update name and currency", async () => {
        const { browser } = await signUp(ctx.app, { email: "profile@example.com" });

        const res = await browser.patch("/api/users/me", { name: "New Name", currency: "USD" });
        assert.equal(res.status, 200);
        assert.equal(res.body.user.name, "New Name");
        assert.equal(res.body.user.currency, "USD");

        assert.equal((await browser.patch("/api/users/me", { currency: "XYZ" })).status, 400);
        assert.equal((await browser.get("/api/auth/me")).body.user.currency, "USD");
    });

    test("changing password signs out other devices but not this one", async () => {
        const { browser: laptop } = await signUp(ctx.app, {
            email: "devices@example.com",
            password: "old-password",
        });

        const phone = client(ctx.app);
        await phone.post("/api/auth/login", { email: "devices@example.com", password: "old-password" });
        assert.equal((await phone.get("/api/auth/me")).status, 200);

        const wrong = await laptop.post("/api/users/me/password", {
            currentPassword: "not-it",
            newPassword: "new-password",
        });
        assert.equal(wrong.status, 400);

        const ok = await laptop.post("/api/users/me/password", {
            currentPassword: "old-password",
            newPassword: "new-password",
        });
        assert.equal(ok.status, 200);

        assert.equal((await laptop.get("/api/auth/me")).status, 200, "this device stays signed in");
        assert.equal((await phone.get("/api/auth/me")).status, 401, "other device is signed out");

        const relogin = await client(ctx.app).post("/api/auth/login", {
            email: "devices@example.com",
            password: "new-password",
        });
        assert.equal(relogin.status, 200);
    });

    test("delete account removes the user and their expenses", async () => {
        const { browser, user } = await signUp(ctx.app, { email: "leaving@example.com" });
        await browser.post("/api/expenses", sampleExpense);

        assert.equal((await browser.delete("/api/users/me", { password: "wrong" })).status, 400);
        assert.equal((await browser.delete("/api/users/me", { password: "password123" })).status, 204);

        assert.equal((await browser.get("/api/auth/me")).status, 401);

        const leftovers = await ctx.pool.query("SELECT count(*)::int AS n FROM expenses WHERE user_id = $1", [
            user.id,
        ]);
        assert.equal(leftovers.rows[0].n, 0);
    });
});

describe("password reset", () => {
    function lastResetToken() {
        const message = ctx.sentEmails.at(-1);
        return message.text.match(/token=([a-f0-9]{64})/)[1];
    }

    test("full flow: request, reset, old password stops working", async () => {
        const { browser: oldSession } = await signUp(ctx.app, {
            email: "forgetful@example.com",
            password: "forgotten-pw",
        });

        const res = await client(ctx.app).post("/api/auth/forgot-password", {
            email: "Forgetful@example.com",
        });
        assert.equal(res.status, 200);

        // The email is sent without awaiting; give it a tick.
        await new Promise((resolve) => setImmediate(resolve));

        const message = ctx.sentEmails.at(-1);
        assert.equal(message.to, "forgetful@example.com");
        assert.match(message.text, /http:\/\/app\.test\/reset-password\?token=/);

        const token = lastResetToken();
        const browser = client(ctx.app);
        const reset = await browser.post("/api/auth/reset-password", { token, password: "brand-new-pw" });
        assert.equal(reset.status, 200);
        assert.equal((await browser.get("/api/auth/me")).status, 200, "signed in after reset");

        assert.equal((await oldSession.get("/api/auth/me")).status, 401, "old sessions signed out");

        const reuse = await client(ctx.app).post("/api/auth/reset-password", {
            token,
            password: "another-pw-1",
        });
        assert.equal(reuse.status, 400, "a reset link works only once");

        const oldLogin = await client(ctx.app).post("/api/auth/login", {
            email: "forgetful@example.com",
            password: "forgotten-pw",
        });
        assert.equal(oldLogin.status, 401);
    });

    test("unknown email gets the same answer and no email is sent", async () => {
        const before = ctx.sentEmails.length;

        const res = await client(ctx.app).post("/api/auth/forgot-password", {
            email: "ghost@example.com",
        });

        assert.equal(res.status, 200);
        assert.match(res.body.message, /If an account exists/);
        assert.equal(ctx.sentEmails.length, before);
    });

    test("expired tokens are rejected", async () => {
        await signUp(ctx.app, { email: "slow@example.com" });
        await client(ctx.app).post("/api/auth/forgot-password", { email: "slow@example.com" });
        await new Promise((resolve) => setImmediate(resolve));

        const token = lastResetToken();
        await ctx.pool.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'");

        const res = await client(ctx.app).post("/api/auth/reset-password", {
            token,
            password: "too-late-pw",
        });
        assert.equal(res.status, 400);
    });
});

describe("misc", () => {
    test("health check reports the database is reachable", async () => {
        const res = await request(ctx.app).get("/api/health");
        assert.equal(res.status, 200);
        assert.equal(res.body.status, "ok");
    });

    test("unknown routes return JSON 404", async () => {
        const res = await request(ctx.app).get("/api/nope");
        assert.equal(res.status, 404);
        assert.equal(res.body.error, "Not found");
    });

    test("malformed JSON returns 400, not 500", async () => {
        const res = await request(ctx.app)
            .post("/api/auth/login")
            .set("X-Requested-With", "fetch")
            .set("Content-Type", "application/json")
            .send("{bad json");

        assert.equal(res.status, 400);
    });
});

describe("incomes", () => {
    const sampleIncome = {
        amount: "60000",
        category: "Salary",
        description: "December salary",
        income_date: "2026-12-01",
    };

    test("require sign in", async () => {
        assert.equal((await request(ctx.app).get("/api/incomes")).status, 401);
    });

    test("full create / read / update / delete", async () => {
        const { browser } = await signUp(ctx.app, { email: "earner@example.com" });

        const created = await browser.post("/api/incomes", sampleIncome);
        assert.equal(created.status, 201);
        assert.equal(created.body.income_date, "2026-12-01");
        assert.equal(Number(created.body.amount), 60000);

        const updated = await browser.put(`/api/incomes/${created.body.id}`, {
            ...sampleIncome,
            category: "Freelance",
            amount: "8000.50",
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.category, "Freelance");
        assert.equal(updated.body.amount, "8000.50");

        assert.equal((await browser.get("/api/incomes")).body.length, 1);
        assert.equal((await browser.get("/api/expenses")).body.length, 0, "income is not an expense");

        assert.equal((await browser.delete(`/api/incomes/${created.body.id}`)).status, 204);
        assert.equal((await browser.get("/api/incomes")).body.length, 0);
    });

    test("description is optional for income", async () => {
        const { browser } = await signUp(ctx.app, { email: "nodesc@example.com" });

        const withoutDescription = await browser.post("/api/incomes", {
            amount: 500,
            category: "Gift",
            income_date: "2026-12-10",
        });
        assert.equal(withoutDescription.status, 201);
        assert.equal(withoutDescription.body.description, null);

        const blank = await browser.post("/api/incomes", { ...sampleIncome, description: "   " });
        assert.equal(blank.status, 201);
        assert.equal(blank.body.description, null);
    });

    test("users can never see or change each other's income", async () => {
        const owner = await signUp(ctx.app, { email: "rich@example.com" });
        const other = await signUp(ctx.app, { email: "curious@example.com" });

        const income = (await owner.browser.post("/api/incomes", sampleIncome)).body;

        assert.deepEqual((await other.browser.get("/api/incomes")).body, []);
        assert.equal((await other.browser.put(`/api/incomes/${income.id}`, sampleIncome)).status, 404);
        assert.equal((await other.browser.delete(`/api/incomes/${income.id}`)).status, 404);
        assert.equal((await owner.browser.get("/api/incomes")).body.length, 1);
    });

    test("rejects invalid income", async () => {
        const { browser } = await signUp(ctx.app, { email: "badincome@example.com" });

        for (const override of [
            { amount: 0 },
            { amount: "1.234" },
            { category: "Food" },
            { category: "Lottery" },
            { income_date: "2026-13-01" },
            { description: "x".repeat(201) },
        ]) {
            const res = await browser.post("/api/incomes", { ...sampleIncome, ...override });
            assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(override)}`);
        }
    });

    test("deleting the account deletes its income", async () => {
        const { browser, user } = await signUp(ctx.app, { email: "gone@example.com" });
        await browser.post("/api/incomes", sampleIncome);
        await browser.delete("/api/users/me", { password: "password123" });

        const left = await ctx.pool.query("SELECT count(*)::int AS n FROM incomes WHERE user_id = $1", [user.id]);
        assert.equal(left.rows[0].n, 0);
    });
});
