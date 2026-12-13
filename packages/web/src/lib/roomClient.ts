import {
  ServerMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from "@t3-office/protocol";

export interface RoomClientCallbacks {
  onOpen(): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
}

export class RoomClient {
  #ws: WebSocket | null = null;
  #closedManually = false;
  #reconnectTimer: number | null = null;
  readonly #callbacks: RoomClientCallbacks;

  constructor(callbacks: RoomClientCallbacks) {
    this.#callbacks = callbacks;
  }

  connect(): void {
    this.#closedManually = false;
    this.#open();
  }

  #open(): void {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/room`;
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    this.#ws = ws;

    ws.addEventListener("open", () => {
      this.#callbacks.onOpen();
    });

    ws.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;
      const parsed = ServerMessageSchema.safeParse(JSON.parse(event.data));
      if (parsed.success) {
        this.#callbacks.onMessage(parsed.data);
      }
    });

    ws.addEventListener("close", (event) => {
      this.#callbacks.onClose();
      if (!this.#closedManually && event.code !== 4000) {
        this.#reconnectTimer = window.setTimeout(() => this.#open(), 1500);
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
