import WebSocket from "ws";

export interface T3HttpResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: Uint8Array;
}

export interface T3SocketHandle {
  sendText(data: string): void;
  sendBinary(data: Uint8Array): void;
  close(code?: number, reason?: string): void;
  onMessage(handler: (data: string | Uint8Array) => void): void;
  onClose(handler: (code: number, reason: string) => void): void;
  onError(handler: (error: Error) => void): void;
}

export interface T3Transport {
  readonly baseUrl?: string;
  request(
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: Uint8Array,
  ): Promise<T3HttpResponse>;
  openWebSocket(path: string, headers: Record<string, string>): Promise<T3SocketHandle>;
}

export class DirectT3Transport implements T3Transport {
  readonly #baseUrl: string;
  readonly #baseOrigin: string;
  readonly #token: string;
  readonly #mcpToken: string | null;

  constructor(baseUrl: string, token: string, mcpToken: string | null = null) {
    this.#baseUrl = baseUrl.replace(/\/+$/, "");
    this.#baseOrigin = new URL(this.#baseUrl).origin;
    this.#token = token;
    this.#mcpToken = mcpToken;
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  #resolveHttpUrl(path: string): string {
    const trimmed = path.trim();
    if (trimmed.length === 0 || trimmed.startsWith("//") || trimmed.includes("\\")) {
      throw new Error("Invalid T3 request path");
    }
    const resolved =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? new URL(trimmed)
        : new URL(trimmed.startsWith("/") ? trimmed : `/${trimmed}`, `${this.#baseUrl}/`);
    if (resolved.origin !== this.#baseOrigin) {
      throw new Error("Cross-origin T3 request rejected");
    }
    return resolved.toString();
  }

  #resolveWsUrl(path: string): string {
    const httpUrl = this.#resolveHttpUrl(path);
    if (httpUrl.startsWith("https://")) {
      return `wss://${httpUrl.slice("https://".length)}`;
    }
    return `ws://${httpUrl.slice("http://".length)}`;
  }

  #authHeaders(path: string, headers: Record<string, string>): Record<string, string> {
    const isMcp = path === "/mcp" || path.startsWith("/mcp?") || path.endsWith("/mcp");
    const token = isMcp && this.#mcpToken ? this.#mcpToken : this.#token;
    const base: Record<string, string> = {
      "User-Agent": "t3-office/1.0",
      ...headers,
    };
    if (token.length === 0) {
      return base;
    }
    return {
      ...base,
      Authorization: `Bearer ${token}`,
    };
  }

  async request(
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: Uint8Array,
  ): Promise<T3HttpResponse> {
    const url = this.#resolveHttpUrl(path);
    const response = await fetch(url, {
      method,
      headers: this.#authHeaders(path, headers),
      body: body ? Buffer.from(body) : undefined,
      redirect: "error",
    });
    const arrayBuffer = await response.arrayBuffer();
    const outHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      outHeaders[key.toLowerCase()] = value;
    });
    return {
      status: response.status,
      headers: outHeaders,
      body: new Uint8Array(arrayBuffer),
    };
  }

  openWebSocket(path: string, headers: Record<string, string>): Promise<T3SocketHandle> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.#resolveWsUrl(path), {
        headers: this.#authHeaders(path, headers),
      });
      const messageHandlers: Array<(data: string | Uint8Array) => void> = [];
      const closeHandlers: Array<(code: number, reason: string) => void> = [];
      const errorHandlers: Array<(error: Error) => void> = [];
      let settled = false;

      ws.on("open", () => {
        settled = true;
        resolve({
          sendText(data) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(data);
            }
          },
          sendBinary(data) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(data);
            }
          },
          close(code, reason) {
            if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
              ws.close(code, reason);
            }
          },
          onMessage(handler) {
            messageHandlers.push(handler);
          },
          onClose(handler) {
            closeHandlers.push(handler);
          },
          onError(handler) {
            errorHandlers.push(handler);
          },
        });
      });

      ws.on("message", (data, isBinary) => {
        const payload = isBinary
          ? new Uint8Array(Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer))
          : data.toString();
        for (const handler of messageHandlers) {
          handler(payload);
        }
      });

      ws.on("close", (code, reason) => {
        for (const handler of closeHandlers) {
          handler(code, reason.toString());
        }
      });

      ws.on("error", (err) => {
        if (!settled) {
          settled = true;
          reject(err);
          return;
        }
        for (const handler of errorHandlers) {
          handler(err);
        }
      });
    });
  }
}
