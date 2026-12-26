const { test, before, after, beforeEach, describe } = require("node:test");
const assert = require("node:assert/strict");
const { startTestApp, signUp, request } = require("./helpers");
const { computeInsights, niceCeil } = require("../src/insights/facts");
// Loaded inside the tests: it pulls in the app's settings, which must only be
// read after startTestApp() has pointed them at the throwaway database.
const acceptable = (...args) => require("../src/insights/writer").acceptable(...args);

const TODAY = "2026-12-22"; // a Tuesday

// ---------- a realistic few months of data ----------

function* days(from, to) {
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
        yield d.toISOString().slice(0, 10);
    }
}

const isWeekend = (iso) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

function sampleData() {
    const expenses = [];
    const incomes = [];
    const e = (date, amount, category, description) => expenses.push({ date, amount: String(amount), category, description });

    for (const month of ["2026-09", "2026-10", "2026-11", "2026-12"]) {
        e(`${month}-01`, 15000, "Bills", "Flat rent");
        incomes.push({ date: `${month}-01`, amount: "60000", category: "Salary", description: "Salary" });
        if (month !== "2026-12") e(`${month}-24`, 649, "Entertainment", "Netflix"); // December's not added yet
        e(`${month}-10`, 299, "Bills", "Jio recharge");
    }

    for (const date of days("2026-09-01", TODAY)) {
        if (isWeekend(date)) {
            e(date, 900, "Food", "Swiggy dinner");
            e(date, 600, "Entertainment", "Movie and snacks");
        } else {
            e(date, 120, "Food", "Canteen lunch");
            e(date, 60, "Travel", "Auto");
        }
        // December: a lot more eating out.
        if (date >= "2026-12-01") e(date, 400, "Food", `Cafe ${date.slice(-2)}`);
    }

    return { expenses, incomes };
}

describe("insight calculations", () => {
    test("new users get a 'warming up' card instead of guesses", () => {
        const result = computeInsights({
            expenses: [{ date: "2026-12-20", amount: "100", category: "Food", description: "Tea" }],
            incomes: [],
            today: TODAY,
        });

        assert.equal(result.enoughData, false);
        assert.equal(result.cards[0].id, "getting_started");
        assert.match(result.cards[0].body, /1 added so far/);
    });

    test("finds the patterns in a few months of spending", () => {
        const { expenses, incomes } = sampleData();
        const result = computeInsights({ expenses, incomes, today: TODAY, currency: "INR" });
        const byId = Object.fromEntries(result.cards.map((c) => [c.id, c]));

        assert.equal(result.enoughData, true);
        assert.ok(result.cards.length <= 5);

        // Netflix is due on the 24th and hasn't been added in December.
        assert.ok(byId.recurring_due, `cards: ${Object.keys(byId)}`);
        assert.equal(byId.recurring_due.numbers.amount, "₹649");
        assert.equal(byId.recurring_due.numbers.day, "24th");

        // Extra cafe visits push this month above the usual pace.
        assert.ok(byId.month_pace);
        assert.equal(byId.month_pace.tone, "warning");

        // November: 60,000 in; spending well under that.
        assert.ok(byId.savings);
        assert.match(byId.savings.title, /You saved \d+% of your income in November/);
    });

    test("spots weekend-heavy spending, eating out and regular payments", () => {
        const { expenses, incomes } = sampleData();
        const result = computeInsights({ expenses, incomes, today: TODAY });
        const all = [...result.cards.map((c) => c.id), ...result.tips.map((t) => t.id)];

        assert.ok(all.includes("weekend") || all.includes("tip_weekend_budget"), all.join(","));
    });

    test("category jump is measured against the same point in past months", () => {
        const { expenses, incomes } = sampleData();
        // Drop the rent and salary noise: only look at Food.
        const food = expenses.filter((e) => e.category === "Food");
        const result = computeInsights({ expenses: food, incomes, today: TODAY });
        const card = result.cards.find((c) => c.id === "category_up");

        assert.ok(card, result.cards.map((c) => c.id).join(","));
        assert.equal(card.numbers.category, "Food");
        assert.equal(card.tone, "warning");
    });

    test("amounts use the user's currency", () => {
        const { expenses, incomes } = sampleData();
        const result = computeInsights({ expenses, incomes, today: TODAY, currency: "USD" });
        const text = JSON.stringify(result);

        assert.match(text, /\$15,000|\$649/);
        assert.doesNotMatch(text, /₹/);
    });

    test("tips stay general and never name investments", () => {
        const { expenses, incomes } = sampleData();
        const { tips } = computeInsights({ expenses, incomes, today: TODAY });

        assert.ok(tips.length >= 1 && tips.length <= 3);
        for (const tip of tips) {
            assert.doesNotMatch(`${tip.title} ${tip.body}`, /stock|mutual fund|crypto|SIP|returns/i);
        }
    });

    test("future-dated entries are ignored", () => {
        const result = computeInsights({
            expenses: [{ date: "2027-01-05", amount: "99999", category: "Food", description: "x" }],
            incomes: [],
            today: TODAY,
        });
        assert.match(result.cards[0].body, /0 added so far/);
    });

    test("thresholds round to friendly numbers", () => {
        assert.equal(niceCeil(37), 50);
        assert.equal(niceCeil(180), 200);
        assert.equal(niceCeil(120), 150);
        assert.equal(niceCeil(1200), 1500);
    });
});

