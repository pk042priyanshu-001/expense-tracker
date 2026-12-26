// Runs on the browser's audio thread: turns microphone sound into 16 kHz mono
// and posts it to the page in chunks of a tenth of a second.
/* global AudioWorkletProcessor, registerProcessor, sampleRate */
const TARGET_RATE = 16000;
const CHUNK = TARGET_RATE / 10;

class VoiceCapture extends AudioWorkletProcessor {
    constructor() {
        super();
        this.step = sampleRate / TARGET_RATE;
        this.sum = 0;
        this.count = 0;
        this.until = this.step;
        this.chunk = new Float32Array(CHUNK);
        this.filled = 0;
    }

    process([input]) {
        const samples = input[0];
        if (!samples) return true;

        for (const sample of samples) {
            this.sum += sample;
            this.count += 1;

            // Average the samples that fall into each 16 kHz step.
            if (this.count >= this.until) {
                this.chunk[this.filled++] = this.sum / this.count;
                this.until += this.step - this.count;
                this.sum = 0;
                this.count = 0;

                if (this.filled === CHUNK) {
                    this.port.postMessage(this.chunk);
                    this.chunk = new Float32Array(CHUNK);
                    this.filled = 0;
                }
            }
        }

        return true;
    }
}

registerProcessor("voice-capture", VoiceCapture);
