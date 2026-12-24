import { type ClientMessage, type ServerMessage } from "@t3-office/protocol";
export declare class TestSocket {
    #private;
    private constructor();
    static connect(port: number): Promise<TestSocket>;
    send(msg: ClientMessage): void;
    waitFor<T extends ServerMessage["type"]>(type: T, predicate?: (msg: Extract<ServerMessage, {
        type: T;
    }>) => boolean, timeoutMs?: number): Promise<Extract<ServerMessage, {
        type: T;
    }>>;
    close(): void;
}
