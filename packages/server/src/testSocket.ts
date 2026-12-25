import { onTestFinished } from "vitest";
import WebSocket from "ws";
import { ServerMessageSchema, type ClientMessage, type ServerMessage } from "@t3-office/protocol";

export class TestSocket {
  readonly #ws: WebSocket;
  readonly #queue: ServerMessage[] = [];
  readonly #waiters: Array<(msg: ServerMessage) => void> = [];

  private constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.on("message", (raw) => {
      const parsed = ServerMessageSchema.parse(JSON.parse(raw.toString()));
      const waiter = this.#waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        this.#queue.push(parsed);
      }
    });
  }

  static connect(port: number): Promise<TestSocket> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
      ws.once("open", () => resolve(new TestSocket(ws)));
      ws.once("error", reject);
    });
  }

  static async join(port: number, name: string, more: Partial<Extract<ClientMessage, { type: "join" }>> = {}) {
    const socket = await TestSocket.connect(port);
    onTestFinished(() => socket.close());
    socket.send({ type: "join", name, ...more });
    return { socket, welcome: await socket.waitFor("welcome") };
  }

  send(msg: ClientMessage): void {
    this.#ws.send(JSON.stringify(msg));
  }

  sendBinary(bytes: Uint8Array): void {
    this.#ws.send(bytes);
  }

  async waitFor<T extends ServerMessage["type"]>(
    type: T,
    predicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 3_000,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const idx = this.#queue.findIndex(
        (m) => m.type === type && (!predicate || predicate(m as Extract<ServerMessage, { type: T }>)),
      );
      if (idx >= 0) {
        return this.#queue.splice(idx, 1)[0] as Extract<ServerMessage, { type: T }>;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const next = await new Promise<ServerMessage | null>((resolve) => {
        const waiter = (m: ServerMessage) => {
          clearTimeout(timer);
          resolve(m);
        };
        const timer = setTimeout(() => {
          this.#waiters.splice(this.#waiters.indexOf(waiter), 1);
          resolve(null);
        }, remaining);
        this.#waiters.push(waiter);
      });
      if (!next) break;
      if (
        next.type === type &&
        (!predicate || predicate(next as Extract<ServerMessage, { type: T }>))
      ) {
        return next as Extract<ServerMessage, { type: T }>;
      }
      this.#queue.push(next);
    }
    throw new Error(`Timed out waiting for ${type}`);
  }

  close(): void {
    this.#ws.close();
  }
}
