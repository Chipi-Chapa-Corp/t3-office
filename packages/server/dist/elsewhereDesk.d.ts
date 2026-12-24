import type { AvatarState, ClientMessage, ElsewhereRequest, ServerMessage } from "@t3-office/protocol";
import type { Chronicles } from "./chronicles.ts";
import type { OfficeState } from "./officeState.ts";
type Send = (message: ServerMessage) => void;
export declare class ElsewhereDesk {
    #private;
    constructor(chronicles: Chronicles, office: OfficeState, broadcast: Send);
    isAbout(message: ClientMessage): message is ElsewhereRequest;
    handle(request: ElsewhereRequest, avatarId: string, reply: Send): void;
    remind({ elsewhere }: AvatarState, reply: Send): void;
    save(): void;
}
export {};
