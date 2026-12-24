import type { Envelope, Letter, MailNews, MailRequest, Pigeonhole } from "@t3-office/protocol";
import type { PageLink } from "./page.ts";

export class MailStore {
  readonly #send: (request: MailRequest) => void;
  readonly #listeners = new Set<() => void>();
  selfId = "";
  holes: readonly Pigeonhole[] = [];
  envelopes: readonly Envelope[] = [];
  letter: Letter | null = null;
  edition = 0;
  pointAt: ((clientX: number, clientY: number) => PageLink | null) | null = null;

  constructor(send: (request: MailRequest) => void) {
    this.#send = send;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  join(selfId: string): void {
    this.selfId = selfId;
    this.letter = null;
    this.#notify();
  }

  hear(news: MailNews): void {
    if (news.type === "rack_shown") this.holes = news.holes;
    else if (news.type === "your_envelopes") this.envelopes = news.envelopes;
    else this.letter = news.letter;
    this.#notify();
  }

  take(): void {
    if (this.envelopes[0]) this.#send({ type: "open_letter", id: this.envelopes[0].id });
  }

  putAway(): void {
    if (!this.letter) return;
    this.#send({ type: "throw_letter_away", id: this.letter.id });
    this.letter = null;
    this.#notify();
  }

  #notify(): void {
    this.edition += 1;
    for (const listener of this.#listeners) listener();
  }
}
