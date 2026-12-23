import type { Client } from "discord.js";

const NICKNAME_PREFIX = "🔴 запись · ";
const RECORDING_NOTICE =
  /^🔴 Вахтёр записывает разговор, чтобы находить случаи, когда он не услышал\. Записи лежат только на сервере офиса и удаляются через \d+ дн\. Выключить для всех: \/vakhter record → «выключить запись»\. Не записывать себя: \/vakhter record → «не записывать меня»\.$/;
const FIRST_NOTICE_AT = Date.parse("2026-12-23T23:21:00Z");
const PAGE_SIZE = 100;

export const cleanupReport = {
  finished: false,
  botNames: [] as string[],
  deletedNotices: 0,
  channelsRead: 0,
  channelsNotReadToTheStart: 0,
  failures: [] as string[],
};

export async function cleanUpRecordingMarks(client: Client<true>): Promise<void> {
  const report = (step: string) => (err: unknown) => {
    cleanupReport.failures.push(`${step}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  };
  for (const guild of client.guilds.cache.values()) {
    const bot = await guild.members.fetchMe({ force: true });
    if (bot.nickname?.startsWith(NICKNAME_PREFIX)) {
      const name = bot.nickname.slice(NICKNAME_PREFIX.length);
      await bot.setNickname(name === client.user.displayName ? null : name).catch(report("rename"));
    }
    cleanupReport.botNames.push((await guild.members.fetchMe({ force: true })).displayName);

    for (const channel of guild.channels.cache.values()) {
      if (!channel.isVoiceBased()) continue;
      const messages = await channel.messages.fetch({ limit: PAGE_SIZE }).catch(report("read"));
      if (!messages) continue;
      cleanupReport.channelsRead += 1;
      const oldest = messages.last();
      if (messages.size === PAGE_SIZE && oldest && oldest.createdTimestamp > FIRST_NOTICE_AT) {
        cleanupReport.channelsNotReadToTheStart += 1;
      }
      for (const message of messages.values()) {
        if (message.author.id !== client.user.id || !RECORDING_NOTICE.test(message.content)) continue;
        if (await message.delete().catch(report("delete"))) cleanupReport.deletedNotices += 1;
      }
    }
  }
  cleanupReport.finished = true;
}
