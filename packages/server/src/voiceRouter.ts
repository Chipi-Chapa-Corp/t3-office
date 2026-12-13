import type { VoiceAudioIngress, VoiceSourceKind } from "@t3-office/protocol";
import type { ActiveVoiceStream } from "@t3-office/t3-bridge";
import type { HostRegistry } from "./hostRegistry.ts";

export interface VoiceSessionEmitter {
  onTranscript(payload: {
    committed: string;
    tentative: string;
    final: boolean;
    hostId: string;
    error: string | null;
  }): void;
  onStateChanged(active: boolean, targetHostId: string | null, targetZoneId: string | null): void;
}

interface ActiveSpeakerSession {
  readonly hostId: string;
  readonly zoneId: string | null;
  readonly stream: ActiveVoiceStream;
  readonly emitter: VoiceSessionEmitter;
}

export class VoiceRouter {
  readonly #hosts: HostRegistry;
  readonly #sessions = new Map<string, ActiveSpeakerSession>();

  constructor(hosts: HostRegistry) {
    this.#hosts = hosts;
  }

  createIngress(kind: VoiceSourceKind): VoiceAudioIngress {
    return {
      kind,
      onPcm16Frame: (speakerId, pcm16) => {
        this.feedPcm16(speakerId, pcm16);
      },
    };
  }

  async startSession(options: {
    speakerId: string;
    personalHostId: string | null;
    zoneHostId: string | null;
    zoneId: string | null;
    emitter: VoiceSessionEmitter;
  }): Promise<void> {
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
      return;
    }

    try {
      const stream = await adapter.startVoiceStream({
        onReady: () => {
          options.emitter.onStateChanged(true, adapter.id, options.zoneId);
        },
        onTranscript: (committed, tentative) => {
          options.emitter.onTranscript({
            committed,
            tentative,
            final: false,
            hostId: adapter.id,
            error: null,
          });
        },
        onFinished: (text) => {
          this.#sessions.delete(options.speakerId);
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
          this.#sessions.delete(options.speakerId);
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

      this.#sessions.set(options.speakerId, {
        hostId: adapter.id,
        zoneId: options.zoneId,
        stream,
        emitter: options.emitter,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      options.emitter.onTranscript({
        committed: "",
        tentative: "",
        final: true,
        hostId: adapter.id,
        error: message,
      });
      options.emitter.onStateChanged(false, null, options.zoneId);
    }
  }

  feedPcm16(speakerId: string, chunk: Uint8Array): void {
    const session = this.#sessions.get(speakerId);
    if (!session) return;
    session.stream.feedPcm16(chunk);
  }

  stopSession(speakerId: string): void {
    const session = this.#sessions.get(speakerId);
    if (!session) return;
    session.stream.finish();
  }

  abortSession(speakerId: string): void {
    const session = this.#sessions.get(speakerId);
    if (!session) return;
    this.#sessions.delete(speakerId);
    session.stream.abort();
    session.emitter.onStateChanged(false, null, session.zoneId);
  }
}
