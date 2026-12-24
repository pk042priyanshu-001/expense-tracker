const crypto = require("crypto");
const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware");
const { schemas, validate } = require("../validation");
const { computeInsights } = require("../insights/facts");
const writer = require("../insights/writer");

const router = express.Router();

router.use(requireAuth);

// The AI rewording is remembered per user until their numbers change, so a
// page reload costs nothing. It's only kept in memory: after a restart the
// next visit simply asks again (a fraction of a paisa with Flash-Lite).
const cache = new Map();
const MAX_CACHED_USERS = 2000;
// Don't ask the AI again more often than this, even if the numbers change
// (e.g. someone adding ten expenses in a row); the built-in wording is shown meanwhile.
const MIN_AI_INTERVAL_MS = 10 * 60 * 1000;

function remember(userId, entry) {
    cache.delete(userId);
    cache.set(userId, entry);
    if (cache.size > MAX_CACHED_USERS) cache.delete(cache.keys().next().value);
}

// Between AI rounds, keep the AI's words for any card or tip whose numbers
// haven't changed; the ones that did change get the built-in wording.
function reuseWording(computed, previous) {
    let reused = 0;

    const pick = (items, oldItems = []) =>
        items.map((item) => {
            const old = oldItems.find((o) => o.id === item.id && JSON.stringify(o.numbers) === JSON.stringify(item.numbers));
            if (!old) return item;
            if (old.title !== item.title || old.body !== item.body) reused++;
            return { ...item, title: old.title, body: old.body };
        });

    const cards = pick(computed.cards, previous?.cards);
    const tips = pick(computed.tips, previous?.tips);
    return { cards, tips, aiWritten: reused > 0 };
}

const fingerprint = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");

// GET /api/insights?today=YYYY-MM-DD  (today = the user's own date, from the browser)
router.get("/", async (req, res) => {
    const { today } = validate(schemas.insights, req.query);
    const userId = req.user.id;

    // Thirteen months is enough for every comparison we make.
    const since = new Date(`${today}T00:00:00Z`);
    since.setUTCMonth(since.getUTCMonth() - 13);
    const from = since.toISOString().slice(0, 10);

    const { rows } = await db.query(
        `SELECT 'expense' AS kind, amount, category, description, expense_date AS date FROM expenses
         WHERE user_id = $1 AND expense_date >= $2 AND expense_date <= $3
         UNION ALL
         SELECT 'income', amount, category, description, income_date FROM incomes
         WHERE user_id = $1 AND income_date >= $2 AND income_date <= $3`,
        [userId, from, today]
    );

    const computed = computeInsights({
        expenses: rows.filter((row) => row.kind === "expense"),
        incomes: rows.filter((row) => row.kind === "income"),
        today,
        currency: req.user.currency,
    });

    const key = fingerprint({ today, currency: req.user.currency, cards: computed.cards, tips: computed.tips });
    const cached = cache.get(userId);

    if (cached?.key === key) {
        return res.json(cached.response);
    }

    // Ask the AI at most once every 10 minutes per user, whether it worked or
    // not, so a busy AI never slows the Dashboard down on every visit.
    // Too little data yet: just the "warming up" card, no need for the AI.
    const mayAskAi = computed.enoughData && (!cached || Date.now() - cached.aiAt >= MIN_AI_INTERVAL_MS);
    let written = mayAskAi ? null : reuseWording(computed, cached?.response);

    if (!written) {
        // A different voice each day keeps the wording from feeling repetitive.
        const styleIndex = Math.floor(new Date(`${today}T00:00:00Z`).getTime() / 86_400_000) + userId;
        written = await writer.rewrite({ cards: computed.cards, tips: computed.tips, styleIndex });
    }

    const response = {
        today,
        enoughData: computed.enoughData,
        aiWritten: written.aiWritten,
        cards: written.cards,
        tips: written.tips,
    };

    if (mayAskAi) {
        // Reuse only AI-written results; built-in wording is rebuilt every time.
        remember(userId, { key: written.aiWritten ? key : null, response, aiAt: Date.now() });
    }

    res.json(response);
});

module.exports = router;
