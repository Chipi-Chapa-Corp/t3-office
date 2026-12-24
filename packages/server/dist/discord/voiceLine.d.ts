import { VoiceConnectionStatus, type VoiceConnectionDisconnectReason } from "@discordjs/voice";
import { type RawData } from "ws";
export declare const VOICE_LINE_PATH = "/v1";
export type VoiceLineCommand = {
    readonly type: "join";
    readonly callId: number;
    readonly guildId: string;
    readonly channelId: string;
} | {
    readonly type: "rejoin";
} | {
    readonly type: "leave";
} | {
    readonly type: "speaking";
    readonly speaking: boolean;
} | {
    readonly type: "packet";
    readonly packet: Buffer;
};
export interface VoiceLineState {
    readonly status: VoiceConnectionStatus;
    readonly rejoinAttempts: number;
    readonly reason: VoiceConnectionDisconnectReason | null;
    readonly closeCode: number | null;
}
export type VoiceLineEvent = {
    readonly callId: number;
} & ({
    readonly type: "state";
    readonly state: VoiceLineState;
} | {
    readonly type: "error";
    readonly message: string;
} | {
    readonly type: "speaking";
    readonly userId: string;
    readonly speaking: boolean;
} | {
    readonly type: "packet";
    readonly userId: string;
    readonly packet: Buffer;
});
export declare function encodeVoiceLineMessage(message: VoiceLineCommand | VoiceLineEvent): Buffer;
export declare function decodeVoiceLineMessage<T extends VoiceLineCommand | VoiceLineEvent>(data: RawData): T;
export interface VoiceLine {
    retire(): void;
    stop(): Promise<void>;
}
export declare function startVoiceLine(options: {
    readonly botToken: string;
    readonly socketPath: string;
    readonly onStopped?: () => void;
}): Promise<VoiceLine>;
