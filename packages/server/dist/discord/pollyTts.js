import crypto from "node:crypto";
import { Readable } from "node:stream";
const POLLY_INPUT_SAMPLE_RATE = 16_000;
const MAX_POLLY_CHARS = 2_900;
const WARM_IDLE_MS = 40_000;
const POLLY_REQUEST_TIMEOUT_MS = 15_000;
let lastPollyUsedAt = 0;
function hmacSha256(key, message) {
    return crypto.createHmac("sha256", key).update(message, "utf8").digest();
}
function sha256Hex(data) {
    return crypto.createHash("sha256").update(data).digest("hex");
}
function formatAmzDate(date) {
    const iso = date.toISOString();
    const dateStamp = `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}`;
    const timeStamp = `${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}`;
    return { amzDate: `${dateStamp}T${timeStamp}Z`, dateStamp };
}
export function signPollyHeaders(body, options) {
    const { amzDate, dateStamp } = formatAmzDate(options.now ?? new Date());
    const payloadHash = sha256Hex(body);
    const canonicalHeaders = `content-type:application/json\nhost:${options.host}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = "content-type;host;x-amz-date";
    const canonicalRequest = `POST\n/v1/speech\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
    const scope = `${dateStamp}/${options.region}/polly/aws4_request`;
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256Hex(canonicalRequest)}`;
    const kDate = hmacSha256(`AWS4${options.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, options.region);
    const kService = hmacSha256(kRegion, "polly");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
        .createHmac("sha256", kSigning)
        .update(stringToSign, "utf8")
        .digest("hex");
    return {
        "Content-Type": "application/json",
        "X-Amz-Date": amzDate,
        Authorization: `AWS4-HMAC-SHA256 Credential=${options.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    };
}
export function splitPollyText(text, limit = MAX_POLLY_CHARS) {
    let clean = text.trim();
    if (clean.length === 0)
        return [];
    if (clean.length <= limit)
        return [clean];
    const parts = [];
    while (clean.length > limit) {
        let cut = clean.lastIndexOf(" ", limit);
        if (cut <= 0)
            cut = limit;
        parts.push(clean.slice(0, cut).trim());
        clean = clean.slice(cut).trim();
    }
    if (clean.length > 0) {
        parts.push(clean);
    }
    return parts;
}
export class Upsampler16kMonoTo48kStereo {
    #carryByte = null;
    #hasPrev = false;
    #prev = 0;
    feed(chunk) {
        if (chunk.byteLength === 0)
            return Buffer.alloc(0);
        let working = chunk;
        if (this.#carryByte !== null) {
            const merged = new Uint8Array(chunk.byteLength + 1);
            merged[0] = this.#carryByte;
            merged.set(chunk, 1);
            this.#carryByte = null;
            working = merged;
        }
        if (working.byteLength % 2 === 1) {
            this.#carryByte = working[working.byteLength - 1];
            working = working.subarray(0, working.byteLength - 1);
        }
        const sampleCount = working.byteLength / 2;
        if (sampleCount === 0)
            return Buffer.alloc(0);
        const view = new DataView(working.buffer, working.byteOffset, working.byteLength);
        const out = Buffer.allocUnsafe(sampleCount * 3 * 4);
        let dst = 0;
        for (let i = 0; i < sampleCount; i += 1) {
            const cur = view.getInt16(i * 2, true);
            let s0;
            let s1;
            if (!this.#hasPrev) {
                s0 = cur;
                s1 = cur;
                this.#hasPrev = true;
            }
            else {
                s0 = Math.round((2 * this.#prev + cur) / 3);
                s1 = Math.round((this.#prev + 2 * cur) / 3);
            }
            this.#prev = cur;
            out.writeInt16LE(s0, dst);
            out.writeInt16LE(s0, dst + 2);
            out.writeInt16LE(s1, dst + 4);
            out.writeInt16LE(s1, dst + 6);
            out.writeInt16LE(cur, dst + 8);
            out.writeInt16LE(cur, dst + 10);
            dst += 12;
        }
        return out;
    }
}
export function warmPollyConnection(config, force = false) {
    const now = Date.now();
    if (!force && lastPollyUsedAt > 0 && now - lastPollyUsedAt < WARM_IDLE_MS) {
        return;
    }
    lastPollyUsedAt = now;
    const host = `polly.${config.region}.amazonaws.com`;
    void fetch(`https://${host}/`, {
        method: "HEAD",
        signal: AbortSignal.timeout(3_000),
    }).catch(() => undefined);
}
function buildRequestSignal(externalSignal) {
    const timeoutSignal = AbortSignal.timeout(POLLY_REQUEST_TIMEOUT_MS);
    if (!externalSignal)
        return timeoutSignal;
    return AbortSignal.any([externalSignal, timeoutSignal]);
}
async function fetchPollyPiece(piece, config, signal) {
    const host = `polly.${config.region}.amazonaws.com`;
    const url = `https://${host}/v1/speech`;
    const body = Buffer.from(JSON.stringify({
        Engine: config.engine,
        OutputFormat: "pcm",
        SampleRate: String(POLLY_INPUT_SAMPLE_RATE),
        Text: piece,
        VoiceId: config.voice,
    }), "utf8");
    const headers = signPollyHeaders(body, {
        host,
        region: config.region,
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
    });
    const res = await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: buildRequestSignal(signal),
    });
    if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        throw new Error(`Amazon Polly HTTP ${res.status}: ${detail.slice(0, 180)}`);
    }
    return res.body.getReader();
}
export async function openPollyTtsPcm48kStereoStream(text, config, signal) {
    const pieces = splitPollyText(text);
    if (pieces.length === 0) {
        return { stream: Readable.from([]), ttfbMs: 0 };
    }
    const startedAt = Date.now();
    let pieceIndex = 0;
    let activeReader = await fetchPollyPiece(pieces[0], config, signal);
    const firstRead = await activeReader.read();
    const ttfbMs = Date.now() - startedAt;
    lastPollyUsedAt = Date.now();
    const upsampler = new Upsampler16kMonoTo48kStereo();
    let pendingFirst = !firstRead.done && firstRead.value && firstRead.value.byteLength > 0
        ? firstRead.value
        : null;
    let currentReaderDone = firstRead.done;
    let closed = false;
    let pumping = false;
    const cancelReader = () => {
        closed = true;
        const reader = activeReader;
        activeReader = null;
        if (reader) {
            void reader.cancel().catch(() => undefined);
        }
    };
    const onExternalAbort = () => {
        cancelReader();
        if (!stream.destroyed) {
            stream.destroy();
        }
    };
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
                        const pcm48 = upsampler.feed(first);
                        if (pcm48.byteLength > 0 && !stream.push(pcm48)) {
                            pumping = false;
                            return;
                        }
                    }
                    while (!closed) {
                        if (signal?.aborted) {
                            cancelReader();
                            stream.push(null);
                            break;
                        }
                        if (currentReaderDone || !activeReader) {
                            pieceIndex += 1;
                            if (pieceIndex >= pieces.length) {
                                lastPollyUsedAt = Date.now();
                                stream.push(null);
                                break;
                            }
                            activeReader = await fetchPollyPiece(pieces[pieceIndex], config, signal);
                            currentReaderDone = false;
                        }
                        const { done, value } = await activeReader.read();
                        if (closed)
                            break;
                        if (done) {
                            currentReaderDone = true;
                            activeReader = null;
                            continue;
                        }
                        if (value && value.byteLength > 0) {
                            const pcm48 = upsampler.feed(value);
                            if (pcm48.byteLength > 0 && !stream.push(pcm48)) {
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
            signal?.removeEventListener("abort", onExternalAbort);
            cancelReader();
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
