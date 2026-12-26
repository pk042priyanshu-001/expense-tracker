// All settings come from environment variables (see .env.example).
// Reading them in one place means a typo or missing secret fails loudly at startup
// instead of causing strange behaviour later.
const crypto = require("crypto");
require("dotenv").config({ quiet: true });

const env = process.env.NODE_ENV || "development";
const isProd = env === "production";
const isTest = env === "test";

function list(value, fallback) {
    return (value || fallback)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

let jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
    if (isProd) {
        throw new Error(
            "JWT_SECRET must be set to a random string of at least 32 characters in production."
        );
    }

    jwtSecret = crypto.randomBytes(48).toString("hex");

    if (!isTest) {
        console.warn(
            "[config] JWT_SECRET not set: using a temporary one. You will be logged out whenever the server restarts."
        );
    }
}

const cookieSameSite = (process.env.COOKIE_SAMESITE || "lax").toLowerCase();

if (!["lax", "strict", "none"].includes(cookieSameSite)) {
    throw new Error("COOKIE_SAMESITE must be one of: lax, strict, none");
}

const config = {
    env,
    isProd,
    isTest,
    port: Number(process.env.PORT) || 5000,

    db: {
        connectionString: process.env.DATABASE_URL,
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 5432,
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL !== "false",
        poolMax: Number(process.env.DB_POOL_MAX) || 10,
    },

    jwtSecret,
    sessionDays: Number(process.env.SESSION_DAYS) || 7,
    cookieName: "expensely_session",
    cookieSameSite,
    // Browsers only accept SameSite=None cookies when they are also Secure.
    cookieSecure: isProd || cookieSameSite === "none",

    corsOrigins: list(process.env.CORS_ORIGINS, "http://localhost:5173"),
    appUrl: (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, ""),

    // How many proxies sit in front of the app (Render = 1). Needed so rate
    // limiting sees the real visitor IP rather than the proxy's.
    trustProxy: Number(process.env.TRUST_PROXY ?? (isProd ? 1 : 0)),

    email: {
        resendApiKey: process.env.RESEND_API_KEY,
        from: process.env.EMAIL_FROM || "Expensely <onboarding@resend.dev>",
    },

    // Live captions while speaking (Deepgram). Disabled when DEEPGRAM_API_KEY is unset.
    deepgram: {
        apiKey: process.env.DEEPGRAM_API_KEY,
        baseUrl: (process.env.DEEPGRAM_API_URL || "https://api.deepgram.com").replace(/\/$/, ""),
        sessionsPerDay: Number(process.env.VOICE_SESSIONS_PER_DAY) || 40,
    },

    // AI entry: bill photos and voice notes (Google Gemini API). Disabled when GEMINI_API_KEY is unset.
    gemini: {
        apiKey: process.env.GEMINI_API_KEY,
        // Tried in order: when one is busy (common on the free tier) the next is used.
        // Flash-Lite models are about 10x cheaper per scan than gemini-4-hydrogen and
        // read our sample bills and voice notes just as well. gemini-3.1-flash-lite is
        // retired on 2027-05-07; after that it is skipped automatically (404 = try next).
        models: (process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite")
            .split(",")
            .map((model) => model.trim())
            .filter(Boolean),
        // Must finish before Netlify's proxy gives up (it waits roughly 26s).
        totalTimeoutMs: 22_000,
        retryDelayMs: isTest ? 0 : 800,
        baseUrl: (process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, ""),
        scansPerDay: Number(process.env.SCANS_PER_DAY) || 30,
        // Quick add (typed notes) and Ask AI questions per user per day, together.
        aiPerDay: Number(process.env.AI_REQUESTS_PER_DAY) || 40,
        // Ask AI looks things up before answering; a stronger model can be set
        // for it alone. Defaults to the same models as everything else.
        askModels: list(process.env.GEMINI_ASK_MODELS, process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite"),
    },

    passwordResetMinutes: 30,
    bcryptRounds: isTest ? 4 : 12,
};

module.exports = config;
