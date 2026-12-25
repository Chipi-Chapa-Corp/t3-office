import { Readable } from "node:stream";
const DEFAULT_AZURE_SPEECH_VOICE = "en-US-BrianMultilingualNeural";
const DEFAULT_AZURE_SPEECH_RATE = "+8%";
function escapeXml(raw) {
    return raw
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
export function buildAzureSsml(text, voice, rate = DEFAULT_AZURE_SPEECH_RATE) {
    const safeText = escapeXml(text.trim());
    const safeVoice = escapeXml(voice || DEFAULT_AZURE_SPEECH_VOICE);
    const langMatch = /^([a-z]{2}-[A-Z]{2})/.exec(safeVoice);
    const xmlLang = langMatch?.[1] ?? "ru-RU";
    const body = rate && rate !== "0%" && rate !== "+0%"
        ? `<prosody rate='${escapeXml(rate)}'>${safeText}</prosody>`
        : safeText;
    return `<speak version='1.0' xml:lang='${xmlLang}'><voice name='${safeVoice}'>${body}</voice></speak>`;
}
export function monoPcm16ToStereoPcm16(mono) {
    const sampleCount = Math.floor(mono.byteLength / 2);
    const out = Buffer.allocUnsafe(sampleCount * 4);
    for (let i = 0; i < sampleCount; i += 1) {
        const lo = mono[i * 2];
        const hi = mono[i * 2 + 1];
        const dst = i * 4;
        out[dst] = lo;
        out[dst + 1] = hi;
        out[dst + 2] = lo;
        out[dst + 3] = hi;
    }
    return out;
}
export function encodePcm16MonoToWav(pcm16, sampleRate = 16_000) {
    const dataBytes = pcm16.byteLength - (pcm16.byteLength % 2);
    const header = Buffer.alloc(44);
    header.write("RIFF", 0, "ascii");
    header.writeUInt32LE(36 + dataBytes, 4);
    header.write("WAVE", 8, "ascii");
    header.write("fmt ", 12, "ascii");
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36, "ascii");
    header.writeUInt32LE(dataBytes, 40);
    return Buffer.concat([header, Buffer.from(pcm16.buffer, pcm16.byteOffset, dataBytes)]);
}
export async function openAzureNeuralTtsPcm48kStereoStream(text, config, signal) {
    const startedAt = Date.now();
    const ssml = buildAzureSsml(text, config.voice, config.rate);
    const url = `https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`;
    const timeoutSignal = AbortSignal.timeout(15_000);
    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Ocp-Apim-Subscription-Key": config.key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "raw-48khz-16bit-mono-pcm",
            "User-Agent": "t3-office-vakhter",
        },
        body: ssml,
        signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
    });
    if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        throw new Error(`Azure Neural TTS HTTP ${res.status}: ${detail.slice(0, 180)}`);
    }
    const reader = res.body.getReader();
    const firstRead = await reader.read();
    const ttfbMs = Date.now() - startedAt;
    let leftoverByte = null;
    let pendingFirst = !firstRead.done && firstRead.value && firstRead.value.byteLength > 0
        ? firstRead.value
        : null;
    let readerDone = firstRead.done;
    let closed = false;
    const pushMonoChunk = (chunk, target) => {
        let working = chunk;
        if (leftoverByte !== null) {
            const merged = new Uint8Array(chunk.byteLength + 1);
            merged[0] = leftoverByte;
            merged.set(chunk, 1);
            leftoverByte = null;
            working = merged;
        }
        if (working.byteLength % 2 === 1) {
            leftoverByte = working[working.byteLength - 1];
            working = working.subarray(0, working.byteLength - 1);
        }
        if (working.byteLength === 0)
            return true;
        return target.push(monoPcm16ToStereoPcm16(working));
    };
    const onExternalAbort = () => {
        closed = true;
        void reader.cancel().catch(() => undefined);
        if (!stream.destroyed) {
            stream.destroy();
        }
    };
    let pumping = false;
    const stream = new Readable({
        read() {
            if (pumping || closed)
                return;
            pumping = true;
            void (async () => {
                try {
                    if (pendingFirst) {
                        const first = pendingFirst;
                        pendingFirst = null;
                        const keepGoing = pushMonoChunk(first, stream);
                        if (!keepGoing) {
                            pumping = false;
                            return;
                        }
                    }
                    if (readerDone) {
                        stream.push(null);
                        pumping = false;
                        return;
                    }
                    while (!closed) {
                        const { done, value } = await reader.read();
                        if (closed)
                            break;
                        if (done) {
                            readerDone = true;
                            stream.push(null);
                            break;
                        }
                        if (value && value.byteLength > 0) {
                            if (!pushMonoChunk(value, stream)) {
                                break;
                            }
                        }
                    }
                }
                catch (err) {
                    if (!closed && !signal?.aborted) {
                        stream.destroy(err instanceof Error ? err : new Error(String(err)));
                    }
                }
                finally {
                    pumping = false;
                }
            })();
        },
        destroy(err, cb) {
            closed = true;
            signal?.removeEventListener("abort", onExternalAbort);
            void reader.cancel().catch(() => undefined);
            cb(err);
        },
    });
    if (signal) {
        if (signal.aborted) {
            onExternalAbort();
        }
        else {
            signal.addEventListener("abort", onExternalAbort, { once: true });
        }
    }
    return { stream, ttfbMs };
}