describe("AI rewording safety check", () => {
    const original = {
        title: "Food is up 40% this month",
        body: "₹6,200 on Food so far, compared with about ₹4,400 by this time usually.",
        numbers: { category: "Food", spent: "₹6,200", usual: "₹4,400", change: "40%" },
    };

    test("accepts new words with the same numbers", () => {
        assert.ok(acceptable(original, { title: "Food spending jumped 40%", body: "You're at ₹6,200 already; normally it's ₹4,400 by now." }, { allowSmall: false }));
    });

    test("rejects a rewrite that changes or invents a number", () => {
        assert.ok(!acceptable(original, { title: "Food is up 45%", body: "₹6,200 versus ₹4,400." }, { allowSmall: false }));
        assert.ok(!acceptable(original, { title: "Food is up 40%", body: "That's ₹1,800 extra." }, { allowSmall: false }));
    });

    test("rejects empty or overly long text", () => {
        assert.ok(!acceptable(original, { title: "", body: "x" }, { allowSmall: false }));
        assert.ok(!acceptable(original, { title: "ok", body: "y".repeat(400) }, { allowSmall: false }));
        assert.ok(!acceptable(original, null, { allowSmall: false }));
    });

    test("tips may use small counts like '3 to 6 months'", () => {
        const tip = { title: "Build an emergency fund", body: "About ₹90,000 to ₹1,80,000.", numbers: { low: "₹90,000", high: "₹1,80,000" } };
        assert.ok(acceptable(tip, { title: "Keep a safety net", body: "Set aside 3 to 6 months of costs: ₹90,000 to ₹1,80,000." }, { allowSmall: true }));
    });
});

// ---------- the API ----------

let ctx;
let browser;
let userId;
let geminiCalls;
let geminiAnswer;

before(async () => {
    ctx = await startTestApp();

    const gemini = require("../src/gemini");
    gemini.setTransport(async (model, body) => {
        geminiCalls.push(body);
        const answer = typeof geminiAnswer === "function" ? geminiAnswer(body) : geminiAnswer;
        if (answer instanceof Error) throw answer;
        return answer;
    });

    const signed = await signUp(ctx.app, { email: "insights@example.com" });
    browser = signed.browser;
    userId = signed.user.id;

    // Load the sample months straight into the database, in one statement per table.
    const { expenses, incomes } = sampleData();
    const load = (table, dateColumn, rows) =>
        ctx.pool.query(
            `INSERT INTO ${table} (user_id, amount, category, description, ${dateColumn})
             SELECT $1, * FROM unnest($2::numeric[], $3::text[], $4::text[], $5::date[])`,
            [userId, rows.map((r) => r.amount), rows.map((r) => r.category), rows.map((r) => r.description), rows.map((r) => r.date)]
        );
    await load("expenses", "expense_date", expenses);
    await load("incomes", "income_date", incomes);
});

