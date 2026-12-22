const { test, before, after, beforeEach, describe } = require("node:test");
const assert = require("node:assert/strict");
const { startTestApp, signUp, request } = require("./helpers");

let ctx;
let browser;
let geminiCalls;
let geminiAnswer; // what the fake Gemini replies with: a reply, an Error, or a function of the model
let gemini;

// A tiny valid-looking base64 "photo" (content doesn't matter: Gemini is faked).
const PHOTO = Buffer.alloc(300, 7).toString("base64");
const TODAY = "2026-12-21";

function fakeReply(fields) {
    return { candidates: [{ content: { parts: [{ text: JSON.stringify(fields) }] } }] };
}

before(async () => {
    ctx = await startTestApp();

    gemini = require("../src/gemini");
    gemini.setTransport(async (model, body) => {
        geminiCalls.push({ model, body });
        const answer = typeof geminiAnswer === "function" ? geminiAnswer(model) : geminiAnswer;
        if (answer instanceof Error) throw answer;
        return answer;
    });

    ({ browser } = await signUp(ctx.app, { email: "scanner@example.com" }));
});

beforeEach(() => {
    geminiCalls = [];
    geminiAnswer = fakeReply({
        readable: true,
        amount: 1240.5,
        date: "2026-12-20",
        description: "Big Bazaar groceries",
        category: "Food",
    });
});

after(async () => {
    await ctx.stop();
});

const firstModel = () => require("../src/config").gemini.models[0];

const scan = (body) =>
    browser.post("/api/scan", { kind: "expense", mimeType: "image/jpeg", image: PHOTO, today: TODAY, ...body });

