const REQUESTS = new Set(["enter_elsewhere", "leave_elsewhere", "tell_deed", "restart_elsewhere"]);
export class ElsewhereDesk {
    #chronicles;
    #office;
    #broadcast;
    constructor(chronicles, office, broadcast) {
        this.#chronicles = chronicles;
        this.#office = office;
        this.#broadcast = broadcast;
    }
    isAbout(message) {
        return REQUESTS.has(message.type);
    }
    handle(request, avatarId, reply) {
        if (request.type === "enter_elsewhere") {
            const avatar = this.#office.enterElsewhere(avatarId, request);
            if (!avatar)
                return;
            reply({ type: "chronicle_opened", chronicle: this.#chronicles.open(request, request.brief) });
            this.#broadcast({ type: "avatar_updated", avatar });
            return;
        }
        const where = this.#office.getAvatar(avatarId)?.elsewhere;
        if (!where)
            return;
        if (request.type === "leave_elsewhere") {
            const avatar = this.#office.leaveElsewhere(avatarId);
            if (avatar)
                this.#broadcast({ type: "avatar_updated", avatar });
        }
        else if (request.type === "tell_deed") {
            const deed = this.#chronicles.tell(where, request.visit, request.what, avatarId);
            if (deed)
                this.#broadcast({ type: "deed_told", place: where.place, copy: where.copy, visit: request.visit, deed });
        }
        else {
            const chronicle = this.#chronicles.restart(where, request.visit, request.brief);
            if (chronicle)
                this.#broadcast({ type: "chronicle_opened", chronicle });
        }
    }
    remind({ elsewhere }, reply) {
        if (elsewhere)
            reply({ type: "chronicle_opened", chronicle: this.#chronicles.open(elsewhere, "") });
    }
    save() {
        this.#chronicles.save();
    }
}
