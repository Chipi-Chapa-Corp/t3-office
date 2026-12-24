import fs from "node:fs";
import http from "node:http";
import v8 from "node:v8";
import {
  EndBehaviorType,
  NetworkingStatusCode,
  VoiceConnectionStatus,
  joinVoiceChannel,
  type VoiceConnection,
  type VoiceConnectionDisconnectReason,
  type VoiceConnectionState,
} from "@discordjs/voice";
import { Client, Events, GatewayIntentBits, type Guild } from "discord.js";
import { WebSocketServer, type RawData, type WebSocket } from "ws";

export const VOICE_LINE_PATH = "/v1";
const RESUBSCRIBE_DELAY_MS = 80;
const FRAME_MS = 20;
const RTP_TICKS_PER_MS = 48;
const RTP_TIMESTAMPS = 2 ** 32;

export type VoiceLineCommand =
  | {
      readonly type: "join";
      readonly callId: number;
      readonly guildId: string;
      readonly channelId: string;
    }
  | { readonly type: "rejoin" }
  | { readonly type: "leave" }
  | { readonly type: "speaking"; readonly speaking: boolean }
  | { readonly type: "packet"; readonly packet: Buffer };

export interface VoiceLineState {
  readonly status: VoiceConnectionStatus;
  readonly rejoinAttempts: number;
  readonly reason: VoiceConnectionDisconnectReason | null;
  readonly closeCode: number | null;
}

export type VoiceLineEvent = { readonly callId: number } & (
  | { readonly type: "state"; readonly state: VoiceLineState }
  | { readonly type: "error"; readonly message: string }
  | { readonly type: "speaking"; readonly userId: string; readonly speaking: boolean }
  | { readonly type: "packet"; readonly userId: string; readonly packet: Buffer }
);

type UnaddressedEvent = VoiceLineEvent extends infer Event
  ? Event extends VoiceLineEvent
    ? Omit<Event, "callId">
    : never
  : never;

export function encodeVoiceLineMessage(message: VoiceLineCommand | VoiceLineEvent): Buffer {
  return v8.serialize(message);
}

export function decodeVoiceLineMessage<T extends VoiceLineCommand | VoiceLineEvent>(data: RawData): T {
  return v8.deserialize(data as Buffer) as T;
}

export interface VoiceLine {
  retire(): void;
  stop(): Promise<void>;
}

