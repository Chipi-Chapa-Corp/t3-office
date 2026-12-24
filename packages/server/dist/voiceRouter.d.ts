import type { VoiceAudioIngress, VoiceSourceKind } from "@t3-office/protocol";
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
export declare class VoiceRouter {
    #private;
    constructor(hosts: HostRegistry);
    hasActiveSessions(): boolean;
    createIngress(kind: VoiceSourceKind): VoiceAudioIngress;
    startSession(options: {
        speakerId: string;
        personalHostId: string | null;
        zoneHostId: string | null;
        zoneId: string | null;
        emitter: VoiceSessionEmitter;
    }): Promise<boolean>;
    feedPcm16(speakerId: string, chunk: Uint8Array): void;
    stopSession(speakerId: string): void;
    abortSession(speakerId: string): void;
}
