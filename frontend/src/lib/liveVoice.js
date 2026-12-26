import { SAMPLE_RATE, microphoneError, samplesToVoiceNote } from "./audio";

// How long to wait for the last words after the user taps stop.
const LAST_WORDS_MS = 4000;

export function canListen() {
    return Boolean(
        typeof navigator !== "undefined" &&
            navigator.mediaDevices?.getUserMedia &&
            typeof AudioWorkletNode !== "undefined" &&
            typeof AudioContext !== "undefined"
    );
}

function toPcm16(samples) {
    const pcm = new Int16Array(samples.length);

    for (let i = 0; i < samples.length; i++) {
        const clamped = Math.max(-1, Math.min(1, samples[i]));
        pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }

    return pcm.buffer;
}

// The connection to Deepgram. Sound from before it opens is queued, so the
// first words aren't lost. onText gets everything heard so far.
function openCaptions(getSession, { onText, onFailed }) {
    const finals = [];
    let interim = "";
    let queue = [];
    let socket = null;
    let ended = false;
    let markClosed;
    const closed = new Promise((resolve) => {
        markClosed = resolve;
    });

    const text = () => [...finals, interim].filter(Boolean).join(" ");

    const fail = () => {
        if (!ended) onFailed();
        ended = true;
        queue = [];
        markClosed();
    };

    getSession({ sampleRate: SAMPLE_RATE })
        .then(({ url, token }) => {
            if (ended) return markClosed();

            socket = new WebSocket(url, ["bearer", token]);

            socket.onopen = () => {
                queue.forEach((chunk) => socket.send(chunk));
                queue = [];
                if (ended) socket.send(JSON.stringify({ type: "CloseStream" }));
            };

            socket.onmessage = (event) => {
                const message = JSON.parse(event.data);
                const heard = message.channel?.alternatives?.[0]?.transcript;
                if (message.type !== "Results" || heard === undefined) return;

                if (message.is_final) {
                    if (heard) finals.push(heard);
                    interim = "";
                } else {
                    interim = heard;
                }

                onText(text());
            };

            socket.onclose = fail;
        })
        .catch(fail);

    return {
        send(chunk) {
            if (ended) return;
            if (socket?.readyState === WebSocket.OPEN) socket.send(chunk);
            else queue.push(chunk);
        },
        // Resolves to the full text once the last words are in.
        async finish() {
            if (!ended) {
                ended = true;
                if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "CloseStream" }));
                await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, LAST_WORDS_MS))]);
            }

            socket?.close();
            return text();
        },
        drop() {
            ended = true;
            socket?.close();
        },
    };
}

// Starts listening straight away.
//   getSession   fetches { url, token } for live captions, or null for none
//   onText       called with everything heard so far, as it's heard
//   onFailed     captions stopped working (the recording carries on)
// Returns { stopForNote, stopForText, cancel }:
//   stopForNote() resolves to the recording, { base64, mimeType, seconds }
//   stopForText() resolves to what the captions heard
export async function startListening({ getSession, onText, onFailed }) {
    let stream;

    try {
        stream = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        });
    } catch (error) {
        throw microphoneError(error);
    }

    const context = new AudioContext();
    const chunks = [];
    let captions = null;

    // Turns off the browser's "recording" indicator too.
    const closeMicrophone = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (context.state !== "closed") context.close();
    };

    try {
        await context.audioWorklet.addModule("/voice-worklet.js");
        await context.resume();
    } catch {
        closeMicrophone();
        throw new Error("Couldn't start the microphone. Please try again.");
    }

    const capture = new AudioWorkletNode(context, "voice-capture", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });

    capture.port.onmessage = ({ data }) => {
        chunks.push(data);
        captions?.send(toPcm16(data));
    };

    if (getSession) captions = openCaptions(getSession, { onText, onFailed });
    context.createMediaStreamSource(stream).connect(capture);

    return {
        async stopForNote() {
            closeMicrophone();
            captions?.drop();

            const samples = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
            let offset = 0;

            for (const chunk of chunks) {
                samples.set(chunk, offset);
                offset += chunk.length;
            }

            return samplesToVoiceNote(samples);
        },
        async stopForText() {
            closeMicrophone();
            return (await captions?.finish()) || "";
        },
        cancel() {
            closeMicrophone();
            captions?.drop();
        },
    };
}
