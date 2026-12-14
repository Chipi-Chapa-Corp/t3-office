import { Readable } from "node:stream";
import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  GuildMember,
  MessageFlags,
  REST,
  Routes,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type VoiceBasedChannel,
} from "discord.js";
import {
  AudioPlayerStatus,
  EndBehaviorType,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionDisconnectReason,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type VoiceConnection,
} from "@discordjs/voice";
import prism from "prism-media";
import type { DiscordVoiceBridge, DiscordVoiceBridgeConfig } from "./adapter.ts";
import {
  downsample48kStereoTo16kMono,
  generateIntercomChimePcm48kStereo,
  type IntercomChimeKind,
} from "./audioPcm.ts";
import type { VakhterSession } from "./vakhterSession.ts";

const MAX_UTTERANCE_PCM48_BYTES = 48_000 * 4 * 45;
const SILENCE_END_DURATION_MS = 700;
const PLAYBACK_TIMEOUT_MS = 90_000;
const SILENCE_OPUS_FRAME = Buffer.from([0xf8, 0xff, 0xfe]);

export interface DictationSinkEntry {
  readonly onPcm16: (pcm16: Uint8Array) => void;
  readonly onEnded?: () => void;
}

export class PerSpeakerDictationRouter {
  readonly #sinks = new Map<string, DictationSinkEntry>();

  register(discordUserId: string, entry: DictationSinkEntry): () => void {
    const prev = this.#sinks.get(discordUserId);
    if (prev) {
      this.#sinks.delete(discordUserId);
      prev.onEnded?.();
    }
    this.#sinks.set(discordUserId, entry);
    return () => {
      if (this.#sinks.get(discordUserId) === entry) {
        this.#sinks.delete(discordUserId);
      }
    };
  }

  has(discordUserId: string): boolean {
    return this.#sinks.has(discordUserId);
  }

  routePcm48kStereo(discordUserId: string, pcm48kStereo: Uint8Array): boolean {
    const sink = this.#sinks.get(discordUserId);
    if (!sink) return false;
    const pcm16 = downsample48kStereoTo16kMono(pcm48kStereo);
    if (pcm16.byteLength > 0) {
      sink.onPcm16(pcm16);
    }
    return true;
  }

  clearAll(): void {
    const entries = Array.from(this.#sinks.values());
    this.#sinks.clear();
    for (const entry of entries) {
      entry.onEnded?.();
    }
  }
}

function concatUint8Arrays(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) {
    total += c.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export interface VoiceStateParticipantLike {
  readonly id: string;
  readonly channelId: string | null;
  readonly member?: { readonly user?: { readonly bot?: boolean } | null } | null;
}

export function countHumansInVoiceChannel(
  voiceStates: Iterable<VoiceStateParticipantLike>,
  channelId: string,
  botUserId: string | null,
): number {
  let humans = 0;
  for (const vs of voiceStates) {
    if (vs.channelId !== channelId) continue;
    if (botUserId && vs.id === botUserId) continue;
    if (vs.member?.user?.bot) continue;
    humans += 1;
  }
  return humans;
}

const VAKHTER_COMMAND = new SlashCommandBuilder()
  .setName("vakhter")
  .setDescription("Управление голосовым Вахтёром T3 Office")
  .addSubcommand((sub) =>
    sub.setName("join").setDescription("Позвать Вахтёра в текущий голосовой канал"),
  )
  .addSubcommand((sub) =>
    sub.setName("leave").setDescription("Отпустить Вахтёра из голосового канала"),
  )
  .addSubcommand((sub) =>
    sub.setName("reset").setDescription("Сбросить чат Вахтёра в T3 Code"),
  )
  .addSubcommand((sub) =>
    sub.setName("status").setDescription("Показать статус Вахтёра и подключённого T3"),
  );

export class DiscordVakhterBot implements DiscordVoiceBridge {
  readonly #config: DiscordVoiceBridgeConfig;
  readonly #session: VakhterSession;
  readonly #client: Client;
  readonly #activeSpeakers = new Set<string>();
  readonly #activeSubscriptions = new Set<string>();
  readonly #activeVakhterCleanups = new Map<string, () => void>();
  readonly #dictationRouter = new PerSpeakerDictationRouter();
  readonly #dictationStreamCleanups = new Map<string, () => void>();
  #connection: VoiceConnection | null = null;
  #player: AudioPlayer | null = null;
  #currentGuildId: string | null = null;
  #currentChannelId: string | null = null;
  #currentChannelName: string | null = null;
  #playbackChain: Promise<void> = Promise.resolve();
  #started = false;

  constructor(config: DiscordVoiceBridgeConfig, session: VakhterSession) {
    this.#config = config;
    this.#session = session;
    this.#client = new Client({
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
    });
  }