export async function startVoiceLine(options: {
  readonly botToken: string;
  readonly socketPath: string;
  readonly onStopped?: () => void;
}): Promise<VoiceLine> {
  let login: Promise<Client> | null = null;
  let connection: VoiceConnection | null = null;
  let office: { readonly socket: WebSocket; readonly callId: number } | null = null;
  let isRetiring = false;
  let isSilent = true;
  let lastPacketAt = performance.now();

  const send = (event: UnaddressedEvent) => {
    if (office) office.socket.send(encodeVoiceLineMessage({ ...event, callId: office.callId }));
  };

  const logIn = (): Promise<Client> => {
    login ??= new Promise<Client>((resolve, reject) => {
      const client = new Client({
        intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
      });
      client.once(Events.ClientReady, () => resolve(client));
      client.login(options.botToken).catch(reject);
    }).catch((error: unknown) => {
      login = null;
      throw error;
    });
    return login;
  };

  const sendState = (call: VoiceConnection, state: VoiceConnectionState = call.state) => {
    const isDisconnected = state.status === VoiceConnectionStatus.Disconnected;
    send({
      type: "state",
      state: {
        status: state.status,
        rejoinAttempts: call.rejoinAttempts,
        reason: isDisconnected ? state.reason : null,
        closeCode: isDisconnected && "closeCode" in state ? state.closeCode : null,
      },
    });
  };

  const listen = (call: VoiceConnection, userId: string) => {
    if (connection !== call || call.receiver.subscriptions.has(userId)) return;
    const packets = call.receiver.subscribe(userId, { end: { behavior: EndBehaviorType.Manual } });
    packets.on("data", (packet: Buffer) => send({ type: "packet", userId, packet }));
    packets.on("error", ({ message }) => send({ type: "error", message }));
    packets.once("close", () => setTimeout(() => listen(call, userId), RESUBSCRIBE_DELAY_MS));
  };

  const play = (call: VoiceConnection, packet: Buffer) => {
    const now = performance.now();
    if (isSilent && call.state.status === VoiceConnectionStatus.Ready) {
      const { state } = call.state.networking;
      if (state.code === NetworkingStatusCode.Ready) {
        const silentMs = Math.max(0, now - lastPacketAt - FRAME_MS);
        state.connectionData.timestamp =
          (state.connectionData.timestamp + Math.round(silentMs * RTP_TICKS_PER_MS)) % RTP_TIMESTAMPS;
      }
    }
    isSilent = false;
    lastPacketAt = now;
    call.playOpusPacket(packet);
  };

  const setSpeaking = (speaking: boolean) => {
    if (!speaking) isSilent = true;
    connection?.setSpeaking(speaking);
  };

  const hangUp = () => {
    const call = connection;
    connection = null;
    if (call && call.state.status !== VoiceConnectionStatus.Destroyed) call.destroy();
    if (isRetiring) void stop();
  };

  const dial = (guild: Guild, channelId: string): VoiceConnection => {
    const call = joinVoiceChannel({
      channelId,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: false,
      daveEncryption: true,
    });
    connection = call;
    call.on("stateChange", (_previous, state) => {
      if (connection === call) sendState(call, state);
    });
    call.on("error", ({ message }) => send({ type: "error", message }));
    call.receiver.speaking.on("start", (userId) => {
      listen(call, userId);
      send({ type: "speaking", userId, speaking: true });
    });
    call.receiver.speaking.on("end", (userId) => send({ type: "speaking", userId, speaking: false }));
    return call;
  };

  const join = async (guildId: string, channelId: string) => {
    const joining = office;
    const client = await logIn();
    if (office !== joining) return;
    const isSameCall =
      connection?.joinConfig.guildId === guildId && connection.joinConfig.channelId === channelId;
    if (!isSameCall) hangUp();
    const call = connection ?? dial(client.guilds.cache.get(guildId)!, channelId);
    if (call.state.status === VoiceConnectionStatus.Disconnected) call.rejoin();
    sendState(call);
    for (const userId of call.receiver.speaking.users.keys()) {
      send({ type: "speaking", userId, speaking: true });
    }
  };

  const obey = (socket: WebSocket, command: VoiceLineCommand) => {
    if (command.type === "join") {
      office = { socket, callId: command.callId };
      join(command.guildId, command.channelId).catch((error: unknown) => {
        send({ type: "error", message: error instanceof Error ? error.message : String(error) });
      });
      return;
    }
    if (office?.socket !== socket) return;
    if (command.type === "leave") {
      office = null;
      hangUp();
    } else if (command.type === "rejoin") {
      connection?.rejoin();
    } else if (command.type === "speaking") {
      setSpeaking(command.speaking);
    } else if (connection) {
      play(connection, command.packet);
    }
  };

  const server = http.createServer();
  const offices = new WebSocketServer({ server });
  offices.on("connection", (socket, request) => {
    if (request.url !== VOICE_LINE_PATH) {
      void stop();
      return;
    }
    socket.on("message", (data) => obey(socket, decodeVoiceLineMessage<VoiceLineCommand>(data)));
    socket.on("close", () => {
      if (office?.socket !== socket) return;
      office = null;
      setSpeaking(false);
    });
  });

  let stopped: Promise<void> | null = null;
  const stop = (): Promise<void> => {
    stopped ??= (async () => {
      isRetiring = false;
      hangUp();
      for (const socket of offices.clients) socket.terminate();
      server.close();
      fs.rmSync(options.socketPath, { force: true });
      const client = await login?.catch(() => null);
      await client?.destroy();
      options.onStopped?.();
    })();
    return stopped;
  };

  fs.rmSync(options.socketPath, { force: true });
  await new Promise<void>((resolve) => server.listen(options.socketPath, resolve));

  return {
    retire() {
      isRetiring = true;
      if (!connection) void stop();
    },
    stop,
  };
}
