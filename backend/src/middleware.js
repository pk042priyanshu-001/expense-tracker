const { rateLimit } = require("express-rate-limit");
const config = require("./config");
const db = require("./db");
const { HttpError } = require("./errors");
const { readSession, endSession } = require("./session");

// Blocks the request unless a valid session cookie is present. Puts the
// current user on req.user for the route to use.
async function requireAuth(req, res, next) {
    const session = readSession(req);

    if (!session) {
        throw new HttpError(401, "Please sign in to continue");
    }

    const { rows } = await db.query(
        `SELECT id, name, email, password_hash, currency, theme, accent, festive, token_version, created_at
         FROM users WHERE id = $1`,
        [session.sub]
    );

    const user = rows[0];

    // User deleted, or password changed since this cookie was issued.
    if (!user || user.token_version !== session.tv) {
        endSession(res);
        throw new HttpError(401, "Your session has expired. Please sign in again.");
    }

    req.user = user;
    next();
}

// CSRF protection. A malicious site can make your browser send a plain form
// POST to this API (with your cookie attached), but it cannot add a custom
// header without passing the CORS check, which only allows our own frontend.
function requireCustomHeader(req, res, next) {
    const safe = ["GET", "HEAD", "OPTIONS"].includes(req.method);

    if (!safe && req.get("X-Requested-With") !== "fetch") {
        throw new HttpError(403, "Request blocked (missing X-Requested-With header)");
    }

    next();
}

function limiter({ minutes, limit, message }) {
    return rateLimit({
        windowMs: minutes * 60 * 1000,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skip: () => config.isTest,
        message: { error: message },
    });
}

const rateLimits = {
    // Per signed-in user (not per IP), to keep the free Gemini quota fair.
    // Must run after requireAuth.
    scan: rateLimit({
        windowMs: 24 * 60 * 60 * 1000,
        limit: config.gemini.scansPerDay,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skip: () => config.isTest,
        keyGenerator: (req) => `user-${req.user.id}`,
        message: { error: `You've used all ${config.gemini.scansPerDay} AI entries for today (photos and voice). Try again tomorrow.` },
    }),
    // Live caption sessions, to protect the Deepgram credit.
    voice: rateLimit({
        windowMs: 24 * 60 * 60 * 1000,
        limit: config.deepgram.sessionsPerDay,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skip: () => config.isTest,
        keyGenerator: (req) => `user-${req.user.id}`,
        message: { error: "You've used today's live captions. Try again tomorrow." },
    }),
    // Quick add and Ask AI share their own daily allowance. Requests that fail
    // (bad input, AI busy) aren't counted.
    ai: rateLimit({
        windowMs: 24 * 60 * 60 * 1000,
        limit: config.gemini.aiPerDay,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skipFailedRequests: true,
        skip: () => config.isTest,
        keyGenerator: (req) => `user-${req.user.id}`,
        message: { error: `You've used all ${config.gemini.aiPerDay} AI requests for today. Try again tomorrow.` },
    }),
    api: limiter({ minutes: 15, limit: 600, message: "Too many requests. Please slow down." }),
    login: limiter({
        minutes: 15,
        limit: 10,
        message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
    }),
    signup: limiter({
        minutes: 60,
        limit: 10,
        message: "Too many accounts created from this network. Try again later.",
    }),
    passwordReset: limiter({
        minutes: 60,
        limit: 5,
        message: "Too many reset requests. Please wait an hour and try again.",
    }),
};

module.exports = { requireAuth, requireCustomHeader, rateLimits };
