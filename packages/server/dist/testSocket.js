import { onTestFinished } from "vitest";
import WebSocket from "ws";
import { ServerMessageSchema } from "@t3-office/protocol";
export class TestSocket {
    #ws;
    #queue = [];
    #waiters = [];
    constructor(ws) {
        this.#ws = ws;
        ws.on("message", (raw) => {
            const parsed = ServerMessageSchema.parse(JSON.parse(raw.toString()));
            const waiter = this.#waiters.shift();
            if (waiter) {
                waiter(parsed);
            }
            else {
                this.#queue.push(parsed);
            }
        });
    }
    static connect(port) {
        return new Promise((resolve, reject) => {
            const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
            ws.once("open", () => resolve(new TestSocket(ws)));
            ws.once("error", reject);
        });
    }
    static async join(port, name, more = {}) {
        const socket = await TestSocket.connect(port);
        onTestFinished(() => socket.close());
        socket.send({ type: "join", name, ...more });
        return { socket, welcome: await socket.waitFor("welcome") };
    }
    send(msg) {
        this.#ws.send(JSON.stringify(msg));
    }
    sendBinary(bytes) {
        this.#ws.send(bytes);
    }
    async waitFor(type, predicate, timeoutMs = 3_000) {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            const idx = this.#queue.findIndex((m) => m.type === type && (!predicate || predicate(m)));
            if (idx >= 0) {
                return this.#queue.splice(idx, 1)[0];
            }
            const remaining = deadline - Date.now();
            if (remaining <= 0)
                break;
            const next = await new Promise((resolve) => {
                const waiter = (m) => {
                    clearTimeout(timer);
                    resolve(m);
                };
                const timer = setTimeout(() => {
                    this.#waiters.splice(this.#waiters.indexOf(waiter), 1);
                    resolve(null);
                }, remaining);
                this.#waiters.push(waiter);
            });
            if (!next)
                break;
            if (next.type === type &&
                (!predicate || predicate(next))) {
                return next;
            }
            this.#queue.push(next);
        }
        throw new Error(`Timed out waiting for ${type}`);
    }
    close() {
        this.#ws.close();
    }
}
