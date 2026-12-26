const crypto = require("crypto");
const express = require("express");
const db = require("../db");
const gemini = require("../gemini");
const { requireAuth } = require("../middleware");
const { schemas, validate } = require("../validation");
const { computeInsights } = require("../insights/facts");
const writer = require("../insights/writer");

const router = express.Router();

router.use(requireAuth);

// The AI rewording is remembered per user until their numbers change, so a
// page reload costs nothing. It's only kept in memory: after a restart the
// next visit simply asks again (a fraction of a paisa with Flash-Lite).
// Each entry: { key, wording: { cards, tips } | null, aiAt, pending }.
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

// Uses the AI's words for any card or tip whose numbers haven't changed since
// they were written; everything else gets the built-in wording.
function applyWording(computed, wording) {
    let used = 0;

    const pick = (items, oldItems = []) =>
        items.map((item) => {
            const old = oldItems.find((o) => o.id === item.id && JSON.stringify(o.numbers) === JSON.stringify(item.numbers));
            if (!old) return item;
            if (old.title !== item.title || old.body !== item.body) used++;
            return { ...item, title: old.title, body: old.body };
        });

    const cards = pick(computed.cards, wording?.cards);
    const tips = pick(computed.tips, wording?.tips);
    return { cards, tips, aiWritten: used > 0 };
}

// Asks the AI in the background. Its words are picked up by the app's next request.
async function rewriteLater(computed, entry, styleIndex) {
    const written = await writer.rewrite({ cards: computed.cards, tips: computed.tips, styleIndex });

    if (written.aiWritten) {
        entry.wording = { cards: written.cards, tips: written.tips };
    } else {
        entry.key = null; // try again after the pause
    }

    entry.pending = false;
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
    let entry = cache.get(userId);

    // The AI takes a few seconds, so nobody waits for it: the cards go out now
    // with their built-in wording and the app asks again shortly for the new
    // words. At most one AI round every 10 minutes per user, whether it worked
    // or not. Too little data yet: just the "warming up" card, no AI needed.
    const due = !entry || (entry.key !== key && !entry.pending && Date.now() - entry.aiAt >= MIN_AI_INTERVAL_MS);

    if (gemini.isEnabled() && computed.enoughData && due) {
        entry = { key, wording: entry?.wording ?? null, aiAt: Date.now(), pending: true };
        remember(userId, entry);

        // A different voice each day keeps the wording from feeling repetitive.
        const styleIndex = Math.floor(new Date(`${today}T00:00:00Z`).getTime() / 86_400_000) + userId;
        rewriteLater(computed, entry, styleIndex);
    }

    res.json({
        today,
        enoughData: computed.enoughData,
        aiPending: Boolean(entry?.pending),
        ...applyWording(computed, entry?.wording),
    });
});

module.exports = router;
