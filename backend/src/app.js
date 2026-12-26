const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const config = require("./config");
const db = require("./db");
const { notFound, errorHandler } = require("./errors");
const { requireCustomHeader, rateLimits } = require("./middleware");

function createApp() {
    const app = express();

    app.set("trust proxy", config.trustProxy);
    app.disable("x-powered-by");

    // Sensible security headers (no sniffing, no framing, etc.).
    app.use(helmet());

    // Only our own frontend(s) may call this API from a browser with cookies.
    app.use(
        cors({
            origin: config.corsOrigins,
            credentials: true,
            allowedHeaders: ["Content-Type", "X-Requested-With"],
            methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
            maxAge: 600,
        })
    );

    // Small bodies everywhere, except photos and voice notes sent for AI entry.
    const smallJson = express.json({ limit: "20kb" });
    const fileJson = express.json({ limit: "8mb" });
    const fileRoutes = new Set(["/api/scan", "/api/scan/voice", "/api/ai/parse-voice"]);
    app.use((req, res, next) => (fileRoutes.has(req.path) ? fileJson : smallJson)(req, res, next));
    app.use(cookieParser());

    app.get("/", (req, res) => {
        res.json({ message: "Expense Tracker API is running" });
    });

    // Used by Render (and you) to check the server and database are up.
    app.get("/api/health", async (req, res) => {
        try {
            await db.query("SELECT 1");
            res.json({ status: "ok" });
        } catch {
            res.status(503).json({ status: "error", error: "Database unavailable" });
        }
    });

    app.use("/api", rateLimits.api, requireCustomHeader);
    app.use("/api/auth", require("./routes/auth"));
    app.use("/api/users", require("./routes/users"));
    const { expensesRouter, incomesRouter } = require("./routes/entries");
    app.use("/api/expenses", expensesRouter);
    app.use("/api/incomes", incomesRouter);
    app.use("/api/scan", require("./routes/scan"));
    app.use("/api/insights", require("./routes/insights"));
    app.use("/api/ai", require("./routes/ai"));

    app.use(notFound);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp };
