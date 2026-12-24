// How a login is remembered:
// 1. After a correct password we sign a JWT { sub: userId, tv: tokenVersion }.
// 2. It is stored in an httpOnly cookie, so page JavaScript (and any injected
//    script) can never read it.
// 3. Every request re-checks the user row; bumping users.token_version
//    (on password change/reset) instantly logs out every other device.
const jwt = require("jsonwebtoken");
const config = require("./config");

const ALGORITHM = "HS256";

function cookieOptions() {
    return {
        httpOnly: true,
        secure: config.cookieSecure,
        sameSite: config.cookieSameSite,
        path: "/",
    };
}

function startSession(res, user) {
    const token = jwt.sign({ sub: String(user.id), tv: user.token_version }, config.jwtSecret, {
        algorithm: ALGORITHM,
        expiresIn: `${config.sessionDays}d`,
    });

    res.cookie(config.cookieName, token, {
        ...cookieOptions(),
        maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
    });
}

function endSession(res) {
    res.clearCookie(config.cookieName, cookieOptions());
}

// Returns the token payload, or null if missing/expired/tampered with.
function readSession(req) {
    const token = req.cookies?.[config.cookieName];

    if (!token) {
        return null;
    }

    try {
        return jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
    } catch {
        return null;
    }
}

// The only user fields ever sent to the browser.
function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        theme: user.theme,
        accent: user.accent,
        festive: user.festive,
        created_at: user.created_at,
    };
}

module.exports = { startSession, endSession, readSession, publicUser };
