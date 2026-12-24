import {
  ServerMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from "@t3-office/protocol";
import { openRoomSocket, takeEarlyJoin } from "./earlyJoin.ts";

export interface RoomClientCallbacks {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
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
    const early = takeEarlyJoin();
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

  sendAudioChunk(pcm16: Uint8Array<ArrayBuffer>): void {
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
