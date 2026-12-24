// Asks Gemini to reword insight cards and tips so they read naturally and don't
// sound the same every day. The numbers were already worked out in facts.js:
// any rewording that mentions a number we didn't give it is thrown away and the
// original wording is kept, so the AI can never make up a figure.
const gemini = require("../gemini");

const STYLES = [
    "a friendly coach: warm and encouraging",
    "a sharp friend who's good with money: direct, a little playful",
    "a calm planner: clear and reassuring",
    "an upbeat cheerleader: celebrate wins, gentle on slips",
];

function buildPrompt({ cards, tips, styleIndex }) {
    const strip = ({ id, tone, title, body, numbers }) => ({ id, tone, title, body, numbers });

    return `You write the insight cards and money tips in a personal expense tracker app used mostly in India.
Rewrite each card and tip below in fresh, natural, specific words. Today's voice: ${STYLES[styleIndex % STYLES.length]}.

Rules:
- Keep the same meaning and the same id. Use the user's own figures exactly as written in "numbers" (same currency symbol and digits). Never add, change, round or calculate any other number.
- title: at most 60 characters. body: at most 170 characters, one or two short sentences.
- Speak to the user as "you". No emojis. No exclamation marks in warnings.
- Tips are general budgeting guidance only: never name or recommend specific stocks, mutual funds, crypto, insurance or other financial products, and never promise returns.
- Do not mention AI, data or this app.

Cards:
${JSON.stringify(cards.map(strip))}

Tips:
${JSON.stringify(tips.map(strip))}`;
}

const itemSchema = (ids) => ({
    type: "ARRAY",
    items: {
        type: "OBJECT",
        properties: {
            id: { type: "STRING", enum: ids.length ? ids : ["none"] },
            title: { type: "STRING" },
            body: { type: "STRING" },
        },
        required: ["id", "title", "body"],
    },
});

// Digit groups in some text, without thousands separators: "₹6,200 and 18%" -> ["6200", "18"].
const numbersIn = (text) => (String(text).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ""));

// Small counts like "3 to 6 months" or "one in 3" are fine in tips.
const harmless = (n) => Number(n) <= 12 && !n.includes(".");

function acceptable(original, rewrite, { allowSmall }) {
    if (!rewrite || typeof rewrite.title !== "string" || typeof rewrite.body !== "string") return false;

    const title = rewrite.title.trim();
    const body = rewrite.body.trim();
    if (!title || !body || title.length > 80 || body.length > 220) return false;

    const allowed = new Set([...numbersIn(original.title), ...numbersIn(original.body), ...Object.values(original.numbers || {}).flatMap(numbersIn)]);

    return numbersIn(`${title} ${body}`).every((n) => allowed.has(n) || (allowSmall && harmless(n)));
}

// Returns { cards, tips, aiWritten }. Never throws: on any problem the original wording stays.
async function rewrite({ cards, tips, styleIndex = 0 }) {
    if (!gemini.isEnabled() || cards.length + tips.length === 0) {
        return { cards, tips, aiWritten: false };
    }

    let answer;

    try {
        answer = await gemini.generateJson({
            prompt: buildPrompt({ cards, tips, styleIndex }),
            schema: {
                type: "OBJECT",
                properties: { cards: itemSchema(cards.map((c) => c.id)), tips: itemSchema(tips.map((t) => t.id)) },
                required: ["cards", "tips"],
            },
            budgetMs: 12_000,
        });
    } catch (error) {
        console.error("[insights] AI rewrite skipped:", error.message);
        return { cards, tips, aiWritten: false };
    }

    let used = 0;

    const merge = (originals, rewrites, options) =>
        originals.map((original) => {
            const candidate = (rewrites || []).find((r) => r?.id === original.id);

            if (acceptable(original, candidate, options)) {
                used++;
                return { ...original, title: candidate.title.trim(), body: candidate.body.trim() };
            }

            return original;
        });

    const result = {
        cards: merge(cards, answer?.cards, { allowSmall: false }),
        tips: merge(tips, answer?.tips, { allowSmall: true }),
    };

    return { ...result, aiWritten: used > 0 };
}

module.exports = { rewrite, acceptable, numbersIn };
