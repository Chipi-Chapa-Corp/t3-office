import { type ArcadeRequest, type Champions, type RunRecord, type ServerMessage } from "@t3-office/protocol";
import type { OfficeState } from "./officeState.ts";
export declare class Arcade {
    #private;
    constructor(file: string | null, office: OfficeState, broadcast: (message: ServerMessage) => void);
    get champions(): Champions;
    get runs(): RunRecord[];
    handle(request: ArcadeRequest, by: string): void;
}
