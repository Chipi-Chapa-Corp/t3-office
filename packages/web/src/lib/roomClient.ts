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
  readonly #callbacks: RoomClientCallbacks;

  constructor(callbacks: RoomClientCallbacks) {
    this.#callbacks = callbacks;
  }

  connect(): void {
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

    ws.addEventListener("close", () => {
      this.#callbacks.onClose();
    });
  }

  send(message: ClientMessage): void {
    if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
      this.#ws.send(JSON.stringify(message));
    }
  }

  sendAudioChunk(pcm16: Uint8Array): void {
    if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
      this.#ws.send(pcm16);
    }
  }

  close(): void {
    this.#ws?.close();
    this.#ws = null;
  }
}
