const FINISH_TIMEOUT_MS = 10_000;
export class VoiceRouter {
    #hosts;
    #sessions = new Map();
    constructor(hosts) {
        this.#hosts = hosts;
    }
    hasActiveSessions() {
        return this.#sessions.size > 0;
    }
    createIngress(kind) {
        return {
            kind,
            onPcm16Frame: (speakerId, pcm16) => {
                this.feedPcm16(speakerId, pcm16);
            },
        };
    }
    async startSession(options) {
        this.abortSession(options.speakerId);
        const adapter = this.#hosts.resolveVoiceHost(options.personalHostId, options.zoneHostId);
        if (!adapter) {
            options.emitter.onTranscript({
                committed: "",
                tentative: "",
                final: true,
                hostId: "",
                error: "No connected T3 Code host available for voice input.",
            });
            options.emitter.onStateChanged(false, null, options.zoneId);
            return false;
        }
        const session = {
            hostId: adapter.id,
            zoneId: options.zoneId,
            stream: null,
            emitter: options.emitter,
            pendingChunks: [],
            pendingFinish: false,
            finishTimer: null,
            aborted: false,
        };
        this.#sessions.set(options.speakerId, session);
        try {
            const stream = await adapter.startVoiceStream({
                onReady: () => {
                    if (session.aborted || this.#sessions.get(options.speakerId) !== session)
                        return;
                    options.emitter.onStateChanged(true, adapter.id, options.zoneId);
                },
                onTranscript: (committed, tentative) => {
                    if (session.aborted || this.#sessions.get(options.speakerId) !== session)
                        return;
                    options.emitter.onTranscript({
                        committed,
                        tentative,
                        final: false,
                        hostId: adapter.id,
                        error: null,
                    });
                },
                onFinished: (text) => {
                    if (session.finishTimer) {
                        clearTimeout(session.finishTimer);
                        session.finishTimer = null;
                    }
                    if (this.#sessions.get(options.speakerId) === session) {
                        this.#sessions.delete(options.speakerId);
                    }
                    if (session.aborted)
                        return;
                    options.emitter.onTranscript({
                        committed: text,
                        tentative: "",
                        final: true,
                        hostId: adapter.id,
                        error: null,
                    });
                    options.emitter.onStateChanged(false, null, options.zoneId);
                },
                onError: (message) => {
                    if (session.finishTimer) {
                        clearTimeout(session.finishTimer);
                        session.finishTimer = null;
                    }
                    if (this.#sessions.get(options.speakerId) === session) {
                        this.#sessions.delete(options.speakerId);
                    }
                    if (session.aborted)
                        return;
                    options.emitter.onTranscript({
                        committed: "",
                        tentative: "",
                        final: true,
                        hostId: adapter.id,
                        error: message,
                    });
                    options.emitter.onStateChanged(false, null, options.zoneId);
                },
            });
            if (session.aborted || this.#sessions.get(options.speakerId) !== session) {
                stream.abort();
                return false;
            }
            session.stream = stream;
            for (const chunk of session.pendingChunks) {
                stream.feedPcm16(chunk);
            }
            session.pendingChunks.length = 0;
            if (session.pendingFinish) {
                stream.finish();
            }
            return true;
        }
        catch (err) {
            if (this.#sessions.get(options.speakerId) === session) {
                this.#sessions.delete(options.speakerId);
            }
            if (session.aborted) {
                return false;
            }
            const message = err instanceof Error ? err.message : String(err);
            options.emitter.onTranscript({
                committed: "",
                tentative: "",
                final: true,
                hostId: adapter.id,
                error: message,
            });
            options.emitter.onStateChanged(false, null, options.zoneId);
            return false;
        }
    }
    feedPcm16(speakerId, chunk) {
        const session = this.#sessions.get(speakerId);
        if (!session || session.aborted || session.pendingFinish)
            return;
        if (!session.stream) {
            session.pendingChunks.push(Uint8Array.from(chunk));
            return;
        }
        session.stream.feedPcm16(chunk);
    }
    stopSession(speakerId) {
        const session = this.#sessions.get(speakerId);
        if (!session || session.aborted)
            return;
        if (session.finishTimer === null) {
            session.finishTimer = setTimeout(() => {
                session.finishTimer = null;
                if (session.aborted || this.#sessions.get(speakerId) !== session)
                    return;
                session.aborted = true;
                this.#sessions.delete(speakerId);
                session.stream?.abort();
                session.emitter.onTranscript({
                    committed: "",
                    tentative: "",
                    final: true,
                    hostId: session.hostId,
                    error: "Voice transcription timed out.",
                });
                session.emitter.onStateChanged(false, null, session.zoneId);
            }, FINISH_TIMEOUT_MS);
        }
        if (!session.stream) {
            session.pendingFinish = true;
            return;
        }
        session.stream.finish();
    }
    abortSession(speakerId) {
        const session = this.#sessions.get(speakerId);
        if (!session)
            return;
        if (session.finishTimer) {
            clearTimeout(session.finishTimer);
            session.finishTimer = null;
        }
        session.aborted = true;
        session.pendingChunks.length = 0;
        this.#sessions.delete(speakerId);
        session.stream?.abort();
        session.emitter.onStateChanged(false, null, session.zoneId);
    }
}
