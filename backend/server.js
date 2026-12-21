const config = require("./src/config");
const { pool } = require("./src/db");
const { createApp } = require("./src/app");

const server = createApp().listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port} (${config.env})`);
});

// Render sends SIGTERM before replacing the server during a deploy. Finish
// in-flight requests and close DB connections cleanly instead of cutting them.
function shutdown(signal) {
    console.log(`${signal} received, shutting down...`);

    server.close(async () => {
        await pool.end();
        process.exit(0);
    });

    setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