  async start(): Promise<void> {
    if (this.#started) return;
    this.#started = true;

    this.#client.once(Events.ClientReady, (readyClient) => {
      process.stdout.write(
        `[t3-office:vakhter] Discord bot logged in as ${readyClient.user.tag} (DAVE E2EE enabled)\n`,
      );
      void this.#registerCommands(readyClient.application.id);
      void this.#reconcileExistingVoicePresence(readyClient.user.id);
    });

    this.#client.on(Events.InteractionCreate, (interaction) => {
      if (!interaction.isChatInputCommand()) return;
      if (interaction.commandName !== "vakhter") return;
      void this.#handleSlashCommand(interaction);
    });

    this.#client.on(Events.VoiceStateUpdate, (oldState, newState) => {
      if (!this.#connection) return;
      if (newState.guild.id !== this.#connection.joinConfig.guildId) return;
      const botUserId = this.#client.user?.id ?? null;
      let channelId = this.#currentChannelId ?? this.#connection.joinConfig.channelId;
      if (!channelId) return;

      if (botUserId && newState.id === botUserId) {
        if (!newState.channelId) {
          process.stdout.write("[t3-office:vakhter] Bot was disconnected from voice channel\n");
          this.#leaveChannel();
          return;
        }
        if (newState.channelId !== channelId) {
          this.#currentChannelId = newState.channelId;
          channelId = newState.channelId;
          const movedChannel = newState.guild.channels.cache.get(channelId);
          if (
            movedChannel &&
            (movedChannel.type === ChannelType.GuildVoice ||
              movedChannel.type === ChannelType.GuildStageVoice)
          ) {
            this.#currentChannelName = movedChannel.name;
            this.#session.updateChannelName(movedChannel.name);
          }
        }
      }

      if (oldState.channelId !== channelId && newState.channelId !== channelId) {
        return;
      }

      const humans = countHumansInVoiceChannel(
        newState.guild.voiceStates.cache.values(),
        channelId,
        botUserId,
      );
      if (humans === 0) {
        process.stdout.write("[t3-office:vakhter] Voice channel is empty, leaving\n");
        this.#leaveChannel();
      }
    });

    await this.#client.login(this.#config.botToken);
  }

  async stop(): Promise<void> {
    if (!this.#started) return;
    this.#started = false;
    this.#leaveChannel();
    await this.#client.destroy();
  }

  async playAudioStream(mp3Bytes: Uint8Array): Promise<void> {
    await this.#playEncodedAudio(mp3Bytes, "audio/mpeg");
  }

  isSpeakerActive(discordUserId: string): boolean {
    return this.#activeSpeakers.has(discordUserId);
  }

  isConnected(): boolean {
    return this.#connection !== null && this.#currentChannelId !== null;
  }

  getChannelName(): string | null {
    return this.#currentChannelName;
  }

  isUserInVoiceChannel(discordUserId: string): boolean {
    if (!this.#currentGuildId || !this.#currentChannelId) return false;
    const guild = this.#client.guilds.cache.get(this.#currentGuildId);
    if (!guild) return false;
    const vs = guild.voiceStates.cache.get(discordUserId);
    return vs?.channelId === this.#currentChannelId;
  }

  startUserDictation(
    discordUserId: string,
    onPcm16: (pcm16: Uint8Array) => void,
    onEnded?: () => void,
  ): () => void {
    const conn = this.#connection;
    if (!conn) {
      onEnded?.();
      return () => undefined;
    }

    const existingVakhter = this.#activeVakhterCleanups.get(discordUserId);
    if (existingVakhter) {
      existingVakhter();
    }

    const prevStreamCleanup = this.#dictationStreamCleanups.get(discordUserId);
    if (prevStreamCleanup) {
      prevStreamCleanup();
      this.#dictationStreamCleanups.delete(discordUserId);
    }

    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let activeOpus: ReturnType<typeof conn.receiver.subscribe> | null = null;
    let activeDecoder: prism.opus.Decoder | null = null;

    const teardownStream = () => {
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (activeOpus) {
        try {
          activeOpus.destroy();
        } catch {
          void 0;
        }
        activeOpus = null;
      }
      if (activeDecoder) {
        try {
          activeDecoder.destroy();
        } catch {
          void 0;
        }
        activeDecoder = null;
      }
    };

    const attachDictationStream = () => {
      if (stopped || this.#connection !== conn || !this.#dictationRouter.has(discordUserId)) {
        return;
      }
      teardownStream();
      try {
        const opusStream = conn.receiver.subscribe(discordUserId, {
          end: { behavior: EndBehaviorType.Manual },
        });
        const decoder = new prism.opus.Decoder({
          rate: 48_000,
          channels: 2,
          frameSize: 960,
        });
        activeOpus = opusStream;
        activeDecoder = decoder;

        const scheduleRestart = (source: string, err: Error) => {
          process.stderr.write(
            `[t3-office:vakhter] Dictation ${source} error for ${discordUserId}: ${err.message}\n`,
          );
          teardownStream();
          if (!stopped && this.#connection === conn && this.#dictationRouter.has(discordUserId)) {
            retryTimer = setTimeout(() => {
              retryTimer = null;
              attachDictationStream();
            }, 80);
          }
        };

        decoder.on("data", (buf: Buffer) => {
          if (stopped) return;
          this.#dictationRouter.routePcm48kStereo(
            discordUserId,
            new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
          );
        });
        decoder.on("error", (err: Error) => scheduleRestart("decoder", err));
        opusStream.on("error", (err: Error) => scheduleRestart("opusStream", err));
        opusStream.pipe(decoder);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(
          `[t3-office:vakhter] Failed to start dictation stream for ${discordUserId}: ${msg}\n`,
        );
      }
    };

    const unregister = this.#dictationRouter.register(discordUserId, {
      onPcm16,
      onEnded: () => {
        stopped = true;
        teardownStream();
        this.#dictationStreamCleanups.delete(discordUserId);
        onEnded?.();
      },
    });

    const stopAll = () => {
      if (stopped) return;
      stopped = true;
      unregister();
      teardownStream();
      if (this.#dictationStreamCleanups.get(discordUserId) === stopAll) {
        this.#dictationStreamCleanups.delete(discordUserId);
      }
    };

    this.#dictationStreamCleanups.set(discordUserId, stopAll);
    attachDictationStream();
    return stopAll;
  }

  async #registerCommands(applicationId: string): Promise<void> {
    const rest = new REST({ version: "10" }).setToken(this.#config.botToken);
    const body = [VAKHTER_COMMAND.toJSON()];
    try {
      if (this.#config.guildId) {
        await rest.put(
          Routes.applicationGuildCommands(applicationId, this.#config.guildId),
          { body },
        );
      } else {
        await rest.put(Routes.applicationCommands(applicationId), { body });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[t3-office:vakhter] Failed to register /vakhter command: ${msg}\n`);
    }
  }

  async #handleSlashCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const sub = interaction.options.getSubcommand();
    if (sub === "join") {
      const member = interaction.member;
      const voiceChannel =
        member instanceof GuildMember ? member.voice.channel : null;
      if (!voiceChannel) {
        await interaction.reply({
          content: "Сначала зайди в голосовой канал, чтобы позвать Вахтёра.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        await this.#joinChannel(voiceChannel);
        await interaction.editReply(
          `Вахтёр зашёл в **${voiceChannel.name}** (DAVE E2EE). Скажи «вахтёр … отправляйся».`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await interaction.editReply(`Не удалось зайти в канал: ${msg}`);
      }
      return;
    }

    if (sub === "leave") {
      this.#leaveChannel();
      await interaction.reply({
        content: "Вахтёр вышел из голосового канала.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === "reset") {
      this.#session.resetThread();
      await interaction.reply({
        content: "Чат Вахтёра в T3 сброшен — следующий запрос откроет новый тред.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === "status") {
      const st = this.#session.getStatus();
      const lines = [
        `Статус: **${st.phase}**`,
        `Канал: ${st.channelName ?? "не в звонке"}`,
        `T3 хост: ${st.hostId ?? "не найден"}`,
        `Тред: ${st.threadId ?? "ещё не создан"}`,
        ...(st.lastError ? [`Ошибка: ${st.lastError}`] : []),
      ];
      await interaction.reply({
        content: lines.join("\n"),
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  async #reconcileExistingVoicePresence(botUserId: string): Promise<void> {
    if (this.#connection) return;
    for (const guild of this.#client.guilds.cache.values()) {
      const botVoiceState = guild.voiceStates.cache.get(botUserId);
      const existingChannel = botVoiceState?.channel ?? null;
      if (!existingChannel) continue;

      const humans = countHumansInVoiceChannel(
        guild.voiceStates.cache.values(),
        existingChannel.id,
        botUserId,
      );
      if (humans > 0) {
        process.stdout.write(
          `[t3-office:vakhter] Re-attaching to existing voice channel ${existingChannel.name} (${humans} human(s))\n`,
        );
        try {
          await this.#joinChannel(existingChannel);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          process.stderr.write(
            `[t3-office:vakhter] Failed to re-attach to ${existingChannel.name}: ${msg}\n`,
          );
        }
        return;
      }

      process.stdout.write(
        `[t3-office:vakhter] Clearing stale empty voice presence in ${existingChannel.name}\n`,
      );
      try {
        const stale = joinVoiceChannel({
          channelId: existingChannel.id,
          guildId: guild.id,
          adapterCreator: guild.voiceAdapterCreator,
          selfDeaf: false,
          selfMute: false,
          daveEncryption: true,
        });
        stale.destroy();
      } catch {
        void 0;
      }
    }
  }

  async #joinChannel(channel: VoiceBasedChannel): Promise<void> {
    this.#leaveChannel();

    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: false,
      daveEncryption: true,
    });

    const player = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause },
    });
    player.on("error", (err) => {
      process.stderr.write(`[t3-office:vakhter] Audio player error: ${err.message}\n`);
    });
    connection.on("error", (err) => {
      process.stderr.write(`[t3-office:vakhter] Voice connection error: ${err.message}\n`);
    });
    connection.subscribe(player);

    this.#connection = connection;
    this.#player = player;
    this.#currentGuildId = channel.guild.id;
    this.#currentChannelId = channel.id;
    this.#currentChannelName = channel.name;

    connection.on(VoiceConnectionStatus.Disconnected, async (_oldState, newState) => {
      if (this.#connection !== connection) return;
      if (
        newState.reason === VoiceConnectionDisconnectReason.WebSocketClose &&
        newState.closeCode === 4014
      ) {
        try {
          await Promise.race([
            entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
            entersState(connection, VoiceConnectionStatus.Ready, 5_000),
          ]);
        } catch {
          if (this.#connection === connection) {
            process.stderr.write("[t3-office:vakhter] Voice WebSocket closed (4014), leaving\n");
            this.#leaveChannel();
          }
        }
        return;
      }

      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 10_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 10_000),
          entersState(connection, VoiceConnectionStatus.Ready, 10_000),
        ]);
      } catch {
        if (this.#connection !== connection) return;
        if (connection.rejoinAttempts < 5) {
          try {
            connection.rejoin();
            await entersState(connection, VoiceConnectionStatus.Ready, 10_000);
            return;
          } catch {
            void 0;
          }
        }
        if (this.#connection === connection) {
          process.stderr.write("[t3-office:vakhter] Voice connection disconnected, leaving\n");
          this.#leaveChannel();
        }
      }
    });

    connection.on(VoiceConnectionStatus.Destroyed, () => {
      if (this.#connection === connection) {
        this.#connection = null;
        this.#player = null;
        this.#currentGuildId = null;
        this.#currentChannelId = null;
        this.#currentChannelName = null;
        this.#stopAllDictations();
        this.#activeSpeakers.clear();
        this.#activeSubscriptions.clear();
        this.#activeVakhterCleanups.clear();
        this.#session.detachChannel();
      }
    });

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    } catch (err) {
      if (this.#connection === connection) {
        this.#leaveChannel();
      }
      throw err;
    }

    try {
      connection.playOpusPacket(SILENCE_OPUS_FRAME);
    } catch {
      void 0;
    }

    process.stdout.write(`[t3-office:vakhter] Joined voice channel ${channel.name}\n`);
    this.#attachReceiver(connection, channel);
    this.#session.attachChannel({
      guildId: channel.guild.id,
      channelName: channel.name,
      output: {
        playEncodedAudio: (bytes, mimeType) => this.#playEncodedAudio(bytes, mimeType),
        playChime: (kind) => this.#playChime(kind),
      },
    });
  }

  #attachReceiver(connection: VoiceConnection, channel: VoiceBasedChannel): void {
    const receiver = connection.receiver;

    receiver.speaking.on("start", (userId) => {
      if (userId === this.#client.user?.id) return;
      const member = channel.guild.members.cache.get(userId);
      if (member?.user.bot) return;

      const speakerName =
        member?.displayName ?? member?.user.username ?? `User-${userId.slice(-4)}`;
      this.#activeSpeakers.add(userId);
      this.#session.setSpeakerActive(userId, speakerName, true);

      if (this.#dictationRouter.has(userId)) return;
      if (this.#activeSubscriptions.has(userId)) return;
      this.#activeSubscriptions.add(userId);

      const startedAt = Date.now();
      let opusStream: ReturnType<typeof receiver.subscribe>;
      let decoder: prism.opus.Decoder;
      try {
        opusStream = receiver.subscribe(userId, {
          end: {
            behavior: EndBehaviorType.AfterSilence,
            duration: SILENCE_END_DURATION_MS,
          },
        });
        decoder = new prism.opus.Decoder({
          rate: 48_000,
          channels: 2,
          frameSize: 960,
        });
      } catch (err) {
        this.#activeSubscriptions.delete(userId);
        this.#activeSpeakers.delete(userId);
        this.#session.setSpeakerActive(userId, speakerName, false);
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`[t3-office:vakhter] Failed to subscribe/decode speaker: ${msg}\n`);
        return;
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      let finished = false;

      const cleanup = (emit: boolean) => {
        if (finished) return;
        finished = true;
        this.#activeSubscriptions.delete(userId);
        if (this.#activeVakhterCleanups.get(userId) === cancelWithoutEmit) {
          this.#activeVakhterCleanups.delete(userId);
        }
        this.#activeSpeakers.delete(userId);
        this.#session.setSpeakerActive(userId, speakerName, false);
        try {
          opusStream.destroy();
        } catch {
          void 0;
        }
        try {
          decoder.destroy();
        } catch {
          void 0;
        }
        if (!emit || totalBytes === 0 || this.#dictationRouter.has(userId)) return;
        const pcm16 = downsample48kStereoTo16kMono(concatUint8Arrays(chunks));
        this.#session.enqueueUtterance({
          speakerId: userId,
          speakerName,
          pcm16,
          startedAt,
        });
      };
      const cancelWithoutEmit = () => cleanup(false);
      this.#activeVakhterCleanups.set(userId, cancelWithoutEmit);

      decoder.on("data", (buf: Buffer) => {
        if (finished) return;
        if (this.#dictationRouter.has(userId)) {
          cleanup(false);
          return;
        }
        const nextBytes = totalBytes + buf.byteLength;
        if (nextBytes > MAX_UTTERANCE_PCM48_BYTES) {
          cleanup(true);
          return;
        }
        chunks.push(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
        totalBytes = nextBytes;
      });

      decoder.on("end", () => cleanup(true));
      decoder.on("error", (err: Error) => {
        process.stderr.write(
          `[t3-office:vakhter] Decoder error for ${speakerName}: ${err.message}\n`,
        );
        cleanup(totalBytes > 0);
      });
      opusStream.on("error", (err: Error) => {
        process.stderr.write(
          `[t3-office:vakhter] Opus stream error for ${speakerName}: ${err.message}\n`,
        );
        cleanup(totalBytes > 0);
      });

      opusStream.pipe(decoder);
    });

    receiver.speaking.on("end", (userId) => {
      if (!this.#activeSpeakers.has(userId)) return;
      this.#activeSpeakers.delete(userId);
      const member = channel.guild.members.cache.get(userId);
      const speakerName =
        member?.displayName ?? member?.user.username ?? `User-${userId.slice(-4)}`;
      this.#session.setSpeakerActive(userId, speakerName, false);
    });
  }

  #stopAllDictations(): void {
    this.#dictationRouter.clearAll();
    for (const stop of Array.from(this.#dictationStreamCleanups.values())) {
      stop();
    }
    this.#dictationStreamCleanups.clear();
  }

  #leaveChannel(): void {
    const conn = this.#connection;
    const player = this.#player;
    this.#connection = null;
    this.#player = null;
    this.#currentGuildId = null;
    this.#currentChannelId = null;
    this.#currentChannelName = null;
    this.#stopAllDictations();
    for (const cancel of Array.from(this.#activeVakhterCleanups.values())) {
      cancel();
    }
    this.#activeVakhterCleanups.clear();
    this.#activeSpeakers.clear();
    this.#activeSubscriptions.clear();
    if (player) {
      player.stop(true);
    }
    if (conn) {
      try {
        conn.destroy();
      } catch {
        void 0;
      }
    }
    this.#session.detachChannel();
  }

  #enqueuePlayback(task: () => Promise<void>): Promise<void> {
    const run = this.#playbackChain.then(task, task);
    this.#playbackChain = run.catch(() => undefined);
    return run;
  }

  #playChime(kind: IntercomChimeKind): Promise<void> {
    return this.#enqueuePlayback(async () => {
      const player = this.#player;
      if (!player || !this.#connection) return;
      const pcm = generateIntercomChimePcm48kStereo(kind);
      const stream = Readable.from([Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)], {
        objectMode: false,
      });
      const resource = createAudioResource(stream, { inputType: StreamType.Raw });
      await this.#playResource(player, resource);
    });
  }

  #playEncodedAudio(bytes: Uint8Array, _mimeType: string): Promise<void> {
    return this.#enqueuePlayback(async () => {
      const player = this.#player;
      if (!player || !this.#connection || bytes.byteLength === 0) return;
      const stream = Readable.from(
        [Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)],
        { objectMode: false },
      );
      const resource = createAudioResource(stream, { inputType: StreamType.Arbitrary });
      await this.#playResource(player, resource);
    });
  }

  async #playResource(
    player: AudioPlayer,
    resource: ReturnType<typeof createAudioResource>,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        player.stop(true);
        resolve();
      }, PLAYBACK_TIMEOUT_MS);

      const onIdle = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };

      const onError = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const cleanup = () => {
        clearTimeout(timer);
        player.off(AudioPlayerStatus.Idle, onIdle);
        player.off("error", onError);
      };

      player.on(AudioPlayerStatus.Idle, onIdle);
      player.on("error", onError);
      try {
        player.play(resource);
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
}
