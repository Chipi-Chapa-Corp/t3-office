import {
  ServerMessageSchema,
  type ClientMessage,
  type RoomIdentity,
  type ServerMessage,
} from "@t3-office/protocol";
import { buildWsUrl } from "./appUrl.ts";

export interface RoomClientCallbacks {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
}

interface EarlyJoin {
  readonly socket: WebSocket;
  takeMessages(): readonly MessageEvent[];
}

let earlyJoin: EarlyJoin | null = null;

export function joinMessage(identity: RoomIdentity, resumeMinigamesFrom?: number): ClientMessage {
  return {
    type: "join",
    name: identity.displayName.trim(),
    externalUserId: identity.externalUserId,
    voiceSource: identity.voiceSource,
    resumeMinigamesFrom,
  };
}

function openRoomSocket(): WebSocket {
  const socket = new WebSocket(buildWsUrl("/ws/room"));
  socket.binaryType = "arraybuffer";
  return socket;
}

export function joinEarly(identity: RoomIdentity): void {
  const socket = openRoomSocket();
  const received: MessageEvent[] = [];
  const keep = (event: MessageEvent) => void received.push(event);
  socket.addEventListener("message", keep);
  socket.addEventListener("open", () => socket.send(JSON.stringify(joinMessage(identity))));
  earlyJoin = {
    socket,
    takeMessages() {
      socket.removeEventListener("message", keep);
      return received;
    },
  };
}

export class RoomClient {
  #ws: WebSocket | null = null;
  #closedManually = false;
  #reconnectTimer: number | null = null;
  #reconnectAttempts = 0;
  #callbacks: RoomClientCallbacks;

  constructor(callbacks: RoomClientCallbacks) {
    this.#callbacks = callbacks;
  }

  connect(): void {
    this.#closedManually = false;
    if (this.#ws && this.#ws.readyState <= WebSocket.OPEN) return;
    if (this.#reconnectTimer !== null) window.clearTimeout(this.#reconnectTimer);
    this.#reconnectTimer = null;
    this.#open();
  }

  get connected(): boolean {
    return this.#ws?.readyState === WebSocket.OPEN;
  }

  #open(): void {
    const early = earlyJoin && earlyJoin.socket.readyState <= WebSocket.OPEN ? earlyJoin : null;
    earlyJoin = null;
    const ws = early?.socket ?? openRoomSocket();
    this.#ws = ws;

    const announceOpen = () => {
      this.#reconnectAttempts = 0;
      this.#callbacks.onOpen();
    };
    if (!early) ws.addEventListener("open", announceOpen);

    const receive = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      const parsed = ServerMessageSchema.safeParse(JSON.parse(event.data));
      if (!parsed.success) return;
      if (early && parsed.data.type === "welcome") announceOpen();
      this.#callbacks.onMessage(parsed.data);
    };
    ws.addEventListener("message", receive);
    early?.takeMessages().forEach(receive);

    ws.addEventListener("close", (event) => {
      this.#callbacks.onClose();
      if (!this.#closedManually && event.code !== 4000) {
        const delays = [50, 200, 350, 600, 1000, 1500] as const;
        const delay = delays[Math.min(this.#reconnectAttempts, delays.length - 1)]!;
        this.#reconnectAttempts += 1;
        this.#reconnectTimer = window.setTimeout(() => this.#open(), delay);
      }
    });
  }

  send(message: ClientMessage): boolean {
    if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
      this.#ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  sendAudioChunk(pcm16: Uint8Array): void {
    if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
      this.#ws.send(pcm16);
    }
  }

  mute(): void {
    this.#callbacks = { onOpen() {}, onMessage() {}, onClose() {} };
  }

  close(): void {
    this.#closedManually = true;
    if (this.#reconnectTimer !== null) {
      window.clearTimeout(this.#reconnectTimer);
      this.#reconnectTimer = null;
    }
    this.#ws?.close();
    this.#ws = null;
  }
}
