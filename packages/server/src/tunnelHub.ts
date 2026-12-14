import crypto from "node:crypto";
import type WebSocket from "ws";
import {
  TunnelToServerMessageSchema,
  type ServerToTunnelMessage,
  type TunnelToServerMessage,
} from "@t3-office/protocol";
import type { T3HttpResponse, T3SocketHandle, T3Transport } from "@t3-office/t3-bridge";

interface PendingHttp {
  resolve(res: T3HttpResponse): void;
  reject(err: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

interface PendingStream {
  opened: boolean;
  resolveOpen?(handle: T3SocketHandle): void;
  rejectOpen?(err: Error): void;
  messageHandlers: Array<(data: string | Uint8Array) => void>;
  closeHandlers: Array<(code: number, reason: string) => void>;
  errorHandlers: Array<(err: Error) => void>;
}

export class TunnelT3Transport implements T3Transport {
  readonly #ws: WebSocket;
  readonly #pendingHttp = new Map<string, PendingHttp>();
  readonly #streams = new Map<string, PendingStream>();

  constructor(ws: WebSocket) {
    this.#ws = ws;
  }

  #send(msg: ServerToTunnelMessage): void {
    if (this.#ws.readyState !== this.#ws.OPEN) {
      throw new Error("T3 connector tunnel is not connected");
    }
    this.#ws.send(JSON.stringify(msg));
  }

  handleMessage(msg: TunnelToServerMessage): void {
    if (msg.type === "http_res") {
      const pending = this.#pendingHttp.get(msg.reqId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.#pendingHttp.delete(msg.reqId);
      pending.resolve({
        status: msg.status,
        headers: msg.headers,
        body: new Uint8Array(Buffer.from(msg.bodyBase64, "base64")),
      });
      return;
    }

    if (msg.type === "http_err") {
      const pending = this.#pendingHttp.get(msg.reqId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.#pendingHttp.delete(msg.reqId);
      pending.reject(new Error(msg.message));
      return;
    }

    if (msg.type === "ws_opened") {
      const stream = this.#streams.get(msg.streamId);
      if (!stream || stream.opened) return;
      stream.opened = true;
      const send = (payload: ServerToTunnelMessage) => this.#send(payload);
      const streamId = msg.streamId;
      const handle: T3SocketHandle = {
        sendText(data) {
          send({
            type: "ws_frame",
            streamId,
            isBinary: false,
            dataBase64: Buffer.from(data, "utf8").toString("base64"),
          });
        },
        sendBinary(data) {
          send({
            type: "ws_frame",
            streamId,
            isBinary: true,
            dataBase64: Buffer.from(data).toString("base64"),
          });
        },
        close(code, reason) {
          send({ type: "ws_close", streamId, code, reason });
        },
        onMessage(handler) {
          stream.messageHandlers.push(handler);
        },
        onClose(handler) {
          stream.closeHandlers.push(handler);
        },
        onError(handler) {
          stream.errorHandlers.push(handler);
        },
      };
      stream.resolveOpen?.(handle);
      return;
    }

    if (msg.type === "ws_frame") {
      const stream = this.#streams.get(msg.streamId);
      if (!stream) return;
      const buf = Buffer.from(msg.dataBase64, "base64");
      const payload = msg.isBinary ? new Uint8Array(buf) : buf.toString("utf8");
      for (const h of stream.messageHandlers) {
        h(payload);
      }
      return;
    }

    if (msg.type === "ws_close") {
      const stream = this.#streams.get(msg.streamId);
      if (!stream) return;
      this.#streams.delete(msg.streamId);
      if (!stream.opened) {
        stream.rejectOpen?.(new Error(msg.reason ?? "Tunnel WebSocket closed before open"));
        return;
      }
      for (const h of stream.closeHandlers) {
        h(msg.code ?? 1000, msg.reason ?? "");
      }
    }
  }

  dispose(reason: string): void {
    const err = new Error(reason);
    for (const pending of this.#pendingHttp.values()) {
      clearTimeout(pending.timer);
      pending.reject(err);
    }
    this.#pendingHttp.clear();
    for (const stream of this.#streams.values()) {
      if (!stream.opened) {
        stream.rejectOpen?.(err);
      } else {
        for (const h of stream.closeHandlers) {
          h(1006, reason);
        }
      }
    }
    this.#streams.clear();
  }

  request(
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: Uint8Array,
  ): Promise<T3HttpResponse> {
    const reqId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pendingHttp.delete(reqId);
        reject(new Error(`Tunnel HTTP timeout for ${method} ${path}`));
      }, 30_000);
      this.#pendingHttp.set(reqId, { resolve, reject, timer });
      try {
        this.#send({
          type: "http_req",
          reqId,
          method,
          path,
          headers,
          bodyBase64: body ? Buffer.from(body).toString("base64") : undefined,
        });
      } catch (err) {
        clearTimeout(timer);
        this.#pendingHttp.delete(reqId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  openWebSocket(path: string, headers: Record<string, string>): Promise<T3SocketHandle> {
    const streamId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const stream: PendingStream = {
        opened: false,
        resolveOpen: resolve,
        rejectOpen: reject,
        messageHandlers: [],
        closeHandlers: [],
        errorHandlers: [],
      };
      this.#streams.set(streamId, stream);
      try {
        this.#send({
          type: "ws_open",
          streamId,
          path,
          headers,
        });
      } catch (err) {
        this.#streams.delete(streamId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
}

