import type { AvatarState, ClientMessage, ElsewhereRequest, ServerMessage } from "@t3-office/protocol";
import type { Chronicles } from "./chronicles.ts";
import type { OfficeState } from "./officeState.ts";

type Send = (message: ServerMessage) => void;
const REQUESTS: ReadonlySet<string> = new Set<ElsewhereRequest["type"]>(["enter_elsewhere", "leave_elsewhere", "tell_deed", "restart_elsewhere"]);

export class ElsewhereDesk {
  readonly #chronicles: Chronicles;
  readonly #office: OfficeState;
  readonly #broadcast: Send;

  constructor(chronicles: Chronicles, office: OfficeState, broadcast: Send) {
    this.#chronicles = chronicles;
    this.#office = office;
    this.#broadcast = broadcast;
  }

  isAbout(message: ClientMessage): message is ElsewhereRequest {
    return REQUESTS.has(message.type);
  }

  handle(request: ElsewhereRequest, avatarId: string, reply: Send): void {
    if (request.type === "enter_elsewhere") {
      const avatar = this.#office.enterElsewhere(avatarId, request);
      if (!avatar) return;
      reply({ type: "chronicle_opened", chronicle: this.#chronicles.open(request, request.brief) });
      this.#broadcast({ type: "avatar_updated", avatar });
      return;
    }
    const where = this.#office.getAvatar(avatarId)?.elsewhere;
    if (!where) return;
    if (request.type === "leave_elsewhere") {
      const avatar = this.#office.leaveElsewhere(avatarId);
      if (avatar) this.#broadcast({ type: "avatar_updated", avatar });
    } else if (request.type === "tell_deed") {
      const deed = this.#chronicles.tell(where, request.visit, request.what, avatarId);
      if (deed) this.#broadcast({ type: "deed_told", place: where.place, copy: where.copy, visit: request.visit, deed });
    } else {
      const chronicle = this.#chronicles.restart(where, request.visit, request.brief);
      if (chronicle) this.#broadcast({ type: "chronicle_opened", chronicle });
    }
  }

  remind({ elsewhere }: AvatarState, reply: Send): void {
    if (elsewhere) reply({ type: "chronicle_opened", chronicle: this.#chronicles.open(elsewhere, "") });
  }

  save(): void {
    this.#chronicles.save();
  }
}
