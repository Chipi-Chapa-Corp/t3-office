import { Bot } from "grammy";
export const DEFAULT_ALLOWED_CHAT_IDS = ["-1001756869879"];
const MAX_SPEAK_TEXT_LENGTH = 1_000;
export function parseAllowedChatIds(raw) {
    if (!raw)
        return [...DEFAULT_ALLOWED_CHAT_IDS];
    const parsed = raw
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
    return parsed.length > 0 ? parsed : [...DEFAULT_ALLOWED_CHAT_IDS];
}
export class TelegramVakhterBot {
    #bot;
    #allowedChatIds;
    #speaker;
    #started = false;
    constructor(config, speaker) {
        const allowed = config.allowedChatIds && config.allowedChatIds.length > 0
            ? config.allowedChatIds
            : DEFAULT_ALLOWED_CHAT_IDS;
        this.#allowedChatIds = new Set(allowed.map((id) => id.trim()).filter((id) => id.length > 0));
        this.#speaker = speaker;
        this.#bot = new Bot(config.botToken, config.botConfig);
        this.#bot.catch((err) => {
            const msg = err.error instanceof Error ? err.error.message : String(err.error);
            process.stderr.write(`[t3-office:telegram] Bot error: ${msg}\n`);
        });
        this.#bot.use(async (ctx, next) => {
            const chatId = ctx.chat?.id;
            if (chatId === undefined || !this.#allowedChatIds.has(String(chatId))) {
                return;
            }
            await next();
        });
        this.#bot.command("vakhter", async (ctx) => {
            const replyTarget = ctx.msg.message_id;
            const directText = ctx.match.trim();
            const repliedText = (ctx.msg.reply_to_message?.text ??
                ctx.msg.reply_to_message?.caption ??
                "").trim();
            const text = directText || repliedText;
            if (text.length === 0) {
                await ctx.reply("Напиши текст после команды, например: /vakhter Привет всем!", {
                    reply_parameters: { message_id: replyTarget },
                });
                return;
            }
            if (text.length > MAX_SPEAK_TEXT_LENGTH) {
                await ctx.reply(`Текст слишком длинный (максимум ${MAX_SPEAK_TEXT_LENGTH} символов).`, {
                    reply_parameters: { message_id: replyTarget },
                });
                return;
            }
            if (!this.#speaker.isConnected()) {
                await ctx.reply("Вахтёр сейчас не в Discord-звонке.", {
                    reply_parameters: { message_id: replyTarget },
                });
                return;
            }
            const result = await this.#speaker.speakText(text);
            if (!result.ok) {
                const message = result.reason === "not_in_call"
                    ? "Вахтёр сейчас не в Discord-звонке."
                    : result.reason === "empty_text"
                        ? "Нечего озвучивать — после очистки текст пуст."
                        : `Не удалось озвучить: ${result.error ?? "ошибка TTS"}`;
                await ctx.reply(message, {
                    reply_parameters: { message_id: replyTarget },
                });
                return;
            }
            const channelSuffix = result.channelName ? ` в «${result.channelName}»` : "";
            await ctx.reply(`🔊 Озвучил${channelSuffix}.`, {
                reply_parameters: { message_id: replyTarget },
            });
        });
    }
    get bot() {
        return this.#bot;
    }
    async start() {
        if (this.#started)
            return;
        this.#started = true;
        await this.#bot.api
            .setMyCommands([
            { command: "vakhter", description: "Озвучить текст в Discord-звонке через Вахтёра" },
        ])
            .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            process.stderr.write(`[t3-office:telegram] Failed to register commands: ${msg}\n`);
        });
        void this.#bot
            .start({
            drop_pending_updates: true,
            onStart: (botInfo) => {
                process.stdout.write(`[t3-office:telegram] Bot @${botInfo.username} started (allowed chats: ${Array.from(this.#allowedChatIds).join(", ")})\n`);
            },
        })
            .catch((err) => {
            if (!this.#started)
                return;
            this.#started = false;
            const msg = err instanceof Error ? err.message : String(err);
            process.stderr.write(`[t3-office:telegram] Polling stopped with error: ${msg}\n`);
        });
    }
    async stop() {
        if (!this.#started)
            return;
        this.#started = false;
        await this.#bot.stop();
    }
}
