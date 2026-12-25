import { Bot, type BotConfig, type Context } from "grammy";
import type { VakhterSpeakResult } from "../discord/vakhterSession.ts";
export declare const DEFAULT_ALLOWED_CHAT_IDS: readonly ["-1001756869879"];
export interface TelegramVakhterSpeaker {
    isConnected(): boolean;
    speakText(text: string): Promise<VakhterSpeakResult>;
}
export interface TelegramVakhterBotConfig {
    readonly botToken: string;
    readonly allowedChatIds?: readonly string[];
    readonly botConfig?: BotConfig<Context>;
}
export declare function parseAllowedChatIds(raw: string | undefined): readonly string[];
export declare class TelegramVakhterBot {
    #private;
    constructor(config: TelegramVakhterBotConfig, speaker: TelegramVakhterSpeaker);
    get bot(): Bot<Context>;
    start(): Promise<void>;
    stop(): Promise<void>;
}
