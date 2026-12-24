import type { ClientMessage, MinigameEventMessage } from "@t3-office/protocol";

type GameMessage = Extract<ClientMessage, { type: "minigame_event" | "report_game_result" }>;

const RESEND_WINDOW_MS = 45_000;
const REMEMBERED_EVENTS = 500;
const REALTIME_EVENT_TYPES: ReadonlySet<unknown> = new Set(["pp_paddle", "pp_spectate"]);

export function isRealtimeMatchPayload(payload: Readonly<Record<string, unknown>>): boolean {
  return REALTIME_EVENT_TYPES.has(payload.type);
}

export class MatchLink {
  readonly #transmit: (message: ClientMessage) => void;
  readonly #undelivered = new Map<string, { readonly message: GameMessage; readonly createdAt: number }>();
  readonly #receivedIds = new Set<string>();
  #joined = false;
  #resumeFrom: number | undefined;

  constructor(transmit: (message: ClientMessage) => void) {
    this.#transmit = transmit;
  }

  get resumeFrom(): number | undefined {
    return this.#resumeFrom;
  }

  send(message: GameMessage): void {
    if (message.type === "minigame_event" && isRealtimeMatchPayload(message.payload)) {
      if (this.#joined) this.#transmit(message);
      return;
    }
    const deliveryId = crypto.randomUUID();
    const tracked = { ...message, deliveryId };
    this.#undelivered.set(deliveryId, { message: tracked, createdAt: Date.now() });
    if (this.#joined) this.#transmit(tracked);
  }

  onJoined(serverTimeMs: number | undefined): void {
    this.#joined = true;
    this.#resumeFrom ??= serverTimeMs;
    const oldestAllowed = Date.now() - RESEND_WINDOW_MS;
    for (const [deliveryId, { message, createdAt }] of this.#undelivered) {
      if (createdAt < oldestAllowed) this.#undelivered.delete(deliveryId);
      else this.#transmit(message);
    }
  }

  onDisconnected(): void {
    this.#joined = false;
  }

  onDelivered(deliveryId: string): void {
    this.#undelivered.delete(deliveryId);
  }

  accept(event: MinigameEventMessage): boolean {
    if (!this.#joined) return false;
    if (event.deliveryId === undefined) return true;
    if (this.#receivedIds.has(event.deliveryId)) return false;
    this.#receivedIds.add(event.deliveryId);
    if (this.#receivedIds.size > REMEMBERED_EVENTS) {
      const [oldest] = this.#receivedIds;
      this.#receivedIds.delete(oldest!);
    }
    this.#resumeFrom = event.timestamp;
    return true;
  }
}
