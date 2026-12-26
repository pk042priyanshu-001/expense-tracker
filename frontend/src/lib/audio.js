// Records a short voice note from the microphone for AI entry.
//
// Browsers record in different formats (WebM in Chrome, MP4 in Safari, Ogg in
// Firefox), so the recording is converted here to plain WAV: 16 kHz mono,
// which is all speech needs, about 32 KB per second, and a format Gemini
// always accepts.
import { blobToBase64 } from "./image";

export const MAX_RECORDING_SECONDS = 30;
export const SAMPLE_RATE = 16_000;

const AudioContextClass = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : undefined;

// Hide the Speak button in browsers that can't record.
export function canRecordAudio() {
    return Boolean(
        typeof navigator !== "undefined" &&
            navigator.mediaDevices?.getUserMedia &&
            typeof MediaRecorder !== "undefined" &&
            AudioContextClass &&
            typeof OfflineAudioContext !== "undefined"
    );
}

// A message the user can act on when the microphone can't be opened.
export function microphoneError(error) {
    if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
        return new Error("Microphone access is blocked. Allow it for this site in your browser settings, then try again.");
    }

    if (error?.name === "NotFoundError" || error?.name === "OverconstrainedError") {
        return new Error("No microphone was found on this device.");
    }

    if (error?.name === "NotReadableError") {
        return new Error("The microphone is being used by another app. Close it and try again.");
    }

    return new Error("Couldn't start the microphone. Please try again.");
}

// Starts recording straight away. Returns { stop, cancel }:
//   stop()   ends the recording and resolves to { base64, mimeType, seconds }
//   cancel() ends it and throws the recording away (e.g. the dialog was closed)
export async function startRecording() {
    let stream;

    try {
        stream = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        });
    } catch (error) {
        throw microphoneError(error);
    }

    const chunks = [];
    const recorder = new MediaRecorder(stream);
    const stopped = new Promise((resolve) => {
        recorder.onstop = resolve;
    });

    recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data);
    recorder.start();

    const finish = async () => {
        if (recorder.state !== "inactive") recorder.stop();
        await stopped;
        // Turns off the browser's "recording" indicator.
        stream.getTracks().forEach((track) => track.stop());
    };

    return {
        async stop() {
            await finish();
            return toWav(new Blob(chunks, { type: recorder.mimeType }));
        },
        cancel() {
            finish();
        },
    };
}

async function toWav(blob) {
    if (!blob.size) {
        throw new Error("Nothing was recorded. Please try again.");
    }

    const context = new AudioContextClass();
    let decoded;

    try {
        decoded = await context.decodeAudioData(await blob.arrayBuffer());
    } catch {
        throw new Error("Couldn't process the recording. Please try again.");
    } finally {
        context.close?.();
    }

    // Mix down to mono and resample to 16 kHz.
    const seconds = Math.min(decoded.duration, MAX_RECORDING_SECONDS + 1);
    const offline = new OfflineAudioContext(1, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return samplesToVoiceNote((await offline.startRendering()).getChannelData(0));
}

// Mono sound at SAMPLE_RATE -> { base64, mimeType, seconds }, or an error the
// user can act on if there's nothing worth sending.
export async function samplesToVoiceNote(samples) {
    const seconds = samples.length / SAMPLE_RATE;

    if (seconds < 0.6) {
        throw new Error("That was too short. Hold on a moment longer after you start speaking.");
    }

    // Don't spend one of the day's AI entries on silence.
    let loudest = 0;
    for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample));

    if (loudest < 0.02) {
        throw new Error("We couldn't hear anything. Check your microphone isn't muted and try again.");
    }

    return { base64: await blobToBase64(encodeWav(samples)), mimeType: "audio/wav", seconds };
}

// 16-bit PCM WAV: a 44-byte header followed by the samples.
function encodeWav(samples) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));

    text(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    text(8, "WAVE");
    text(12, "fmt ");
    view.setUint32(16, 16, true); // size of this section
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true); // bytes per second
    view.setUint16(32, 2, true); // bytes per sample
    view.setUint16(34, 16, true); // bits per sample
    text(36, "data");
    view.setUint32(40, samples.length * 2, true);

    samples.forEach((sample, i) => {
        const clamped = Math.max(-1, Math.min(1, sample));
        view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    });

    return new Blob([view], { type: "audio/wav" });
}
