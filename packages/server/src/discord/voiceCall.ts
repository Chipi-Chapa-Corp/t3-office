import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { VoiceConnectionStatus, type AudioPlayer } from "@discordjs/voice";
import { WebSocket } from "ws";
import {
  VOICE_LINE_PATH,
  decodeVoiceLineMessage,
  encodeVoiceLineMessage,
  type VoiceLineCommand,
  type VoiceLineEvent,
  type VoiceLineState,
} from "./voiceLine.ts";

const RECONNECT_DELAY_MS = 200;

interface VoiceCallEvents {
  readonly state: [VoiceLineState];
  readonly error: [string];
}

export class VoiceCall extends EventEmitter<VoiceCallEvents> {
  readonly guildId: string;
  readonly speaking = new EventEmitter<{ start: [string]; end: [string] }>();
  readonly #send: (command: VoiceLineCommand) => void;
  readonly #packetsByUser = new Map<string, Readable>();
  #preparedPacket: Buffer | null = null;
  state: VoiceLineState = {
    status: VoiceConnectionStatus.Signalling,
    rejoinAttempts: 0,
    reason: null,
    closeCode: null,
  };

  constructor(guildId: string, send: (command: VoiceLineCommand) => void) {
    super();
    this.guildId = guildId;
    this.#send = send;
  }

  receive(event: VoiceLineEvent): void {
    if (event.type === "state") {
      this.state = event.state;
      this.emit("state", event.state);
    } else if (event.type === "error") {
      this.emit("error", event.message);
    } else if (event.type === "speaking") {
      this.speaking.emit(event.speaking ? "start" : "end", event.userId);
    } else {
      this.#packetsByUser.get(event.userId)?.push(event.packet);
    }
  }

  async reaches(statuses: readonly VoiceConnectionStatus[], timeoutMs: number): Promise<void> {
    if (statuses.includes(this.state.status)) return;
    await new Promise<void>((resolve, reject) => {
      const settle = (finish: () => void) => {
        clearTimeout(timer);
        this.off("state", onState);
        finish();
      };
      const onState = ({ status }: VoiceLineState) => {
        if (statuses.includes(status)) settle(resolve);
        else if (status === VoiceConnectionStatus.Destroyed) {
          settle(() => reject(new Error("The voice call has ended")));
        }
      };
      const timer = setTimeout(
        () => settle(() => reject(new Error(`The voice call is still ${this.state.status}`))),
        timeoutMs,
      );
      this.on("state", onState);
    });
  }

  packetsOf(userId: string): Readable {
    const packets = new Readable({ objectMode: true, read: () => undefined });
    this.#packetsByUser.set(userId, packets);
    packets.once("close", () => {
      if (this.#packetsByUser.get(userId) === packets) this.#packetsByUser.delete(userId);
    });
    return packets;
  }

  rejoin(): void {
    this.#send({ type: "rejoin" });
  }

  destroy(): void {
    this.#send({ type: "leave" });
  }

  subscribe(player: AudioPlayer): void {
    player["subscribe"](this as never);
  }

  setSpeaking(speaking: boolean): void {
    this.#send({ type: "speaking", speaking });
  }

  playOpusPacket(packet: Buffer): void {
    this.#send({ type: "packet", packet });
  }

  prepareAudioPacket(packet: Buffer): void {
    this.#preparedPacket = packet;
  }

  dispatchAudio(): void {
    if (this.#preparedPacket) this.playOpusPacket(this.#preparedPacket);
    this.#preparedPacket = null;
  }

  onSubscriptionRemoved(): void {}
}

export class VoiceLineClient {
  readonly #socketPath: string;
  readonly #onRestored: () => void;
  #socket: WebSocket | null = null;
  #reconnectTimer: NodeJS.Timeout | null = null;
  #call: VoiceCall | null = null;
  #callId = 0;
  #waiting: VoiceLineCommand[] = [];

  constructor(socketPath: string, onRestored: () => void) {
    this.#socketPath = socketPath;
    this.#onRestored = onRestored;
  }

  connect(isRestoring = false): void {
    const socket = new WebSocket(`ws+unix:${this.#socketPath}:${VOICE_LINE_PATH}`);
    this.#socket = socket;
    socket.on("open", () => {
      for (const command of this.#waiting.splice(0)) this.#send(command);
      if (isRestoring) this.#onRestored();
    });
    socket.on("message", (data) => {
      const event = decodeVoiceLineMessage<VoiceLineEvent>(data);
      if (event.callId === this.#callId) this.#call?.receive(event);
    });
    socket.on("error", () => undefined);
    socket.on("close", () => {
      if (this.#socket !== socket) return;
      const losesCall = this.#call !== null && this.#waiting.length === 0;
      this.#reconnectTimer = setTimeout(
        () => this.connect(isRestoring || losesCall),
        RECONNECT_DELAY_MS,
      );
      if (losesCall) this.#loseCall();
    });
  }

  join(guildId: string, channelId: string): VoiceCall {
    this.#callId += 1;
    const callId = this.#callId;
    const call = new VoiceCall(guildId, (command) => {
      if (this.#call !== call) return;
      if (command.type === "leave") this.#call = null;
      this.#send(command);
    });
    this.#call = call;
    this.#send({ type: "join", callId, guildId, channelId });
    return call;
  }

  close(): void {
    const socket = this.#socket;
    this.#socket = null;
    if (this.#reconnectTimer) clearTimeout(this.#reconnectTimer);
    socket?.close();
  }

  #loseCall(): void {
    const call = this.#call;
    this.#call = null;
    call?.receive({
      type: "state",
      callId: this.#callId,
      state: { ...call.state, status: VoiceConnectionStatus.Destroyed },
    });
  }

  #send(command: VoiceLineCommand): void {
    if (this.#socket?.readyState === WebSocket.OPEN) {
      this.#socket.send(encodeVoiceLineMessage(command));
    } else if (command.type === "join") {
      this.#waiting = [command];
    } else if (command.type === "leave") {
      this.#waiting = [];
    }
  }
}
