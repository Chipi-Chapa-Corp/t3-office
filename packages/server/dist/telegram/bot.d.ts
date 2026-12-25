import { Bot, type BotConfig, type Context } from "grammy";
import type { VakhterSession } from "../discord/vakhterSession.ts";
export declare const DEFAULT_ALLOWED_CHAT_IDS: readonly ["-1001756869879"];
export interface TelegramVakhterBotConfig {
    readonly botToken: string;
    readonly allowedChatIds?: readonly string[];
    readonly botConfig?: BotConfig<Context>;
}
export declare function parseAllowedChatIds(raw: string | undefined): readonly string[];
export declare class TelegramVakhterBot {
    #private;
    constructor(config: TelegramVakhterBotConfig, speaker: Pick<VakhterSession, "speakText">);
    get bot(): Bot<Context>;
    start(): Promise<void>;
    stop(): Promise<void>;
}
