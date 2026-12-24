import WebSocket from "ws";
import {
  ServerToTunnelMessageSchema,
  type ServerToTunnelMessage,
  type TunnelToServerMessage,
} from "@t3-office/protocol";

export interface ConnectorOptions {
  readonly serverUrl: string;
  readonly localT3Url: string;
  readonly localT3Token: string;
  readonly hostName: string;
  readonly ownerName: string;
  readonly secret?: string;
}

export class T3OfficeConnector {
  readonly #options: ConnectorOptions;
  readonly #localStreams = new Map<string, WebSocket>();
  #tunnelWs: WebSocket | null = null;
  #stopped = false;
  #reconnectDelayMs = 1000;

  constructor(options: ConnectorOptions) {
    this.#options = options;
  }

  start(): void {
    this.#stopped = false;
    this.#connect();
  }

  stop(): void {
    this.#stopped = true;
    for (const stream of this.#localStreams.values()) {
      stream.close();
    }
    this.#localStreams.clear();
    this.#tunnelWs?.close();
    this.#tunnelWs = null;
  }

  #send(msg: TunnelToServerMessage): void {
    if (this.#tunnelWs && this.#tunnelWs.readyState === WebSocket.OPEN) {
      this.#tunnelWs.send(JSON.stringify(msg));
    }
  }

  #resolveLocalHttp(path: string): string {
    const base = this.#options.localT3Url.replace(/\/+$/, "");
    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }
    const normalized = path.startsWith("/") ? path : `/${path}`;
    return `${base}${normalized}`;
  }

  #resolveLocalWs(path: string): string {
    const httpUrl = this.#resolveLocalHttp(path);
    if (httpUrl.startsWith("https://")) {
      return `wss://${httpUrl.slice("https://".length)}`;
    }
    return `ws://${httpUrl.slice("http://".length)}`;
  }

  #mergeAuthHeaders(headers: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() !== "host") {
        out[k] = v;
      }
    }
    if (this.#options.localT3Token.length > 0 && !out.authorization && !out.Authorization) {
      out.Authorization = `Bearer ${this.#options.localT3Token}`;
    }
    return out;
  }

  #connect(): void {
    if (this.#stopped) return;
    const base = this.#options.serverUrl.replace(/\/+$/, "");
    const wsUrl = base.startsWith("http://")
      ? `ws://${base.slice("http://".length)}/ws/tunnel`
      : base.startsWith("https://")
        ? `wss://${base.slice("https://".length)}/ws/tunnel`
        : base.endsWith("/ws/tunnel")
          ? base
          : `${base}/ws/tunnel`;

    const ws = new WebSocket(wsUrl);
    this.#tunnelWs = ws;

    ws.on("open", () => {
      this.#reconnectDelayMs = 1000;
      this.#send({
        type: "tunnel_hello",
        hostName: this.#options.hostName,
        ownerName: this.#options.ownerName,
        secret: this.#options.secret,
      });
    });

    ws.on("message", (raw) => {
      const parsed = ServerToTunnelMessageSchema.safeParse(JSON.parse(raw.toString()));
      if (!parsed.success) return;
      void this.#handleServerMessage(parsed.data);
    });

    ws.on("close", () => {
      for (const stream of this.#localStreams.values()) {
        stream.close();
      }
      this.#localStreams.clear();
      if (!this.#stopped) {
        const delay = this.#reconnectDelayMs;
        this.#reconnectDelayMs = Math.min(this.#reconnectDelayMs * 2, 15_000);
        setTimeout(() => this.#connect(), delay);
      }
    });

    ws.on("error", (err) => {
      process.stderr.write(`[t3-office-link] tunnel error: ${err.message}\n`);
    });
  }

  async #handleServerMessage(msg: ServerToTunnelMessage): Promise<void> {
    if (msg.type === "tunnel_welcome") {
      process.stdout.write(
        `[t3-office-link] connected as host "${this.#options.hostName}" (id: ${msg.hostId})\n`,
      );
      return;
    }

    if (msg.type === "http_req") {
      try {
        const response = await fetch(this.#resolveLocalHttp(msg.path), {
          method: msg.method,
          headers: this.#mergeAuthHeaders(msg.headers),
          body: msg.bodyBase64 ? Buffer.from(msg.bodyBase64, "base64") : undefined,
        });
        const buf = Buffer.from(await response.arrayBuffer());
        const headers: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
        this.#send({
          type: "http_res",
          reqId: msg.reqId,
          status: response.status,
          headers,
          bodyBase64: buf.toString("base64"),
        });
      } catch (err) {
        this.#send({
          type: "http_err",
          reqId: msg.reqId,
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    if (msg.type === "ws_open") {
      const localWs = new WebSocket(this.#resolveLocalWs(msg.path), {
        headers: this.#mergeAuthHeaders(msg.headers),
      });
      this.#localStreams.set(msg.streamId, localWs);

      localWs.on("open", () => {
        this.#send({ type: "ws_opened", streamId: msg.streamId });
      });

      localWs.on("message", (data, isBinary) => {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        this.#send({
          type: "ws_frame",
          streamId: msg.streamId,
          isBinary,
          dataBase64: buf.toString("base64"),
        });
      });

      localWs.on("close", (code, reason) => {
        this.#localStreams.delete(msg.streamId);
        this.#send({
          type: "ws_close",
          streamId: msg.streamId,
          code,
          reason: reason.toString(),
        });
      });

      localWs.on("error", (err) => {
        this.#localStreams.delete(msg.streamId);
        this.#send({
          type: "ws_close",
          streamId: msg.streamId,
          code: 1011,
          reason: err.message,
        });
      });
      return;
    }

    if (msg.type === "ws_frame") {
      const localWs = this.#localStreams.get(msg.streamId);
      if (localWs && localWs.readyState === WebSocket.OPEN) {
        const buf = Buffer.from(msg.dataBase64, "base64");
        localWs.send(msg.isBinary ? buf : buf.toString("utf8"));
      }
      return;
    }

    if (msg.type === "ws_close") {
      const localWs = this.#localStreams.get(msg.streamId);
      if (localWs) {
        this.#localStreams.delete(msg.streamId);
        localWs.close(msg.code, msg.reason);
      }
    }
  }
}
