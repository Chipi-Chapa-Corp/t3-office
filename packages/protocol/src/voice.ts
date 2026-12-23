import type { VoiceSourceKind } from "./office.ts";

export const VOICE_SAMPLE_RATE = 16_000;
export const READ_ALOUD_SAMPLE_RATE = 22_050;
export const VOICE_CHANNELS = 1;
export const VOICE_MAX_CHUNK_BYTES = 64_000;

export interface VoiceAudioIngress {
  readonly kind: VoiceSourceKind;
  onPcm16Frame(speakerId: string, pcm16: Uint8Array): void;
}

export interface RoomIdentity {
  readonly externalUserId: string;
  readonly displayName: string;
  readonly voiceSource: VoiceSourceKind;
}

export interface IdentityProvider {
  resolveIdentity(): Promise<RoomIdentity>;
}
