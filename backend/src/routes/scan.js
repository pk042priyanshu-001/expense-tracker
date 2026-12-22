const express = require("express");
const gemini = require("../gemini");
const { HttpError } = require("../errors");
const { requireAuth, rateLimits } = require("../middleware");
const { schemas, validate, CATEGORIES, INCOME_SOURCES } = require("../validation");

const router = express.Router();

router.use(requireAuth);

// Lets the app show or hide the Photo and Speak buttons.
router.get("/status", (req, res) => {
    res.json({ enabled: gemini.isEnabled() });
});

function isoDate(date) {
    return date.toISOString().slice(0, 10);
}

// Single-line text, trimmed and capped, or null.
function cleanText(value, maxLength) {
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, maxLength) || null : null;
}

function hasAmount(raw) {
    return raw?.readable !== false && raw?.amount != null && Number(raw.amount) > 0;
}

function requireEnabled() {
    if (!gemini.isEnabled()) {
        throw new HttpError(503, "AI entry isn't set up on this server yet.");
    }
}

const categoriesFor = (kind) => (kind === "income" ? INCOME_SOURCES : CATEGORIES);

// Turns whatever the AI said into values our form accepts, dropping anything
// that doesn't make sense instead of passing it on.
function clean(raw, categories, today) {
    const amountNumber = Number(raw?.amount);
    const amount =
        Number.isFinite(amountNumber) && amountNumber > 0 && amountNumber < 1e10
            ? (Math.round(amountNumber * 100) / 100).toFixed(2)
            : null;

    // Accept only real calendar dates from 2000 up to tomorrow (time zones).
    const tomorrow = isoDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const dateText = typeof raw?.date === "string" ? raw.date.trim() : "";
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? new Date(`${dateText}T00:00:00Z`) : null;
    const date =
        parsed && !Number.isNaN(parsed.getTime()) && isoDate(parsed) === dateText && dateText >= "2000-01-01" && dateText <= tomorrow
            ? dateText
            : null;

    const description = cleanText(raw?.description, 200);

    const category = categories.includes(raw?.category) ? raw.category : null;

    return { amount, date: date || today, dateFound: Boolean(date), description, category };
}

// A photo of a bill or payslip. Both routes share one daily limit per user.
router.post("/", rateLimits.scan, async (req, res) => {
    requireEnabled();

    const { kind, image, mimeType, today } = validate(schemas.scan, req.body);
    const categories = categoriesFor(kind);

    const raw = await gemini.readInput({ source: "photo", kind, data: image, mimeType, categories, today });

    if (!hasAmount(raw)) {
        throw new HttpError(
            422,
            kind === "income"
                ? "Couldn't find an amount in that photo. Try a clearer photo of the payslip or receipt."
                : "Couldn't find a total in that photo. Try a clearer, well-lit photo of the whole bill."
        );
    }

    res.json({ kind, ...clean(raw, categories, today) });
});

// A short voice note such as "450 on dinner yesterday".
router.post("/voice", rateLimits.scan, async (req, res) => {
    requireEnabled();

    const { kind, audio, mimeType, today } = validate(schemas.voice, req.body);
    const categories = categoriesFor(kind);

    const raw = await gemini.readInput({ source: "voice", kind, data: audio, mimeType, categories, today });
    const transcript = cleanText(raw?.transcript, 300);

    if (!hasAmount(raw)) {
        const example = kind === "income" ? "Got 50,000 salary today" : "450 on dinner yesterday";

        throw new HttpError(
            422,
            transcript
                ? `I heard "${transcript}" but couldn't catch an amount. Try something like "${example}".`
                : `Couldn't hear that clearly. Try again, saying something like "${example}".`
        );
    }

    res.json({ kind, transcript, ...clean(raw, categories, today) });
});

module.exports = router;
