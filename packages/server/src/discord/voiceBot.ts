import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  GuildMember,
  type Guild,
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
import type { DiscordVoiceBridge, DiscordVoiceBridgeConfig, VoiceParticipant } from "./adapter.ts";
import {
  downsample48kStereoTo16kMono,
  generateIntercomChimePcm48kStereo,
  type IntercomChimeKind,
} from "./audioPcm.ts";
import { spawnPcm48kStereoDecoder } from "./pcmDecoder.ts";
import type { CallRecorder } from "./callRecorder.ts";
import { SpeechGate } from "./speechGate.ts";
import type { VakhterSession } from "./vakhterSession.ts";

const MAX_UTTERANCE_PCM48_BYTES = 48_000 * 4 * 45;
const SILENCE_END_DURATION_MS = 650;
const SPEAKING_END_FLUSH_MS = 300;
const SPEAKING_END_FLUSH_BARGE_IN_MS = 180;
const EARLY_BARGE_IN_PROBE_MS = 650;
const EARLY_BARGE_IN_MIN_AUDIBLE_FRAMES = 10;
const PCM48_FRAME_BYTES = 960 * 4;
const PLAYBACK_TIMEOUT_MS = 90_000;
const SILENCE_OPUS_FRAME = Buffer.from([0xf8, 0xff, 0xfe]);
const MIN_AUDIBLE_FRAMES = 5;
const RECORDING_NICKNAME_PREFIX = "🔴 запись · ";
const MAX_NICKNAME_LENGTH = 32;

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

function* splitPcm48kStereoFrames(pcm: Uint8Array): Generator<Uint8Array> {
  for (let offset = 0; offset < pcm.byteLength; offset += PCM48_FRAME_BYTES) {
    yield pcm.subarray(offset, offset + PCM48_FRAME_BYTES);
  }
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
  )
  .addSubcommand((sub) =>
    sub
      .setName("record")
      .setDescription("Запись звонка для разбора промахов Вахтёра")
      .addStringOption((option) =>
        option
          .setName("action")
          .setDescription("Что сделать")
          .setRequired(true)
          .addChoices(
            { name: "включить запись", value: "on" },
            { name: "выключить запись", value: "off" },
            { name: "не записывать меня и удалить мои записи", value: "skip-me" },
            { name: "снова записывать меня", value: "include-me" },
          ),
      ),
  );

interface SpeakerAudioPipeline {
  readonly userId: string;
  speakerName: string;
  opusStream: ReturnType<VoiceConnection["receiver"]["subscribe"]> | null;
  decoder: prism.opus.Decoder | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  vakhterChunks: Uint8Array[];
  vakhterBytes: number;
  vakhterAudibleFrames: number;
  vakhterStartedAt: number;
  vakhterSpeechEndedAt: number;
  readonly speechGate: SpeechGate;
  vakhterBuffering: boolean;
  vakhterSilenceTimer: ReturnType<typeof setTimeout> | null;
  earlyProbeSent: boolean;
  disposed: boolean;
}

export class DiscordVakhterBot implements DiscordVoiceBridge {
  readonly #config: DiscordVoiceBridgeConfig;
  readonly #session: VakhterSession;
  readonly #client: Client;
  readonly #activeSpeakers = new Set<string>();
  readonly #dictationRouter = new PerSpeakerDictationRouter();
  readonly #speakerPipelines = new Map<string, SpeakerAudioPipeline>();
  #connection: VoiceConnection | null = null;
  #player: AudioPlayer | null = null;
  #currentGuildId: string | null = null;
  #currentChannelId: string | null = null;
  #currentChannelName: string | null = null;
  #playbackChain: Promise<void> = Promise.resolve();
  #playbackGen = 0;
  #activePlaybackAbort: (() => void) | null = null;
  #listeningKeepaliveActive = false;
  #listeningKeepaliveStream: Readable | null = null;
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
          this.#savePersistedChannel(newState.guild.id, channelId);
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

