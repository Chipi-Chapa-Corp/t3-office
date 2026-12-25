import { z } from "zod";
import type { T3SocketHandle, T3Transport } from "./transport.ts";

const ANSWERS_WITHIN_MS = 10_000;
const IDLE_MS = 60_000;

const TicketSchema = z.object({ ticket: z.string().min(1) });
const ExitSchema = z.object({
  _tag: z.literal("Exit"),
  requestId: z.coerce.string(),
  exit: z.discriminatedUnion("_tag", [z.object({ _tag: z.literal("Success"), value: z.unknown() }), z.object({ _tag: z.literal("Failure") })]),
});

const isFine = (status: number): boolean => status >= 200 && status < 300;

export async function mintTicket(transport: T3Transport, use: "rpc" | "media"): Promise<string> {
  const own = await transport.request("POST", `/api/auth/websocket-ticket/${use}`, {});
  const { status, body } = isFine(own.status) ? own : await transport.request("POST", "/api/auth/websocket-ticket", {});
  if (!isFine(status)) throw new Error(`Failed to mint T3 ${use} ticket (${status})`);
  return TicketSchema.parse(JSON.parse(new TextDecoder().decode(body))).ticket;
}

interface Call {
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

export class T3Rpc {
  readonly #transport: T3Transport;
  readonly #calls = new Map<string, Call>();
  #socket: Promise<T3SocketHandle> | null = null;
  #resting: ReturnType<typeof setTimeout> | null = null;
  #asked = 0;

  constructor(transport: T3Transport) {
    this.#transport = transport;
  }

  async call(tag: string, payload: unknown): Promise<unknown> {
    if (this.#resting) clearTimeout(this.#resting);
    this.#resting = null;
    const socket = await (this.#socket ??= this.#open());
    this.#asked += 1;
    const id = String(this.#asked);
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => this.#take(id)?.reject(new Error(`T3 did not answer ${tag}`)), ANSWERS_WITHIN_MS);
        this.#calls.set(id, { resolve, reject, timer });
        socket.sendText(JSON.stringify({ _tag: "Request", id, tag, payload, headers: [] }));
      });
    } finally {
      if (this.#calls.size === 0) this.#rest(socket);
    }
  }

  #open(): Promise<T3SocketHandle> {
    const forget = () => {
      if (this.#socket === opening) this.#socket = null;
    };
    const connect = async () => {
      const ticket = await mintTicket(this.#transport, "rpc");
      const socket = await this.#transport.openWebSocket(`/ws?wsTicket=${encodeURIComponent(ticket)}&orchestrationProtocol=2`, {});
      const lose = (error: Error) => {
        if (this.#socket !== opening) return;
        forget();
        for (const id of [...this.#calls.keys()]) this.#take(id)?.reject(error);
      };
      socket.onMessage((data) => typeof data === "string" && this.#hear(data));
      socket.onError(lose);
      socket.onClose((code, reason) => lose(new Error(`T3 closed the RPC socket (${code}${reason ? `: ${reason}` : ""})`)));
      return socket;
    };
    const opening = connect();
    opening.catch(forget);
    return opening;
  }

  #hear(data: string): void {
    const parsed: unknown = JSON.parse(data);
    for (const frame of Array.isArray(parsed) ? parsed : [parsed]) {
      const { success, data: answer } = ExitSchema.safeParse(frame);
      if (!success) continue;
      const call = this.#take(answer.requestId);
      if (answer.exit._tag === "Success") call?.resolve(answer.exit.value);
      else call?.reject(new Error("T3 rejected the request"));
    }
  }

  #take(id: string): Call | undefined {
    const call = this.#calls.get(id);
    if (call) clearTimeout(call.timer);
    this.#calls.delete(id);
    return call;
  }

  #rest(socket: T3SocketHandle): void {
    if (this.#resting) clearTimeout(this.#resting);
    this.#resting = setTimeout(() => {
      this.#socket = null;
      socket.close(1000, "idle");
    }, IDLE_MS);
    this.#resting.unref();
  }
}
