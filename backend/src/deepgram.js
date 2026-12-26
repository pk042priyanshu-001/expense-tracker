// Live captions while someone is speaking (Deepgram). The browser streams the
// microphone straight to Deepgram, so this server only hands out a token that
// expires in seconds: the real API key never leaves the server.
//
// Captions are a preview. Quick add still sends the recording to Gemini, so a
// Deepgram problem never loses what was said.
const config = require("./config");
const { HttpError } = require("./errors");

// Only needs to be valid while the connection opens.
const TOKEN_SECONDS = 30;

// Everyday words that are easily misheard in Hinglish.
const KEY_TERMS = ["auto", "chai", "petrol", "UPI", "Swiggy", "Zomato", "kirana", "recharge"];

async function httpTransport() {
    const { apiKey, baseUrl } = config.deepgram;

    const response = await fetch(`${baseUrl}/v1/auth/grant`, {
        method: "POST",
        headers: { Authorization: `Token ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl_seconds: TOKEN_SECONDS }),
        signal: AbortSignal.timeout(5000),
    });

    return { status: response.status, body: await response.json().catch(() => null) };
}

let transport = httpTransport;

// Lets tests replace the real Deepgram call.
function setTransport(fn) {
    transport = fn;
}

function isEnabled() {
    return Boolean(config.deepgram.apiKey);
}

function listenUrl(sampleRate) {
    const params = new URLSearchParams({
        model: "nova-3",
        // English and Hindi mixed in one sentence.
        language: "multi",
        encoding: "linear16",
        sample_rate: String(sampleRate),
        channels: "1",
        interim_results: "true",
        smart_format: "true",
        // The user taps stop, so pauses don't matter. With pause detection on,
        // the last word was often dropped.
        endpointing: "false",
        // Deepgram may not keep the audio or train on it.
        mip_opt_out: "true",
    });

    for (const hint of ["en", "hi"]) params.append("language_hint", hint);
    for (const term of KEY_TERMS) params.append("keyterm", term);

    return `${config.deepgram.baseUrl.replace(/^http/, "ws")}/v1/listen?${params}`;
}

// Everything the browser needs to start streaming: { url, token }.
async function startSession({ sampleRate }) {
    let result;

    try {
        result = await transport();
    } catch (error) {
        result = { status: 504, body: error.message };
    }

    const token = result.body?.access_token;

    if (!token) {
        // 403 here means the key's role is too low: it must be Member or higher.
        console.error(`[voice] Deepgram token failed with ${result.status}:`, JSON.stringify(result.body)?.slice(0, 200));
        throw new HttpError(503, "Live captions aren't available right now.");
    }

    return { url: listenUrl(sampleRate), token };
}

module.exports = { startSession, isEnabled, setTransport };
