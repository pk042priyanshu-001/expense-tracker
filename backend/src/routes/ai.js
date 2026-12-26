// Quick add (a typed note becomes draft entries) and Ask AI, both with Gemini.
// They share one daily allowance per user (AI_REQUESTS_PER_DAY); photos and
// voice notes keep their own limit in routes/scan.js.
const express = require("express");
const config = require("../config");
const gemini = require("../gemini");
const { HttpError } = require("../errors");
const { requireAuth, rateLimits } = require("../middleware");
const { schemas, validate } = require("../validation");
const deepgram = require("../deepgram");
const { draftsFromText, draftsFromVoice } = require("../ai/drafts");
const { askMoney } = require("../ai/ask");

const router = express.Router();

router.use(requireAuth);

// Lets the app show or hide Quick add and Ask AI, and how many requests are left.
router.get("/status", async (req, res) => {
    const limit = config.gemini.aiPerDay;
    const used = (await rateLimits.ai.getKey(`user-${req.user.id}`))?.totalHits ?? 0;

    res.json({
        enabled: gemini.isEnabled(),
        captions: deepgram.isEnabled(),
        limit,
        remaining: Math.max(limit - used, 0),
    });
});

function requireEnabled() {
    if (!gemini.isEnabled()) {
        throw new HttpError(503, "AI features aren't set up on this server yet.");
    }
}

router.post("/parse", rateLimits.ai, async (req, res) => {
    requireEnabled();
    const input = validate(schemas.aiText, req.body);
    res.json(await draftsFromText({ ...input, currency: req.user.currency }));
});

router.post("/parse-voice", rateLimits.ai, async (req, res) => {
    requireEnabled();
    const input = validate(schemas.aiVoice, req.body);
    res.json(await draftsFromVoice({ ...input, currency: req.user.currency }));
});

// Lets the browser stream the microphone to Deepgram for live captions.
router.post("/captions", rateLimits.voice, async (req, res) => {
    if (!deepgram.isEnabled()) {
        throw new HttpError(503, "Live captions aren't set up on this server yet.");
    }

    res.json(await deepgram.startSession(validate(schemas.voiceSession, req.body)));
});

router.post("/ask", rateLimits.ai, async (req, res) => {
    requireEnabled();
    const input = validate(schemas.aiAsk, req.body);
    res.json(await askMoney({ ...input, userId: req.user.id, currency: req.user.currency }));
});

module.exports = router;
