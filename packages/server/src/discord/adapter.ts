import type { Readable } from "node:stream";
import type { VoiceAudioIngress } from "@t3-office/protocol";
import type { IntercomChimeKind } from "./audioPcm.ts";

export interface DiscordVoiceBridgeConfig {
  readonly botToken: string;
  readonly clientId?: string;
  readonly guildId?: string;
  readonly preferredHostId?: string;
  readonly allowedUserIds?: readonly string[];
  readonly allowCloudStt?: boolean;
  readonly voiceStateFile?: string;
}

export interface DiscordVoiceOutput {
  playEncodedAudio(bytes: Uint8Array, mimeType: string): Promise<void>;
  playPcm48kStereoStream?(stream: Readable): Promise<void>;
  playChime(kind: IntercomChimeKind): Promise<void>;
  startListeningKeepalive?(): void;
  stopListeningKeepalive?(): void;
}

export interface DiscordVoiceBridge {
  start(ingress?: VoiceAudioIngress): Promise<void>;
  stop(): Promise<void>;
  playAudioStream(mp3Bytes: Uint8Array): Promise<void>;
  isSpeakerActive(discordUserId: string): boolean;
  isConnected(): boolean;
  getChannelName(): string | null;
  isUserInVoiceChannel(discordUserId: string): boolean;
  startUserDictation(
    discordUserId: string,
    onPcm16: (pcm16: Uint8Array) => void,
    onEnded?: () => void,
  ): () => void;
}
