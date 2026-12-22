const express = require("express");
const gemini = require("../gemini");
const { HttpError } = require("../errors");
const { requireAuth, rateLimits } = require("../middleware");
const { schemas, validate, CATEGORIES, INCOME_SOURCES } = require("../validation");

const router = express.Router();

router.use(requireAuth);

// Lets the app show or hide the "Scan bill" button.
router.get("/status", (req, res) => {
    res.json({ enabled: gemini.isEnabled() });
});

function isoDate(date) {
    return date.toISOString().slice(0, 10);
}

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

    const description =
        typeof raw?.description === "string" ? raw.description.replace(/\s+/g, " ").trim().slice(0, 200) || null : null;

    const category = categories.includes(raw?.category) ? raw.category : null;

    return { amount, date: date || today, dateFound: Boolean(date), description, category };
}

router.post("/", rateLimits.scan, async (req, res) => {
    if (!gemini.isEnabled()) {
        throw new HttpError(503, "Bill scanning isn't set up on this server yet.");
    }

    const { kind, image, mimeType, today } = validate(schemas.scan, req.body);
    const categories = kind === "income" ? INCOME_SOURCES : CATEGORIES;

    const raw = await gemini.readDocument({ kind, imageBase64: image, mimeType, categories, today });

    if (raw?.readable === false || Number(raw?.amount) <= 0 || raw?.amount == null) {
        throw new HttpError(
            422,
            kind === "income"
                ? "Couldn't find an amount in that photo. Try a clearer photo of the payslip or receipt."
                : "Couldn't find a total in that photo. Try a clearer, well-lit photo of the whole bill."
        );
    }

    res.json({ kind, ...clean(raw, categories, today) });
});

module.exports = router;
