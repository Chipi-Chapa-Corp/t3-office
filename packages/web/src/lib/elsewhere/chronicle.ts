import type { Chronicle, Deed, ElsewhereRequest, ServerMessage, Whereabouts } from "@t3-office/protocol";
import type { Log } from "./elsewhere.ts";

type News = Extract<ServerMessage, { readonly type: "chronicle_opened" | "deed_told" }>;

const NOTHING: readonly Deed[] = [];

export const noteOfPlace = (place: string, copy: string, name: string): string => `${place}-${copy}-${name}`;

export class ElsewhereStore implements Log {
  readonly #send: (request: ElsewhereRequest) => void;
  #where: Whereabouts | null = null;
  #chronicle: Chronicle | null = null;

  constructor(send: (request: ElsewhereRequest) => void) {
    this.#send = send;
  }

  get where(): Whereabouts | null {
    return this.#where;
  }

  get brief(): string | null {
    return this.#chronicle?.brief ?? null;
  }

  enter(request: Extract<ElsewhereRequest, { readonly type: "enter_elsewhere" }>): void {
    this.#where = { place: request.place, copy: request.copy };
    this.#chronicle = null;
    this.#send(request);
  }

  leave(): void {
    this.settle(null);
    this.#send({ type: "leave_elsewhere" });
  }

  settle(where: Whereabouts | null): void {
    if (where?.place !== this.#where?.place || where?.copy !== this.#where?.copy) this.#chronicle = null;
    this.#where = where && { place: where.place, copy: where.copy };
  }

  hear(news: News): void {
    if (news.type === "chronicle_opened") {
      this.#where ??= { place: news.chronicle.place, copy: news.chronicle.copy };
      if (this.#isHere(news.chronicle)) this.#chronicle = news.chronicle;
    } else if (this.#chronicle && this.#isHere(news) && news.visit === this.#chronicle.visit) {
      this.#chronicle = { ...this.#chronicle, deeds: [...this.#chronicle.deeds, news.deed] };
    }
  }

  read(): readonly Deed[] {
    return this.#chronicle?.deeds ?? NOTHING;
  }

  tell(what: string): void {
    if (this.#chronicle) this.#send({ type: "tell_deed", visit: this.#chronicle.visit, what });
  }

  restart(brief: string): void {
    if (this.#chronicle) this.#send({ type: "restart_elsewhere", visit: this.#chronicle.visit, brief });
  }

  #isHere({ place, copy }: Whereabouts): boolean {
    return place === this.#where?.place && copy === this.#where.copy;
  }
}