after(async () => {
    await ctx.stop();
});

// Rewrites every card/tip it is sent, keeping the numbers (like a well-behaved AI).
function politeAi(body) {
    const prompt = body.contents[0].parts[0].text;
    const parse = (label) => JSON.parse(prompt.split(`${label}:\n`)[1].split("\n")[0]);
    const reword = (item) => ({ id: item.id, title: `Heads up: ${item.title}`, body: item.body });
    const answer = { cards: parse("Cards").map(reword), tips: parse("Tips").map(reword) };
    return { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] };
}

// Fetches insights, then again until the background rewording has finished.
async function settledInsights(who, today) {
    let res = await who.get(`/api/insights?today=${today}`);

    for (let i = 0; res.body.aiPending && i < 50; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        res = await who.get(`/api/insights?today=${today}`);
    }

    assert.equal(res.body.aiPending, false, "the AI round finished");
    return res;
}

let dayCounter = 0;
// Each test uses a different "today" so the server's cache doesn't carry over.
const freshDay = () => `2026-12-${String(10 + dayCounter++).padStart(2, "0")}`;

beforeEach(() => {
    geminiCalls = [];
    geminiAnswer = politeAi;
});

describe("GET /api/insights", () => {
    test("requires sign in and a date", async () => {
        assert.equal((await request(ctx.app).get(`/api/insights?today=${TODAY}`)).status, 401);
        assert.equal((await browser.get("/api/insights")).status, 400);
        assert.equal((await browser.get("/api/insights?today=22-12-2026")).status, 400);
    });

    test("returns AI-worded cards and tips, then serves repeats from memory", async () => {
        const today = freshDay();
        const first = await settledInsights(browser, today);

        assert.equal(first.status, 200);
        assert.equal(first.body.aiWritten, true);
        assert.ok(first.body.cards.length > 0);
        assert.ok(first.body.cards.every((c) => c.title.startsWith("Heads up: ")));
        assert.ok(first.body.tips.every((t) => t.title.startsWith("Heads up: ")));
        assert.equal(geminiCalls.length, 1);

        // The prompt carries the voice and the safety rules.
        const prompt = geminiCalls[0].contents[0].parts[0].text;
        assert.match(prompt, /Today's voice:/);
        assert.match(prompt, /never name or recommend specific stocks/);

        const again = await browser.get(`/api/insights?today=${today}`);
        assert.deepEqual(again.body, first.body);
        assert.equal(geminiCalls.length, 1, "no second AI call for the same numbers");
    });

    test("never waits for the AI: the built-in wording comes straight back", async () => {
        let finishAi;
        geminiAnswer = (body) => new Promise((resolve) => (finishAi = () => resolve(politeAi(body))));

        const quick = await signUpWithData("quick@example.com");
        const first = await quick.get(`/api/insights?today=${TODAY}`);

        assert.equal(first.status, 200);
        assert.equal(first.body.aiPending, true);
        assert.equal(first.body.aiWritten, false);
        assert.ok(first.body.cards.length >= 3);

        await quick.get(`/api/insights?today=${TODAY}`);
        assert.equal(geminiCalls.length, 1, "asking again doesn't start a second AI round");

        finishAi();
        const later = await settledInsights(quick, TODAY);
        assert.equal(later.body.aiWritten, true);
        assert.deepEqual(
            later.body.cards.map((c) => c.id),
            first.body.cards.map((c) => c.id),
            "same cards in the same order, only the words change"
        );
    });

    test("between AI rounds, unchanged cards keep their AI wording", async () => {
        const fresh = await signUpWithData("between@example.com");

        const first = await settledInsights(fresh, TODAY);
        assert.equal(first.body.aiWritten, true);
        const calls = geminiCalls.length;

        // A new expense today changes this month's numbers but not, say, November's savings.
        await fresh.post("/api/expenses", { amount: "5000", category: "Shopping", description: "Shoes", expense_date: TODAY });
        const second = await fresh.get(`/api/insights?today=${TODAY}`);

        assert.equal(geminiCalls.length, calls, "no new AI call inside the 10-minute pause");
        const savings = second.body.cards.find((c) => c.id === "savings");
        assert.ok(savings.title.startsWith("Heads up: "), "unchanged card keeps the AI wording");
        const pace = second.body.cards.find((c) => c.id === "month_pace");
        assert.ok(pace && !pace.title.startsWith("Heads up: "), "changed card uses fresh built-in wording");
    });

    test("keeps the original wording when the AI invents a number", async () => {
        // A new user, so the 10-minute pause from the previous test doesn't apply.
        geminiAnswer = (body) => {
            const good = politeAi(body);
            const answer = JSON.parse(good.candidates[0].content.parts[0].text);
            answer.cards = answer.cards.map((c) => ({ ...c, body: `${c.body} That's 987654 more.` }));
            return { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] };
        };

        const liar = await signUpWithData("liar@example.com");
        const res = await settledInsights(liar, TODAY);
        assert.equal(res.status, 200);
        assert.equal(geminiCalls.length, 1, "the AI was asked");
        assert.ok(res.body.cards.every((c) => !c.body.includes("987654")));
    });

    test("a busy AI still gives insights, and doesn't slow every visit", async () => {
        const gemini = require("../src/gemini");
        geminiAnswer = new gemini.GeminiError(503, "high demand");

        const browser2 = await signUpWithData("busy@example.com");
        const first = await settledInsights(browser2, TODAY);

        assert.equal(first.status, 200);
        assert.equal(first.body.aiWritten, false);
        assert.ok(first.body.cards.length >= 3, "built-in wording still shows every insight");
        const callsAfterFirst = geminiCalls.length;
        assert.ok(callsAfterFirst >= 1);

        await browser2.get(`/api/insights?today=${TODAY}`);
        assert.equal(geminiCalls.length, callsAfterFirst, "waits before asking the AI again");
    });

    test("only sees your own spending, and skips the AI until there's enough data", async () => {
        const res = await signUpAndFetch("someone-else@example.com");
        assert.equal(res.body.enoughData, false);
        assert.match(res.body.cards[0].body, /0 added so far/);
        assert.equal(geminiCalls.length, 0);
    });

    test("works with no Gemini key at all", async () => {
        const config = require("../src/config");
        const saved = config.gemini.apiKey;
        config.gemini.apiKey = undefined;

        try {
            const nokey = await signUpWithData("nokey@example.com");
            const res = await nokey.get(`/api/insights?today=${TODAY}`);
            assert.equal(res.status, 200);
            assert.equal(res.body.aiWritten, false);
            assert.equal(geminiCalls.length, 0);
        } finally {
            config.gemini.apiKey = saved;
        }
    });
});

async function signUpAndFetch(email) {
    const { browser: other } = await signUp(ctx.app, { email });
    return other.get(`/api/insights?today=${TODAY}`);
}

// A new account with the sample months already in it.
async function signUpWithData(email) {
    const signed = await signUp(ctx.app, { email });
    const { expenses, incomes } = sampleData();
    const load = (table, dateColumn, rows) =>
        ctx.pool.query(
            `INSERT INTO ${table} (user_id, amount, category, description, ${dateColumn})
             SELECT $1, * FROM unnest($2::numeric[], $3::text[], $4::text[], $5::date[])`,
            [signed.user.id, rows.map((r) => r.amount), rows.map((r) => r.category), rows.map((r) => r.description), rows.map((r) => r.date)]
        );
    await load("expenses", "expense_date", expenses);
    await load("incomes", "income_date", incomes);
    return signed.browser;
}
