import { randomUUID } from "node:crypto";
export const MAX_FOLLOW_UPS = 2;
const PASS = "PASS";
const QUESTION_LINE = /^ASK (.+?): (.+)$/m;
export class MeetingRoom {
    #threads;
    #onChange;
    #plan;
    #id = randomUUID();
    #since = Date.now();
    #seats;
    #dismissal = new AbortController();
    #messages = [];
    #minutes = null;
    #talk = Promise.resolve();
    #asked = 0;
    #talks = 0;
    constructor(plan, threads, onChange) {
        this.#plan = plan;
        this.#threads = threads;
        this.#onChange = onChange;
        this.#seats = plan.robots.map((robot) => ({ robot: { ...robot, place: null, state: "listening" }, heard: 0 }));
    }
    get state() {
        const { topic, convenerId, tableId } = this.#plan;
        const robots = this.#seats.map(({ robot }) => robot);
        return {
            id: this.#id,
            topic,
            convenerId,
            tableId,
            since: this.#since,
            isTalking: this.#talks > 0,
            robots,
            messages: this.#messages,
            minutes: this.#minutes,
        };
    }
    say(author, text) {
        this.#write(author, false, text);
        this.#asked = this.#messages.length;
        return this.#continue(() => true);
    }
    inviteBusy() {
        return this.#continue(({ robot }) => robot.state === "busy");
    }
    async dismiss() {
        this.#dismissal.abort();
        await this.#talk;
    }
    async writeMinutes() {
        await this.#talk;
        if (!this.#messages.some(({ isRobot }) => isRobot))
            return null;
        for (const seat of this.#seats) {
            const minutes = await this.#ask(seat, "The meeting is over. Write its minutes for the threads that took part: what was decided, who does what, what stays open. At most 150 words, only what was said here.", new AbortController().signal);
            if (!minutes)
                continue;
            this.#minutes = minutes;
            this.#onChange();
            return minutes;
        }
        return null;
    }
    #continue(isInvited) {
        const isWaitedFor = (seat) => seat.heard < this.#asked && isInvited(seat);
        if (!this.#seats.some(isWaitedFor))
            return this.#talk;
        this.#talks += 1;
        this.#talk = this.#talk
            .then(() => this.#holdRound(this.#seats.filter(isWaitedFor)))
            .finally(() => {
            this.#talks -= 1;
            this.#onChange();
        });
        return this.#talk;
    }
    async #comeToTable(seat) {
        if (await this.#threads.isBusy(seat.robot).catch(() => false))
            this.#show(seat, "busy");
        else if (!seat.robot.place) {
            const taken = this.#seats.flatMap(({ robot }) => robot.place ?? []);
            seat.robot = { ...seat.robot, place: this.#threads.findPlace(taken) };
            this.#onChange();
        }
    }
    async #holdRound(seats) {
        await Promise.all(seats.map((seat) => this.#comeToTable(seat)));
        const turns = seats.map((seat) => ({ seat, question: null }));
        let followUps = 0;
        for (let turn = turns.shift(); turn && !this.#dismissal.signal.aborted; turn = turns.shift()) {
            const { seat, question } = turn;
            const answer = await this.#ask(seat, question ?? "It is your turn. Answer in at most 80 words.", this.#dismissal.signal);
            if (!answer || answer === PASS)
                continue;
            this.#write(seat.robot.name, true, answer.replace(QUESTION_LINE, "$1, $2"));
            const [, name, asked] = QUESTION_LINE.exec(answer) ?? [];
            const addressed = this.#seats.find((other) => other !== seat && other.robot.name === name);
            const isStillToSpeak = turns.some((next) => next.seat === addressed);
            if (!addressed || isStillToSpeak || followUps === MAX_FOLLOW_UPS)
                continue;
            followUps += 1;
            turns.push({ seat: addressed, question: `${seat.robot.name} asks you: ${asked} Answer in at most 80 words.` });
        }
    }
    #hear(seat) {
        const { topic, convenerName } = this.#plan;
        const others = this.#seats.filter((other) => other !== seat).map(({ robot }) => robot.name);
        const intro = [
            `[T3 Office] ${convenerName} called you to a meeting about: ${topic}`,
            `Also here: ${others.join(", ") || "nobody else"}. Everybody reads one shared chat and speaks in turn.`,
            `Only talk: do not start work, change files or use tools unless a person at the table asks for it. Add what the others have not said. If you have nothing to add, answer only ${PASS}. To ask another robot one question, end with a line: ASK <its name>: <question>`,
        ];
        const news = this.#messages.slice(seat.heard).filter(({ author, isRobot }) => !isRobot || author !== seat.robot.name);
        return [...(seat.heard === 0 ? intro : ["[T3 Office] The meeting goes on."]), ...news.map(({ author, text }) => `${author}: ${text}`)];
    }
    async #ask(seat, request, signal) {
        const heard = this.#messages.length;
        try {
            if (await this.#threads.isBusy(seat.robot)) {
                this.#show(seat, "busy");
                return null;
            }
            this.#show(seat, "answering");
            const answer = await this.#threads.ask(seat.robot, [...this.#hear(seat), request].join("\n\n"), signal);
            seat.heard = heard;
            this.#show(seat, "listening");
            return answer.trim();
        }
        catch {
            this.#show(seat, signal.aborted ? "listening" : "failed");
            return null;
        }
    }
    #show(seat, state) {
        seat.robot = { ...seat.robot, state };
        this.#onChange();
    }
    #write(author, isRobot, text) {
        this.#messages = [...this.#messages, { id: randomUUID(), author, isRobot, text, at: Date.now() }];
        this.#onChange();
    }
}