describe("bill scanning", () => {
    test("requires sign in", async () => {
        assert.equal((await request(ctx.app).get("/api/scan/status")).status, 401);
    });

    test("status says whether scanning is available", async () => {
        const res = await browser.get("/api/scan/status");
        assert.equal(res.status, 200);
        assert.equal(res.body.enabled, true);
    });

    test("reads an expense bill into form fields", async () => {
        const res = await scan();

        assert.equal(res.status, 200);
        assert.deepEqual(res.body, {
            kind: "expense",
            amount: "1240.50",
            date: "2026-12-20",
            dateFound: true,
            description: "Big Bazaar groceries",
            category: "Food",
        });
    });

    test("sends the photo, our categories and a fixed JSON shape to Gemini", async () => {
        await scan({ kind: "income" });

        const { body } = geminiCalls[0];
        const parts = body.contents[0].parts;
        assert.equal(parts[0].inlineData.mimeType, "image/jpeg");
        assert.equal(parts[0].inlineData.data, PHOTO);
        assert.match(parts[1].text, /money the user RECEIVED/);
        assert.match(parts[1].text, /Today's date is 2026-12-21/);
        assert.equal(body.generationConfig.responseMimeType, "application/json");
        assert.deepEqual(body.generationConfig.responseSchema.properties.category.enum, [
            "Salary", "Freelance", "Business", "Investments", "Gift", "Refund", "Other",
        ]);
    });

    test("cleans up a messy AI answer instead of trusting it", async () => {
        geminiAnswer = fakeReply({
            readable: true,
            amount: 99.999,
            date: "2026-02-30", // not a real date
            description: "  Chai   and\n samosa  ",
            category: "Snacks", // not one of our categories
        });

        const res = await scan();

        assert.equal(res.status, 200);
        assert.equal(res.body.amount, "100.00");
        assert.equal(res.body.date, TODAY, "falls back to today");
        assert.equal(res.body.dateFound, false);
        assert.equal(res.body.description, "Chai and samosa");
        assert.equal(res.body.category, null, "user must pick the category");
    });

    test("future dates are not trusted", async () => {
        geminiAnswer = fakeReply({ readable: true, amount: 50, date: "2031-01-01", description: "x", category: "Food" });
        const res = await scan();
        assert.equal(res.body.dateFound, false);
    });

    test("a photo that isn't a bill gets a helpful 422", async () => {
        geminiAnswer = fakeReply({ readable: false, amount: null, date: null, description: null, category: null });
        const res = await scan();
        assert.equal(res.status, 422);
        assert.match(res.body.error, /clearer/);
    });

    test("an empty or garbled AI reply gets a 422, not a crash", async () => {
        geminiAnswer = { candidates: [] };
        assert.equal((await scan()).status, 422);

        geminiAnswer = { candidates: [{ content: { parts: [{ text: "not json" }] } }] };
        assert.equal((await scan()).status, 422);
    });

    test("rejects bad uploads before calling Gemini", async () => {
        assert.equal((await scan({ mimeType: "application/pdf" })).status, 400);
        assert.equal((await scan({ image: "abc" })).status, 400);
        assert.equal((await scan({ image: "not base64 at all!".repeat(10) })).status, 400);
        assert.equal((await scan({ kind: "loan" })).status, 400);
        assert.equal(geminiCalls.length, 0);
    });

    test("accepts a realistic phone-photo size (larger than other requests)", async () => {
        const bigPhoto = Buffer.alloc(1_500_000, 3).toString("base64"); // ~2 MB of base64
        const res = await scan({ image: bigPhoto });
        assert.equal(res.status, 200);
    });

    test("other endpoints still refuse large bodies", async () => {
        const res = await browser.post("/api/expenses", {
            amount: "1",
            category: "Food",
            description: "x".repeat(50_000),
            expense_date: TODAY,
        });
        assert.equal(res.status, 413);
    });

    test("when no Gemini key is configured, scanning is off", async () => {
        const config = require("../src/config");
        const saved = config.gemini.apiKey;
        config.gemini.apiKey = undefined;

        try {
            assert.equal((await browser.get("/api/scan/status")).body.enabled, false);
            assert.equal((await scan()).status, 503);
        } finally {
            config.gemini.apiKey = saved;
        }
    });

    test("falls back to the next model when the first is busy", async () => {
        const good = geminiAnswer;
        geminiAnswer = (model) => (model === firstModel() ? new gemini.GeminiError(503, "high demand") : good);

        const res = await scan();

        assert.equal(res.status, 200);
        assert.equal(res.body.amount, "1240.50");
        assert.deepEqual(geminiCalls.map((c) => c.model), require("../src/config").gemini.models.slice(0, 2));
    });

    test("when every model is busy, says so and asks to try again", async () => {
        geminiAnswer = new gemini.GeminiError(503, "high demand");

        const res = await scan();

        assert.equal(res.status, 503);
        assert.match(res.body.error, /busy/);
        assert.equal(geminiCalls.length, 3, "each model, then the first once more");
    });

    test("a timeout also tries the next model", async () => {
        const good = geminiAnswer;
        geminiAnswer = (model) => (model === firstModel() ? new gemini.GeminiError(504, "timeout") : good);
        assert.equal((await scan()).status, 200);
    });

    test("hitting the free quota everywhere gives a usage-limit message", async () => {
        geminiAnswer = new gemini.GeminiError(429, "quota");

        const res = await scan();
        assert.equal(res.status, 429);
        assert.match(res.body.error, /usage limit/);
    });

    test("a bad key or bad request is not retried", async () => {
        geminiAnswer = new gemini.GeminiError(403, "API key not valid");

        const res = await scan();
        assert.equal(res.status, 502);
        assert.match(res.body.error, /by hand/);
        assert.equal(geminiCalls.length, 1);
    });
});

const RECORDING = Buffer.alloc(3000, 5).toString("base64");

const speak = (body) =>
    browser.post("/api/scan/voice", { kind: "expense", mimeType: "audio/wav", audio: RECORDING, today: TODAY, ...body });

describe("voice entry", () => {
    test("requires sign in", async () => {
        const res = await request(ctx.app).post("/api/scan/voice").set("X-Requested-With", "fetch").send({});
        assert.equal(res.status, 401);
    });

    test("turns a voice note into form fields plus what was heard", async () => {
        geminiAnswer = fakeReply({
            readable: true,
            transcript: "Spent 450 on dinner at Barbeque Nation yesterday",
            amount: 450,
            date: "2026-12-20",
            description: "Dinner at Barbeque Nation",
            category: "Food",
        });

        const res = await speak();

        assert.equal(res.status, 200);
        assert.deepEqual(res.body, {
            kind: "expense",
            transcript: "Spent 450 on dinner at Barbeque Nation yesterday",
            amount: "450.00",
            date: "2026-12-20",
            dateFound: true,
            description: "Dinner at Barbeque Nation",
            category: "Food",
        });
    });

    test("sends the recording with a voice prompt that knows today's weekday", async () => {
        await speak({ kind: "income" });

        const { body } = geminiCalls[0];
        const parts = body.contents[0].parts;
        assert.equal(parts[0].inlineData.mimeType, "audio/wav");
        assert.equal(parts[0].inlineData.data, RECORDING);
        assert.match(parts[1].text, /voice note/);
        assert.match(parts[1].text, /RECEIVED/);
        assert.match(parts[1].text, /Today is Monday, 2026-12-21/);
        assert.ok(body.generationConfig.responseSchema.properties.transcript, "asks for a transcript");
        assert.deepEqual(body.generationConfig.responseSchema.properties.category.enum.slice(0, 2), ["Salary", "Freelance"]);
    });

    test("photos don't ask for a transcript", async () => {
        await scan();
        assert.equal(geminiCalls[0].body.generationConfig.responseSchema.properties.transcript, undefined);
    });

    test("no date mentioned means today", async () => {
        geminiAnswer = fakeReply({ readable: true, transcript: "200 auto", amount: 200, date: null, description: "Auto ride", category: "Transport" });

        const res = await speak();
        assert.equal(res.body.date, TODAY);
        assert.equal(res.body.dateFound, false);
    });

    test("when no amount was said, shows what was heard", async () => {
        geminiAnswer = fakeReply({ readable: false, transcript: "dinner with friends", amount: null, date: null, description: null, category: null });

        const res = await speak();
        assert.equal(res.status, 422);
        assert.match(res.body.error, /I heard "dinner with friends"/);
        assert.match(res.body.error, /450 on dinner yesterday/);
    });

    test("silence or noise gets a try-again message", async () => {
        geminiAnswer = fakeReply({ readable: false, transcript: null, amount: null, date: null, description: null, category: null });

        const res = await speak();
        assert.equal(res.status, 422);
        assert.match(res.body.error, /Couldn't hear that clearly/);
    });

    test("an empty AI reply gets a 422, not a crash", async () => {
        geminiAnswer = { candidates: [] };
        const res = await speak();
        assert.equal(res.status, 422);
        assert.match(res.body.error, /recording/);
    });

    test("rejects bad recordings before calling Gemini", async () => {
        assert.equal((await speak({ mimeType: "audio/webm" })).status, 400);
        assert.equal((await speak({ audio: "abc" })).status, 400);
        assert.equal((await speak({ audio: "A".repeat(2_000_004) })).status, 400, "longer than about 45 seconds");
        assert.equal(geminiCalls.length, 0);
    });

    test("accepts a full 30-second recording", async () => {
        const thirtySeconds = Buffer.alloc(16_000 * 2 * 30 + 44, 1).toString("base64");
        assert.equal((await speak({ audio: thirtySeconds })).status, 200);
    });

    test("is off when no Gemini key is configured", async () => {
        const config = require("../src/config");
        const saved = config.gemini.apiKey;
        config.gemini.apiKey = undefined;

        try {
            assert.equal((await speak()).status, 503);
        } finally {
            config.gemini.apiKey = saved;
        }
    });

    test("uses the same busy fallback as photos", async () => {
        const good = fakeReply({ readable: true, transcript: "500 petrol", amount: 500, date: null, description: "Petrol", category: "Transport" });
        geminiAnswer = (model) => (model === firstModel() ? new gemini.GeminiError(503, "high demand") : good);

        const res = await speak();
        assert.equal(res.status, 200);
        assert.equal(geminiCalls.length, 2);
    });
});
