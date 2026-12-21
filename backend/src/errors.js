const config = require("./config");

// Throw one of these from any route to send a specific status + message.
class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

function notFound(req, res) {
    res.status(404).json({ error: "Not found" });
}

// Express 5 forwards errors thrown in async handlers here automatically.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
    if (error instanceof HttpError) {
        return res.status(error.status).json({
            error: error.message,
            ...(error.details && { details: error.details }),
        });
    }

    // Malformed JSON body or body too large.
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body is not valid JSON" });
    }

    if (error.type === "entity.too.large") {
        return res.status(413).json({ error: "Request body is too large" });
    }

    console.error(`[error] ${req.method} ${req.originalUrl}`, error);

    // Never leak stack traces or SQL errors to the browser in production.
    res.status(500).json({
        error: "Something went wrong. Please try again.",
        ...(!config.isProd && { debug: error.message }),
    });
}

module.exports = { HttpError, notFound, errorHandler };