export interface TunnelRegistrationCallbacks {
  readonly requiredSecret?: string;
  onTunnelConnected(info: {
    hostId: string;
    hostName: string;
    ownerName: string;
    ownerUserId: string | null;
    transport: TunnelT3Transport;
  }): void;
  onTunnelDisconnected(hostId: string): void;
}

export class TunnelHub {
  readonly #callbacks: TunnelRegistrationCallbacks;
  readonly #socketsByHostId = new Map<string, WebSocket>();

  constructor(callbacks: TunnelRegistrationCallbacks) {
    this.#callbacks = callbacks;
  }

  disconnectHost(hostId: string, code = 4000, reason = "Host removed"): void {
    const ws = this.#socketsByHostId.get(hostId);
    if (!ws) return;
    this.#socketsByHostId.delete(hostId);
    try {
      ws.close(code, reason);
    } catch {
    }
  }

  attachSocket(ws: WebSocket): void {
    const transport = new TunnelT3Transport(ws);
    let registeredHostId: string | null = null;

    ws.on("message", (raw) => {
      const parsed = TunnelToServerMessageSchema.safeParse(JSON.parse(raw.toString()));
      if (!parsed.success) return;
      const msg = parsed.data;
      if (msg.type === "tunnel_hello") {
        if (
          this.#callbacks.requiredSecret &&
          msg.secret !== this.#callbacks.requiredSecret
        ) {
          ws.close(1008, "Invalid tunnel secret");
          return;
        }
        registeredHostId = `tunnel-${crypto.randomBytes(4).toString("hex")}`;
        this.#socketsByHostId.set(registeredHostId, ws);
        const welcome: ServerToTunnelMessage = {
          type: "tunnel_welcome",
          hostId: registeredHostId,
        };
        ws.send(JSON.stringify(welcome));
        this.#callbacks.onTunnelConnected({
          hostId: registeredHostId,
          hostName: msg.hostName,
          ownerName: msg.ownerName,
          ownerUserId: msg.ownerUserId ?? null,
          transport,
        });
        return;
      }
      transport.handleMessage(msg);
    });

    ws.on("close", () => {
      transport.dispose("T3 connector disconnected");
      if (registeredHostId) {
        if (this.#socketsByHostId.get(registeredHostId) === ws) {
          this.#socketsByHostId.delete(registeredHostId);
        }
        this.#callbacks.onTunnelDisconnected(registeredHostId);
      }
    });
  }
}
