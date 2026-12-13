import { z } from "zod";
import type { T3Transport } from "./transport.ts";

const TicketResponseSchema = z.object({
  ticket: z.string().min(1),
});

export type T3AssetLookup =
  | { readonly kind: "media-file"; readonly threadId: string; readonly path: string }
  | {
      readonly kind: "attachment";
      readonly attachmentId: string;
      readonly fileName?: string;
      readonly mimeType?: string;
    };

export class T3AssetClient {
  readonly #transport: T3Transport;
  readonly #cache = new Map<string, { url: string; expiresAt: number }>();

  constructor(transport: T3Transport) {
    this.#transport = transport;
  }

  async #mintRpcTicket(): Promise<string> {
    const res = await this.#transport.request("POST", "/api/auth/websocket-ticket/rpc", {});
    if (res.status >= 200 && res.status < 300) {
      return TicketResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body))).ticket;
    }
    const fallback = await this.#transport.request("POST", "/api/auth/websocket-ticket", {});
    if (fallback.status < 200 || fallback.status >= 300) {
      throw new Error(`Failed to mint T3 RPC ticket (${fallback.status})`);
    }
    return TicketResponseSchema.parse(JSON.parse(new TextDecoder().decode(fallback.body))).ticket;
  }

  async createSignedUrl(lookup: T3AssetLookup): Promise<string> {
    const cacheKey = JSON.stringify(lookup);
    const cached = this.#cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }

    const resource =
      lookup.kind === "media-file"
        ? {
            _tag: "media-file",
            threadId: lookup.threadId,
            path: lookup.path,
          }
        : {
            _tag: "attachment",
            attachmentId: lookup.attachmentId,
            ...(lookup.fileName ? { fileName: lookup.fileName } : {}),
            ...(lookup.mimeType ? { mimeType: lookup.mimeType } : {}),
            disposition: "inline",
          };

    const ticket = await this.#mintRpcTicket();
    const socket = await this.#transport.openWebSocket(
      `/ws?wsTicket=${encodeURIComponent(ticket)}&orchestrationProtocol=2`,
      {},
    );

    const requestId = `${Date.now()}`;
    const signedUrl = await new Promise<string>((resolve, reject) => {
      let settled = false;
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      };
      const succeed = (url: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(url);
      };

      const timer = setTimeout(() => {
        socket.close(1000, "timeout");
        fail(new Error("Timed out signing T3 asset URL"));
      }, 10_000);

      socket.onMessage((raw) => {
        if (typeof raw !== "string") return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return;
        }
        const frames = Array.isArray(parsed) ? parsed : [parsed];
        for (const frame of frames) {
          if (typeof frame !== "object" || frame === null) continue;
          const rec = frame as Record<string, unknown>;
          if (rec._tag !== "Exit" || String(rec.requestId) !== requestId) continue;
          socket.close(1000, "done");
          const exit = rec.exit as Record<string, unknown> | undefined;
          if (exit?._tag === "Success") {
            const val = exit.value as Record<string, unknown> | undefined;
            const resolved =
              typeof val?.relativeUrl === "string" && val.relativeUrl.length > 0
                ? val.relativeUrl
                : typeof val?.url === "string" && val.url.length > 0
                  ? val.url
                  : null;
            if (resolved) {
              succeed(resolved);
              return;
            }
          }
          fail(new Error("T3 asset signing rejected request"));
          return;
        }
      });

      socket.onError((err) => {
        fail(err);
      });

      socket.onClose((code, reason) => {
        fail(new Error(`T3 RPC socket closed (${code}${reason ? `: ${reason}` : ""})`));
      });

      socket.sendText(
        JSON.stringify({
          _tag: "Request",
          id: requestId,
          tag: "assets.createUrl",
          payload: { resource },
          headers: [],
        }),
      );
    });

    this.#cache.set(cacheKey, {
      url: signedUrl,
      expiresAt: Date.now() + 4 * 60_000,
    });
    return signedUrl;
  }
}
