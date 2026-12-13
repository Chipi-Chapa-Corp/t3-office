import type { VoiceAudioIngress } from "@t3-office/protocol";

export interface DiscordVoiceBridgeConfig {
  readonly botToken: string;
  readonly guildId: string;
  readonly voiceChannelId: string;
}

export interface DiscordVoiceBridge {
  start(ingress: VoiceAudioIngress): Promise<void>;
  stop(): Promise<void>;
  playAudioStream(mp3Bytes: Uint8Array): Promise<void>;
  isSpeakerActive(discordUserId: string): boolean;
}
