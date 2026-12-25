import { type CellarRequest, type CellarState, type ServerMessage } from "@t3-office/protocol";
export declare class CellarSwitchboard {
    #private;
    constructor(broadcast: (message: ServerMessage) => void);
    get state(): CellarState;
    handle(request: CellarRequest, by: string): void;
    stop(): void;
}
