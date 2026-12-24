const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const { startTestApp, signUp } = require("./helpers");

let ctx;
let browser;

before(async () => {
    ctx = await startTestApp();
    ({ browser } = await signUp(ctx.app, { email: "looks@example.com" }));
});

after(async () => {
    await ctx.stop();
});

describe("appearance settings", () => {
    test("new accounts follow the device, purple accent, festive on", async () => {
        const { body } = await browser.get("/api/auth/me");
        assert.equal(body.user.theme, "system");
        assert.equal(body.user.accent, "purple");
        assert.equal(body.user.festive, true);
    });

    test("can be changed and are remembered", async () => {
        const res = await browser.patch("/api/users/me", { theme: "dark", accent: "teal", festive: false });
        assert.equal(res.status, 200);
        assert.equal(res.body.user.theme, "dark");
        assert.equal(res.body.user.accent, "teal");
        assert.equal(res.body.user.festive, false);

        const { body } = await browser.get("/api/auth/me");
        assert.deepEqual([body.user.theme, body.user.accent, body.user.festive], ["dark", "teal", false]);
    });

    test("changing one setting leaves the others alone", async () => {
        await browser.patch("/api/users/me", { accent: "orange" });
        const { body } = await browser.get("/api/auth/me");
        assert.deepEqual([body.user.theme, body.user.accent, body.user.festive, body.user.currency], ["dark", "orange", false, "INR"]);
    });

    test("rejects unknown values", async () => {
        assert.equal((await browser.patch("/api/users/me", { theme: "neon" })).status, 400);
        assert.equal((await browser.patch("/api/users/me", { accent: "#ff0000" })).status, 400);
        assert.equal((await browser.patch("/api/users/me", { festive: "yes" })).status, 400);
        assert.equal((await browser.patch("/api/users/me", {})).status, 400);
    });

    test("the database refuses bad values too", async () => {
        await assert.rejects(ctx.pool.query("UPDATE users SET theme = 'neon'"));
        await assert.rejects(ctx.pool.query("UPDATE users SET accent = 'gold'"));
    });

    test("the migration can run twice safely", async () => {
        const { runMigrations } = require("../scripts/migrate");
        const fs = require("fs");
        const sql = fs.readFileSync(require("path").join(__dirname, "../migrations/003_appearance.sql"), "utf8");
        await ctx.pool.query(sql);
        await runMigrations(ctx.pool, { log() {} });
    });
});
