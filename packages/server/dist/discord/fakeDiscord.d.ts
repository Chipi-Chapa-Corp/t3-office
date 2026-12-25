export declare const GUILD_ID = "200000000000000001";
export declare const CHANNEL_ID = "300000000000000001";
export interface VoicePacket {
    readonly at: number;
    readonly sequence: number;
    readonly timestamp: number;
    readonly opus: Buffer;
}
export interface FakeDiscord {
    readonly api: string;
    readonly callEvents: readonly string[];
    readonly heard: readonly VoicePacket[];
    voicePackets(): number;
    hangUpEveryone(): void;
    command(name: string, subcommand: string): void;
    close(): void;
}
export declare function startFakeDiscord(isBotInCall: boolean): Promise<FakeDiscord>;
