import { z } from "zod";
import { type T3Rpc, mintTicket } from "./rpc.ts";
import type { T3Transport } from "./transport.ts";

const FRAME_QUALITY = 60;
const LONGEST_TITLE = 160;

const PageSchema = z.object({ url: z.string(), title: z.string() });
const SessionSchema = z.object({
  tabId: z.string(),
  navStatus: z.discriminatedUnion("_tag", [
    z.object({ _tag: z.literal("Idle") }),
    PageSchema.extend({ _tag: z.literal("Loading") }),
    PageSchema.extend({ _tag: z.literal("Success") }),
    PageSchema.extend({ _tag: z.literal("LoadFailed") }),
  ]),
  runtime: z.enum(["desktop", "server"]).optional(),
  headless: z.boolean().optional(),
  updatedAt: z.string(),
});
const ListSchema = z.object({ sessions: z.array(SessionSchema) });

export interface PreviewPage {
  readonly id: string;
  readonly title: string;
  readonly address: string;
  readonly state: "loading" | "open" | "failed";
  readonly hasStream: boolean;
  readonly updatedAt: string;
}

export interface PageWatch {
  next(): void;
  stop(): void;
}

export function withoutSecrets(address: string): string {
  if (!URL.canParse(address)) return "";
  const { protocol, host, pathname } = new URL(address);
  if (protocol === "http:" || protocol === "https:") return `${protocol}//${host}${pathname}`;
  return protocol === "file:" ? decodeURIComponent(pathname.slice(pathname.lastIndexOf("/") + 1)) : protocol;
}

export class T3PreviewClient {
  readonly #transport: T3Transport;
  readonly #rpc: T3Rpc;

  constructor(transport: T3Transport, rpc: T3Rpc) {
    this.#transport = transport;
    this.#rpc = rpc;
  }

  async list(threadId: string): Promise<PreviewPage[]> {
    const { sessions } = ListSchema.parse(await this.#rpc.call("preview.list", { threadId }));
    return sessions
      .flatMap(({ tabId, navStatus, runtime, headless, updatedAt }): PreviewPage[] => {
        if (navStatus._tag === "Idle") return [];
        const address = withoutSecrets(navStatus.url);
        const title = navStatus.url.includes(navStatus.title) ? address : navStatus.title.slice(0, LONGEST_TITLE);
        const state = navStatus._tag === "Loading" ? "loading" : navStatus._tag === "LoadFailed" ? "failed" : "open";
        return [{ id: tabId, title, address, state, hasStream: runtime === "server" || headless === true, updatedAt }];
      })
      .toSorted((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  async watch(threadId: string, tabId: string, width: number, onPicture: (jpeg: Uint8Array) => void, onGone: () => void): Promise<PageWatch> {
    const query = new URLSearchParams({
      threadId,
      tabId,
      maxWidth: String(width),
      maxHeight: String(width),
      quality: String(FRAME_QUALITY),
      interactive: "false",
      wsTicket: await mintTicket(this.#transport, "media"),
    });
    const socket = await this.#transport.openWebSocket(`/api/preview-stream/ws?${query}`, {});
    socket.onMessage((data) => typeof data !== "string" && onPicture(data));
    socket.onClose(onGone);
    socket.onError(onGone);
    return {
      next: () => socket.sendText(JSON.stringify({ type: "ack" })),
      stop: () => socket.close(1000, "nobody looks"),
    };
  }
}
