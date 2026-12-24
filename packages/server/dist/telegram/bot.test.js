import { describe, expect, it, vi } from "vitest";
import { VakhterSession } from "../discord/vakhterSession.js";
import { DEFAULT_ALLOWED_CHAT_IDS, TelegramVakhterBot, parseAllowedChatIds, } from "./bot.js";
const TEST_BOT_INFO = {
    id: 9079545382,
    is_bot: true,
    first_name: "T3 Office Bot",
    username: "T3OfficeBot",
    can_join_groups: true,
    can_read_all_group_messages: false,
    supports_inline_queries: false,
    supports_guest_queries: false,
    needs_inline_query_location: false,
    can_connect_to_business: false,
    has_main_web_app: false,
    has_topics_enabled: false,
    has_topic_sidebar: false,
    allows_users_to_create_topics: false,
    can_manage_bots: false,
    supports_join_request_queries: false,
};
function makeChat(chatId) {
    if (chatId < 0) {
        return { id: chatId, type: "supergroup", title: "Test Group" };
    }
    return { id: chatId, type: "private", first_name: "Artem" };
}
function makeCommandUpdate(params) {
    const commandEnd = params.text.search(/\s|$/);
    const chat = makeChat(params.chatId);
    const messageId = params.messageId ?? params.updateId;
    const date = Math.floor(Date.now() / 1000);
    const replyToMessage = params.replyToText
        ? {
            message_id: messageId - 1,
            date: date - 5,
            chat,
            text: params.replyToText,
            reply_to_message: undefined,
        }
        : undefined;
    return {
        update_id: params.updateId,
        message: {
            message_id: messageId,
            date,
            chat,
            from: {
                id: 849670500,
                is_bot: false,
                first_name: "Artem",
            },
            text: params.text,
            entities: [{ type: "bot_command", offset: 0, length: commandEnd }],
            ...(replyToMessage ? { reply_to_message: replyToMessage } : {}),
        },
    };
}
function createHarness(options) {
    const playedAudio = [];
    const spokenTexts = [];
    const phases = [];
    const session = new VakhterSession({
        enabled: true,
        hosts: {
            getHostSummaries: () => [],
            getAdapter: () => null,
        },
        fallbackSynthesizeSpeech: vi.fn(async (text) => {
            spokenTexts.push(text);
            return { mimeType: "audio/wav", bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]) };
        }),
        onStatusChange: (status) => {
            phases.push(status.phase);
        },
    });
    if (options.connected) {
        session.attachChannel({
            guildId: "g1",
            channelName: "Dev Call",
            output: {
                playEncodedAudio: async (bytes, mimeType) => {
                    playedAudio.push({ bytes, mimeType });
                },
                playChime: async () => undefined,
            },
        });
    }
    const tgBot = new TelegramVakhterBot({
        botToken: "123456:test-token",
        allowedChatIds: options.allowedChatIds,
        botConfig: { botInfo: TEST_BOT_INFO },
    }, session);
    const sentMessages = [];
    tgBot.bot.api.config.use(async (_prev, method, payload) => {
        if (method === "sendMessage") {
            const p = payload;
            sentMessages.push({ chat_id: p.chat_id, text: p.text });
            return {
                ok: true,
                result: {
                    message_id: 999,
                    date: Math.floor(Date.now() / 1000),
                    chat: { id: Number(p.chat_id), type: "supergroup", title: "Test Group" },
                    text: p.text,
                },
            };
        }
        return { ok: true, result: true };
    });
    return { session, tgBot, playedAudio, spokenTexts, phases, sentMessages };
}
describe("parseAllowedChatIds", () => {
    it("falls back to default chat id when unset or empty", () => {
        expect(parseAllowedChatIds(undefined)).toEqual([...DEFAULT_ALLOWED_CHAT_IDS]);
        expect(parseAllowedChatIds("")).toEqual(["-1001756869879"]);
        expect(parseAllowedChatIds(" ,  , ")).toEqual(["-1001756869879"]);
    });
    it("parses comma-separated chat ids with whitespace trimmed", () => {
        expect(parseAllowedChatIds("-1001756869879, 123456789 ,-100999")).toEqual([
            "-1001756869879",
            "123456789",
            "-100999",
        ]);
    });
});
describe("TelegramVakhterBot", () => {
    it("speaks /vakhter text in Discord call for default allowed chat and handles @bot mention", async () => {
        const h = createHarness({ connected: true });
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 1,
            chatId: -1001756869879,
            text: "/vakhter Привет парни, через 5 минут зайду",
        }));
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 2,
            chatId: -1001756869879,
            text: "/vakhter@T3OfficeBot Всем **ку**!",
        }));
        expect(h.spokenTexts).toEqual(["Привет парни, через 5 минут зайду", "Всем ку!"]);
        expect(h.playedAudio).toHaveLength(2);
        expect(h.phases).toContain("speaking");
        expect(h.session.getStatus().phase).toBe("idle");
        expect(h.sentMessages).toEqual([
            { chat_id: -1001756869879, text: "🔊 Озвучил в «Dev Call»." },
            { chat_id: -1001756869879, text: "🔊 Озвучил в «Dev Call»." },
        ]);
        h.session.dispose();
    });
    it("ignores commands from chats outside ALLOWED_CHAT_IDS", async () => {
        const h = createHarness({
            connected: true,
            allowedChatIds: parseAllowedChatIds("-1001756869879, 4242"),
        });
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 10,
            chatId: -1009999999999,
            text: "/vakhter чужой чат",
        }));
        expect(h.spokenTexts).toEqual([]);
        expect(h.playedAudio).toHaveLength(0);
        expect(h.sentMessages).toEqual([]);
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 11,
            chatId: 4242,
            text: "/vakhter свой чат",
        }));
        expect(h.spokenTexts).toEqual(["свой чат"]);
        expect(h.playedAudio).toHaveLength(1);
        h.session.dispose();
    });
    it("replies when Vakhter is not in a Discord voice call without playing audio", async () => {
        const h = createHarness({ connected: false });
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 20,
            chatId: -1001756869879,
            text: "/vakhter Проверка связи",
        }));
        expect(h.spokenTexts).toEqual([]);
        expect(h.playedAudio).toHaveLength(0);
        expect(h.sentMessages).toEqual([
            { chat_id: -1001756869879, text: "Вахтёр сейчас не в Discord-звонке." },
        ]);
        h.session.dispose();
    });
    it("supports replying to a message with /vakhter and shows usage when text is empty", async () => {
        const h = createHarness({ connected: true });
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 30,
            chatId: -1001756869879,
            text: "/vakhter",
            replyToText: "Озвучь это сообщение",
        }));
        await h.tgBot.bot.handleUpdate(makeCommandUpdate({
            updateId: 31,
            chatId: -1001756869879,
            text: "/vakhter",
        }));
        expect(h.spokenTexts).toEqual(["Озвучь это сообщение"]);
        expect(h.sentMessages).toEqual([
            { chat_id: -1001756869879, text: "🔊 Озвучил в «Dev Call»." },
            {
                chat_id: -1001756869879,
                text: "Напиши текст после команды, например: /vakhter Привет всем!",
            },
        ]);
        h.session.dispose();
    });
});
