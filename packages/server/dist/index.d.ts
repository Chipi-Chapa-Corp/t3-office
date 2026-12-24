import { type VakhterPhase } from "@t3-office/protocol";
import { HostRegistry } from "./hostRegistry.ts";
import { OfficeState } from "./officeState.ts";
import { type AzureSpeechConfig } from "./discord/azureSpeech.ts";
import { type PollyTtsConfig } from "./discord/pollyTts.ts";
import { type CallRecorderOptions } from "./discord/callRecorder.ts";
export interface OfficeServerOptions {
    readonly discordClientId?: string;
    readonly discordClientSecret?: string;
    readonly discordBotToken?: string;
    readonly discordGuildId?: string;
    readonly telegramBotToken?: string;
    readonly telegramAllowedChatIds?: readonly string[];
    readonly vakhterHostId?: string;
    readonly vakhterAllowedUsers?: readonly string[];
    readonly pollyTts?: PollyTtsConfig | null;
    readonly callRecording?: CallRecorderOptions | null;
    readonly azureSpeech?: AzureSpeechConfig | null;
    readonly port: number;
    readonly host?: string;
    readonly roomName?: string;
    readonly demoMode?: boolean;
    readonly pinAllByDefault?: boolean;
    readonly tunnelSecret?: string;
    readonly initialT3Url?: string;
    readonly initialT3Token?: string;
    readonly initialT3Name?: string;
    readonly initialT3OwnerName?: string;
    readonly disconnectCleanupGraceMs?: number;
    readonly staticWebDir?: string;
    readonly stateFile?: string;
    readonly allowPrivateHosts?: boolean;
    readonly mcpToken?: string;
    readonly requireDiscordAuth?: boolean;
    readonly publicOrigin?: string;
}
export interface RunningOfficeServer {
    readonly port: number;
    readonly hosts: HostRegistry;
    readonly office: OfficeState;
    getActivityPhase(): VakhterPhase;
    close(options?: {
        readonly stayInVoiceChannel: boolean;
    }): Promise<void>;
}
export declare function startOfficeServer(options: OfficeServerOptions): Promise<RunningOfficeServer>;