      const isHuman = !(botUserId && newState.id === botUserId) && !newState.member?.user?.bot;
      if (oldState.channelId === channelId && newState.channelId !== channelId) {
        this.#disposeSpeakerPipeline(newState.id);
        if (isHuman) {
          const displayName =
            newState.member?.displayName ??
            newState.member?.user?.username ??
            this.#resolveSpeakerName(newState.id);
          this.#config.onVoicePresenceChange?.({
            type: "left",
            userId: newState.id,
            displayName,
            participants: this.getVoiceParticipants(),
          });
        }
      } else if (oldState.channelId !== channelId && newState.channelId === channelId && isHuman) {
        const displayName =
          newState.member?.displayName ??
          newState.member?.user?.username ??
          this.#resolveSpeakerName(newState.id);
        this.#config.onVoicePresenceChange?.({
          type: "joined",
          userId: newState.id,
          displayName,
          participants: this.getVoiceParticipants(),
        });
        void this.#showRecordingState();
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
    this.#leaveChannel({ preservePersisted: true });
    await this.#client.destroy();
  }

  async playAudioStream(mp3Bytes: Uint8Array): Promise<void> {
    await this.#playEncodedAudio(mp3Bytes, "audio/mpeg");
  }

  isSpeakerActive(discordUserId: string): boolean {
    return this.#activeSpeakers.has(discordUserId);
  }

  isAnyoneTalking(): boolean {
    return [...this.#speakerPipelines.values()].some(
      (pipeline) =>
        (pipeline.vakhterBuffering && pipeline.vakhterAudibleFrames >= MIN_AUDIBLE_FRAMES) ||
        (this.#dictationRouter.has(pipeline.userId) && this.#activeSpeakers.has(pipeline.userId)),
    );
  }

  isConnected(): boolean {
    return this.#connection !== null && this.#currentChannelId !== null;
  }

  getChannelName(): string | null {
    return this.#currentChannelName;
  }

  getGuildIds(): string[] {
    return Array.from(this.#client.guilds.cache.keys());
  }

  isUserInAnyBotGuild(discordUserId: string): boolean {
    for (const guild of this.#client.guilds.cache.values()) {
      if (guild.members.cache.has(discordUserId) || guild.voiceStates.cache.has(discordUserId)) {
        return true;
      }
    }
    return false;
  }

  getVoiceParticipants(): readonly VoiceParticipant[] {
    if (!this.#currentGuildId || !this.#currentChannelId) return [];
    const guild = this.#client.guilds.cache.get(this.#currentGuildId);
    if (!guild) return [];
    const botUserId = this.#client.user?.id ?? null;
    const out: VoiceParticipant[] = [];
    for (const vs of guild.voiceStates.cache.values()) {
      if (vs.channelId !== this.#currentChannelId) continue;
      if (botUserId && vs.id === botUserId) continue;
      if (vs.member?.user?.bot) continue;
      const displayName =
        vs.member?.displayName ?? vs.member?.user?.username ?? this.#resolveSpeakerName(vs.id);
      out.push({ userId: vs.id, displayName });
    }
    return out;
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

    const existingPipeline = this.#speakerPipelines.get(discordUserId);
    if (existingPipeline) {
      this.#discardVakhterBuffer(existingPipeline);
    }

    let stopped = false;
    const unregister = this.#dictationRouter.register(discordUserId, {
      onPcm16,
      onEnded: () => {
        stopped = true;
        onEnded?.();
      },
    });

    const speakerName = this.#resolveSpeakerName(discordUserId);
    this.#ensureSpeakerPipeline(conn, discordUserId, speakerName);

    return () => {
      if (stopped) return;
      stopped = true;
      unregister();
    };
  }

  #resolveSpeakerName(discordUserId: string): string {
    if (this.#currentGuildId) {
      const guild = this.#client.guilds.cache.get(this.#currentGuildId);
      const member = guild?.members.cache.get(discordUserId);
      if (member) {
        return member.displayName ?? member.user.username;
      }
    }
    return `User-${discordUserId.slice(-4)}`;
  }

  #discardVakhterBuffer(pipeline: SpeakerAudioPipeline): void {
    if (pipeline.vakhterSilenceTimer !== null) {
      clearTimeout(pipeline.vakhterSilenceTimer);
      pipeline.vakhterSilenceTimer = null;
    }
    const wasBuffering = pipeline.vakhterBuffering;
    pipeline.vakhterBuffering = false;
    pipeline.vakhterChunks = [];
    pipeline.vakhterBytes = 0;
    pipeline.vakhterAudibleFrames = 0;
    pipeline.vakhterStartedAt = 0;
    pipeline.earlyProbeSent = false;
    pipeline.speechGate.reset();
    if (wasBuffering) {
      this.#session.setAudioBuffering(pipeline.userId, pipeline.speakerName, false);
    }
  }

  #flushVakhterBuffer(pipeline: SpeakerAudioPipeline): void {
    if (pipeline.vakhterSilenceTimer !== null) {
      clearTimeout(pipeline.vakhterSilenceTimer);
      pipeline.vakhterSilenceTimer = null;
    }
    const chunks = pipeline.vakhterChunks;
    const totalBytes = pipeline.vakhterBytes;
    const audibleFrames = pipeline.vakhterAudibleFrames;
    const startedAt = pipeline.vakhterStartedAt;
    const wasBuffering = pipeline.vakhterBuffering;
    pipeline.vakhterBuffering = false;
    pipeline.vakhterChunks = [];
    pipeline.vakhterBytes = 0;
    pipeline.vakhterAudibleFrames = 0;
    pipeline.vakhterStartedAt = 0;
    pipeline.earlyProbeSent = false;
    pipeline.speechGate.reset();
    if (totalBytes > 0 && audibleFrames >= MIN_AUDIBLE_FRAMES && !this.#dictationRouter.has(pipeline.userId)) {
      const pcm16 = downsample48kStereoTo16kMono(concatUint8Arrays(chunks));
      this.#session.enqueueUtterance({
        speakerId: pipeline.userId,
        speakerName: pipeline.speakerName,
        pcm16,
        startedAt,
        speechEndedAt: pipeline.vakhterSpeechEndedAt,
      });
    }
    if (wasBuffering) {
      this.#session.setAudioBuffering(pipeline.userId, pipeline.speakerName, false);
    }
  }

  #teardownPipelineStream(pipeline: SpeakerAudioPipeline): void {
    if (pipeline.retryTimer !== null) {
      clearTimeout(pipeline.retryTimer);
      pipeline.retryTimer = null;
    }
    const opus = pipeline.opusStream;
    const dec = pipeline.decoder;
    pipeline.opusStream = null;
    pipeline.decoder = null;
    if (opus) {
      try {
        opus.destroy();
      } catch {
        void 0;
      }
    }
    if (dec) {
      try {
        dec.destroy();
      } catch {
        void 0;
      }
    }
  }

  #disposeSpeakerPipeline(userId: string): void {
    const pipeline = this.#speakerPipelines.get(userId);
    if (!pipeline) return;
    this.#speakerPipelines.delete(userId);
    pipeline.disposed = true;
    this.#discardVakhterBuffer(pipeline);
    this.#teardownPipelineStream(pipeline);
  }

  #disposeAllSpeakerPipelines(): void {
    for (const userId of Array.from(this.#speakerPipelines.keys())) {
      this.#disposeSpeakerPipeline(userId);
    }
  }

  #attachPipelineStream(conn: VoiceConnection, pipeline: SpeakerAudioPipeline): void {
    if (pipeline.disposed || this.#connection !== conn) return;
    if (pipeline.opusStream && !pipeline.opusStream.destroyed && !pipeline.opusStream.readableEnded) {
      return;
    }

    const existingSub = conn.receiver.subscriptions.get(pipeline.userId);
    if (existingSub && (existingSub.destroyed || existingSub.readableEnded)) {
      const retryAttach = () => {
        if (pipeline.disposed || this.#connection !== conn) return;
        if (conn.receiver.subscriptions.get(pipeline.userId) === existingSub) {
          setTimeout(() => this.#attachPipelineStream(conn, pipeline), 10);
          return;
        }
        this.#attachPipelineStream(conn, pipeline);
      };
      existingSub.once("close", retryAttach);
      setImmediate(retryAttach);
      return;
    }

    this.#teardownPipelineStream(pipeline);
    try {
      const opusStream = conn.receiver.subscribe(pipeline.userId, {
        end: { behavior: EndBehaviorType.Manual },
      });
      if (opusStream.destroyed || opusStream.readableEnded) {
        opusStream.once("close", () => this.#attachPipelineStream(conn, pipeline));
        return;
      }
      const decoder = new prism.opus.Decoder({
        rate: 48_000,
        channels: 2,
        frameSize: 960,
      });
      pipeline.opusStream = opusStream;
      pipeline.decoder = decoder;

      const scheduleRestart = (source: string, err: Error) => {
        if (pipeline.disposed || pipeline.opusStream !== opusStream) return;
        process.stderr.write(
          `[t3-office:vakhter] ${source} error for ${pipeline.speakerName}: ${err.message}\n`,
        );
        this.#flushVakhterBuffer(pipeline);
        this.#teardownPipelineStream(pipeline);
        if (!pipeline.disposed && this.#connection === conn) {
          pipeline.retryTimer = setTimeout(() => {
            pipeline.retryTimer = null;
            this.#attachPipelineStream(conn, pipeline);
          }, 80);
        }
      };

      decoder.on("data", (buf: Buffer) => {
        if (pipeline.disposed || pipeline.decoder !== decoder) return;
        const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
        if (this.#dictationRouter.has(pipeline.userId)) {
          if (pipeline.vakhterBytes > 0) {
            this.#discardVakhterBuffer(pipeline);
          }
          this.#dictationRouter.routePcm48kStereo(pipeline.userId, view);
          return;
        }
        const audible = pipeline.speechGate.isSpeech(view);
        if (pipeline.vakhterBytes === 0 && !audible) {
          return;
        }
        if (pipeline.vakhterBytes === 0) {
          pipeline.vakhterStartedAt = Date.now();
        }
        const nextBytes = pipeline.vakhterBytes + view.byteLength;
        pipeline.vakhterChunks.push(Uint8Array.from(view));
        pipeline.vakhterBytes = nextBytes;
        if (audible) {
          pipeline.vakhterAudibleFrames += 1;
          pipeline.vakhterSpeechEndedAt = Date.now();
          if (!pipeline.vakhterBuffering) {
            pipeline.vakhterBuffering = true;
            this.#session.setAudioBuffering(pipeline.userId, pipeline.speakerName, true);
          }
          if (pipeline.vakhterSilenceTimer !== null) {
            clearTimeout(pipeline.vakhterSilenceTimer);
            pipeline.vakhterSilenceTimer = null;
          }
          if (
            !pipeline.earlyProbeSent &&
            this.#session.isSpeaking() &&
            pipeline.vakhterAudibleFrames >= EARLY_BARGE_IN_MIN_AUDIBLE_FRAMES &&
            Date.now() - pipeline.vakhterStartedAt >= EARLY_BARGE_IN_PROBE_MS
          ) {
            pipeline.earlyProbeSent = true;
            const snapshotPcm16 = downsample48kStereoTo16kMono(
              concatUint8Arrays(pipeline.vakhterChunks),
            );
            void this.#session.probeEarlyBargeIn(
              pipeline.userId,
              pipeline.speakerName,
              snapshotPcm16,
            );
          }
        }
        if (nextBytes >= MAX_UTTERANCE_PCM48_BYTES) {
          this.#flushVakhterBuffer(pipeline);
        } else if (pipeline.vakhterSilenceTimer === null) {
          pipeline.vakhterSilenceTimer = setTimeout(() => {
            pipeline.vakhterSilenceTimer = null;
            this.#flushVakhterBuffer(pipeline);
          }, SILENCE_END_DURATION_MS);
        }
      });

      decoder.on("error", (err: Error) => scheduleRestart("Decoder", err));
      opusStream.on("error", (err: Error) => scheduleRestart("Opus stream", err));
      opusStream.on("close", () => {
        if (pipeline.opusStream === opusStream) {
          pipeline.opusStream = null;
          if (pipeline.decoder === decoder) {
            try {
              decoder.destroy();
            } catch {
              void 0;
            }
            pipeline.decoder = null;
          }
          this.#flushVakhterBuffer(pipeline);
          if (!pipeline.disposed && this.#connection === conn && this.#dictationRouter.has(pipeline.userId)) {
            this.#attachPipelineStream(conn, pipeline);
          }
        }
      });

      opusStream.pipe(decoder);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(
        `[t3-office:vakhter] Failed to subscribe/decode ${pipeline.speakerName}: ${msg}\n`,
      );
    }
  }

  #ensureSpeakerPipeline(
    conn: VoiceConnection,
    userId: string,
    speakerName: string,
  ): SpeakerAudioPipeline {
    const existing = this.#speakerPipelines.get(userId);
    if (existing && !existing.disposed) {
      if (speakerName) {
        existing.speakerName = speakerName;
      }
      this.#attachPipelineStream(conn, existing);
      return existing;
    }
    const pipeline: SpeakerAudioPipeline = {
      userId,
      speakerName,
      opusStream: null,
      decoder: null,
      retryTimer: null,
      vakhterChunks: [],
      vakhterBytes: 0,
      vakhterAudibleFrames: 0,
      vakhterStartedAt: 0,
      vakhterSpeechEndedAt: 0,
      speechGate: new SpeechGate(),
      vakhterBuffering: false,
      vakhterSilenceTimer: null,
      earlyProbeSent: false,
      disposed: false,
    };
    this.#speakerPipelines.set(userId, pipeline);
    this.#attachPipelineStream(conn, pipeline);
    return pipeline;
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
          `Вахтёр зашёл в **${voiceChannel.name}** (DAVE E2EE). Скажи «вахтёр … приём».`,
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

    if (sub === "record") {
      const isPrivate = /-me$/.test(interaction.options.getString("action", true));
      await interaction.deferReply(isPrivate ? { flags: MessageFlags.Ephemeral } : {});
      await interaction.editReply(await this.#handleRecordCommand(interaction));
      return;
    }

    if (sub === "status") {
      const st = this.#session.getStatus();
      const lines = [
        `Статус: **${st.phase}**`,
        `Канал: ${st.channelName ?? "не в звонке"}`,
        `T3 хост: ${st.hostId ?? "не найден"}`,
        `Тред: ${st.threadId ?? "ещё не создан"}`,
        `Запись звонка: ${st.recording ? "идёт" : "выключена"}`,
        ...(st.lastError ? [`Ошибка: ${st.lastError}`] : []),
      ];
      await interaction.reply({
        content: lines.join("\n"),
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  #readPersistedChannel(): { readonly guildId: string; readonly channelId: string } | null {
    const file = this.#config.voiceStateFile;
    if (!file || !fs.existsSync(file)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
        guildId?: unknown;
        channelId?: unknown;
      };
      if (
        typeof parsed.guildId === "string" &&
        parsed.guildId.length > 0 &&
        typeof parsed.channelId === "string" &&
        parsed.channelId.length > 0
      ) {
        return { guildId: parsed.guildId, channelId: parsed.channelId };
      }
    } catch {
      void 0;
    }
    return null;
  }

  #savePersistedChannel(guildId: string, channelId: string): void {
    const file = this.#config.voiceStateFile;
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ guildId, channelId, updatedAt: Date.now() }, null, 2),
        "utf8",
      );
      fs.renameSync(tmp, file);
    } catch {
      void 0;
    }
  }

  #clearPersistedChannel(): void {
    const file = this.#config.voiceStateFile;
    if (!file) return;
    try {
      fs.rmSync(file, { force: true });
    } catch {
      void 0;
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

    const persisted = this.#readPersistedChannel();
    if (!persisted) return;
    const guild = this.#client.guilds.cache.get(persisted.guildId);
    if (!guild) {
      this.#clearPersistedChannel();
      return;
    }
    const ch =
      guild.channels.cache.get(persisted.channelId) ??
      (await guild.channels.fetch(persisted.channelId).catch(() => null));
    if (
      !ch ||
      (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice)
    ) {
      this.#clearPersistedChannel();
      return;
    }
    const humans = countHumansInVoiceChannel(
      guild.voiceStates.cache.values(),
      ch.id,
      botUserId,
    );
    if (humans === 0) {
      this.#clearPersistedChannel();
      return;
    }
    process.stdout.write(
      `[t3-office:vakhter] Auto-rejoining persisted voice channel ${ch.name} (${humans} human(s))\n`,
    );
    try {
      await this.#joinChannel(ch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(
        `[t3-office:vakhter] Failed to auto-rejoin ${ch.name}: ${msg}\n`,
      );
    }
  }

  async #joinChannel(channel: VoiceBasedChannel): Promise<void> {
    this.#leaveChannel({ preservePersisted: true });
    this.#savePersistedChannel(channel.guild.id, channel.id);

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
        this.#disposeAllSpeakerPipelines();
        this.#activeSpeakers.clear();
        this.#session.detachChannel();
        this.#config.onVoicePresenceChange?.({ type: "sync", participants: [] });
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
    for (const participant of this.getVoiceParticipants()) {
      this.#ensureSpeakerPipeline(connection, participant.userId, participant.displayName);
    }
    this.#session.attachChannel({
      guildId: channel.guild.id,
      channelName: channel.name,
      output: {
        playEncodedAudio: (bytes, mimeType, onStart) =>
          this.#playEncodedAudio(bytes, mimeType, onStart),
        playPcm48kStereoStream: (stream, onStart) => this.#playPcm48kStereoStream(stream, onStart),
        playChime: (kind) => this.#playChime(kind),
        stopPlayback: () => this.#stopPlayback(),
        startListeningKeepalive: () => this.#startListeningKeepalive(),
        stopListeningKeepalive: () => this.#stopListeningKeepalive(),
      },
    });
    this.#config.onVoicePresenceChange?.({
      type: "sync",
      participants: this.getVoiceParticipants(),
    });
    await this.#showRecordingState();
  }

  async #showRecordingState(): Promise<void> {
    const { recorder } = this.#config;
    const guildId = this.#currentGuildId;
    const channelId = this.#currentChannelId;
    if (!recorder || !guildId || !channelId) return;
    const guild = this.#client.guilds.cache.get(guildId);
    const channel = guild?.channels.cache.get(channelId);
    if (!guild || !channel?.isVoiceBased()) return;
    if (!recorder.isEnabled) {
      this.#restoreNickname(guild);
      this.#setRecordingAnnounced(recorder, false);
      return;
    }
    const isShownInNickname = await this.#showRecordingInNickname(guild);
    const isAnnouncedInChat =
      (recorder.isRecording && isShownInNickname) ||
      (await channel
        .send(
          `🔴 Вахтёр записывает разговор, чтобы находить случаи, когда он не услышал. Записи лежат только на сервере офиса и удаляются через ${recorder.retentionDays} дн. Выключить для всех: /vakhter record → «выключить запись». Не записывать себя: /vakhter record → «не записывать меня».`,
        )
        .then(
          () => true,
          () => false,
        ));
    this.#setRecordingAnnounced(recorder, isShownInNickname || isAnnouncedInChat);
  }

  #setRecordingAnnounced(recorder: CallRecorder, announced: boolean): void {
    recorder.setAnnounced(announced);
    this.#session.setRecording(recorder.isRecording);
  }

  async #showRecordingInNickname(guild: Guild): Promise<boolean> {
    const bot = guild.members.me;
    if (!bot) return false;
    if (bot.displayName.startsWith(RECORDING_NICKNAME_PREFIX)) return true;
    return bot
      .setNickname(`${RECORDING_NICKNAME_PREFIX}${bot.displayName}`.slice(0, MAX_NICKNAME_LENGTH))
      .then(
        () => true,
        () => false,
      );
  }

  #restoreNickname(guild: Guild): void {
    const bot = guild.members.me;
    if (!bot?.nickname?.startsWith(RECORDING_NICKNAME_PREFIX)) return;
    void bot
      .setNickname(bot.nickname.slice(RECORDING_NICKNAME_PREFIX.length))
      .catch(() => undefined);
  }

  async #handleRecordCommand(interaction: ChatInputCommandInteraction): Promise<string> {
    const { recorder } = this.#config;
    if (!recorder) return "Запись звонков отключена в настройках сервера.";
    switch (interaction.options.getString("action", true)) {
      case "on":
        recorder.setEnabled(true);
        await this.#showRecordingState();
        return this.isConnected() && !recorder.isRecording
          ? "Не могу показать участникам, что идёт запись, поэтому не записываю. Дай мне право менять свой ник или писать в чат канала."
          : "🔴 Запись звонка включена.";
      case "off":
        recorder.setEnabled(false);
        await this.#showRecordingState();
        return "Запись звонка выключена.";
      case "skip-me":
        await recorder.skipSpeaker(interaction.user.id);
        return "Больше не записываю тебя, прошлые записи твоего голоса удалены.";
      default:
        recorder.includeSpeaker(interaction.user.id);
        return "Снова записываю тебя, пока включена запись звонка.";
    }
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
      this.#ensureSpeakerPipeline(connection, userId, speakerName);
    });

    receiver.speaking.on("end", (userId) => {
      if (!this.#activeSpeakers.has(userId)) return;
      this.#activeSpeakers.delete(userId);
      const member = channel.guild.members.cache.get(userId);
      const speakerName =
        member?.displayName ?? member?.user.username ?? `User-${userId.slice(-4)}`;
      this.#session.setSpeakerActive(userId, speakerName, false);
      const pipeline = this.#speakerPipelines.get(userId);
      if (pipeline && !pipeline.disposed && pipeline.vakhterBytes > 0 && !this.#dictationRouter.has(userId)) {
        if (pipeline.vakhterSilenceTimer !== null) {
          clearTimeout(pipeline.vakhterSilenceTimer);
        }
        const flushDelayMs = this.#session.isSpeaking()
          ? SPEAKING_END_FLUSH_BARGE_IN_MS
          : SPEAKING_END_FLUSH_MS;
        pipeline.vakhterSilenceTimer = setTimeout(() => {
          pipeline.vakhterSilenceTimer = null;
          this.#flushVakhterBuffer(pipeline);
        }, flushDelayMs);
      }
    });
  }

  #stopAllDictations(): void {
    this.#dictationRouter.clearAll();
  }

  #leaveChannel(options?: { preservePersisted?: boolean }): void {
    if (!options?.preservePersisted) {
      this.#clearPersistedChannel();
    }
    this.#stopPlayback();
    const guild = this.#client.guilds.cache.get(this.#currentGuildId ?? "");
    if (guild) this.#restoreNickname(guild);
    if (this.#config.recorder) this.#setRecordingAnnounced(this.#config.recorder, false);
    const conn = this.#connection;
    const player = this.#player;
    this.#connection = null;
    this.#player = null;
    this.#currentGuildId = null;
    this.#currentChannelId = null;
    this.#currentChannelName = null;
    this.#stopAllDictations();
    this.#disposeAllSpeakerPipelines();
    this.#activeSpeakers.clear();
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
    if (!options?.preservePersisted) {
      this.#config.onVoicePresenceChange?.({ type: "sync", participants: [] });
    }
  }

  flushSpeakerUtterance(discordUserId: string): void {
    const pipeline = this.#speakerPipelines.get(discordUserId);
    if (pipeline) {
      this.#flushVakhterBuffer(pipeline);
    }
  }

  #stopPlayback(): void {
    this.#playbackGen += 1;
    this.#stopListeningKeepalive();
    const abort = this.#activePlaybackAbort;
    this.#activePlaybackAbort = null;
    if (abort) {
      abort();
    } else {
      this.#player?.stop(true);
    }
  }

  #stopListeningKeepalive(): void {
    this.#listeningKeepaliveActive = false;
    if (this.#listeningKeepaliveStream) {
      const stream = this.#listeningKeepaliveStream;
      this.#listeningKeepaliveStream = null;
      try {
        stream.push(null);
        stream.destroy();
      } catch {
        void 0;
      }
      this.#player?.stop(true);
    }
  }

  #startListeningKeepalive(): void {
    this.#listeningKeepaliveActive = true;
    void this.#playbackChain.then(() => {
      if (!this.#listeningKeepaliveActive || !this.#player || !this.#connection) return;
      if (this.#listeningKeepaliveStream) return;
      const samplesPerFrame = 960;
      const frameBytes = samplesPerFrame * 4;
      let seed = 0x13579bdf;
      let sampleCursor = 0;
      const omega = (2 * Math.PI * 24) / 48_000;
      const makeKeepaliveFrame = (): Buffer => {
        const buf = Buffer.allocUnsafe(frameBytes);
        for (let i = 0; i < samplesPerFrame; i += 1) {
          const carrier = Math.sin((sampleCursor + i) * omega) * 20;
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const d1 = ((seed >>> 27) & 15) - 7;
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const d2 = ((seed >>> 27) & 15) - 7;
          const sample = Math.round(carrier + (d1 - d2) * 0.5);
          const off = i * 4;
          buf.writeInt16LE(sample, off);
          buf.writeInt16LE(sample, off + 2);
        }
        sampleCursor = (sampleCursor + samplesPerFrame) % 48_000;
        return buf;
      };
      const isActive = () => this.#listeningKeepaliveActive;
      const stream = new Readable({
        highWaterMark: frameBytes * 4,
        read() {
          if (!isActive()) {
            this.push(null);
            return;
          }
          this.push(makeKeepaliveFrame());
        },
      });
      this.#listeningKeepaliveStream = stream;
      const resource = createAudioResource(stream, { inputType: StreamType.Raw });
      this.#connection.setSpeaking(true);
      this.#player.play(resource);
    });
  }

  #enqueuePlayback(task: () => Promise<void>): Promise<void> {
    this.#stopListeningKeepalive();
    const myGen = this.#playbackGen;
    const guarded = async () => {
      if (this.#playbackGen !== myGen) return;
      await task();
    };
    const run = this.#playbackChain.then(guarded, guarded);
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

  async playInterruptiblePcm48kStereo(pcm: Uint8Array, signal: AbortSignal): Promise<number> {
    let playedMs = 0;
    await this.#enqueuePlayback(async () => {
      const player = this.#player;
      if (!player || !this.#connection || signal.aborted) return;
      const resource = createAudioResource(
        Readable.from(splitPcm48kStereoFrames(pcm), { objectMode: false }),
        { inputType: StreamType.Raw },
      );
      const stop = () => player.stop(true);
      signal.addEventListener("abort", stop);
      try {
        await this.#playResource(player, resource);
      } finally {
        signal.removeEventListener("abort", stop);
        playedMs = resource.playbackDuration;
      }
    });
    return playedMs;
  }

  #playPcm48kStereoStream(stream: Readable, onStart?: () => void): Promise<void> {
    return this.#enqueuePlayback(async () => {
      const player = this.#player;
      if (!player || !this.#connection) {
        stream.destroy();
        return;
      }
      const resource = createAudioResource(stream, { inputType: StreamType.Raw });
      try {
        await this.#playResource(player, resource, onStart, () => {
          if (!stream.destroyed) {
            stream.destroy();
          }
        });
      } finally {
        if (!stream.destroyed) {
          stream.destroy();
        }
      }
    });
  }

  #playEncodedAudio(
    bytes: Uint8Array,
    _mimeType: string,
    onStart?: () => void,
  ): Promise<void> {
    return this.#enqueuePlayback(async () => {
      const player = this.#player;
      if (!player || !this.#connection || bytes.byteLength === 0) return;
      const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const ff = spawnPcm48kStereoDecoder(buf);
      let spawnFailed = false;
      ff.on("error", () => {
        spawnFailed = true;
      });
      try {
        const resource = createAudioResource(ff.stdout, { inputType: StreamType.Raw });
        await this.#playResource(player, resource, onStart, () => {
          if (!ff.killed && ff.exitCode === null) {
            ff.kill("SIGKILL");
          }
        });
      } catch (err) {
        if (spawnFailed) {
          const fallbackStream = Readable.from([buf], { objectMode: false });
          const fallbackResource = createAudioResource(fallbackStream, {
            inputType: StreamType.Arbitrary,
          });
          await this.#playResource(player, fallbackResource, onStart);
          return;
        }
        throw err;
      } finally {
        if (!ff.killed && ff.exitCode === null) {
          ff.kill("SIGKILL");
        }
      }
    });
  }

  async #playResource(
    player: AudioPlayer,
    resource: ReturnType<typeof createAudioResource>,
    onStart: () => void = () => undefined,
    onAbort?: () => void,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        onAbort?.();
        player.stop(true);
        resolve();
      }, PLAYBACK_TIMEOUT_MS);

      const abortHandler = () => {
        if (settled) return;
        settled = true;
        cleanup();
        onAbort?.();
        player.stop(true);
        resolve();
      };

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
        if (this.#activePlaybackAbort === abortHandler) {
          this.#activePlaybackAbort = null;
        }
        player.off(AudioPlayerStatus.Playing, onStart);
        player.off(AudioPlayerStatus.Idle, onIdle);
        player.off("error", onError);
      };

      this.#activePlaybackAbort = abortHandler;
      player.on(AudioPlayerStatus.Playing, onStart);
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
