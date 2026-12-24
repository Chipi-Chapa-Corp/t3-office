import { type BoardElement, type BoardPicture, type BoardRequest, type ClientMessage, type PlacedFurniture, type ServerMessage, type Sketch } from "@t3-office/protocol";
import { type Sketched } from "./mcpBoards.ts";
import type { OfficeState } from "./officeState.ts";
interface Drawn {
    readonly by: string;
    readonly element: BoardElement;
    readonly letters: number;
}
export interface BoardSurroundings {
    readonly office: OfficeState;
    readonly boardAt: (id: string) => PlacedFurniture | null;
    readonly canSee: (avatarId: string, board: PlacedFurniture) => boolean;
    readonly canDraw: (avatarId: string, board: PlacedFurniture) => boolean;
    readonly present: () => Iterable<readonly [socketId: string, avatarId: string]>;
    readonly send: (socketId: string, message: ServerMessage) => void;
    readonly broadcast: (message: ServerMessage) => void;
}
export interface Drawer {
    readonly socketId: string;
    readonly avatarId: string;
}
export declare class Boards {
    #private;
    constructor(folder: string | null, around: BoardSurroundings);
    isAbout(message: ClientMessage): message is BoardRequest;
    drawnOn(id: string): readonly Pick<Drawn, "by" | "element">[];
    pictureOf(id: string): BoardPicture | null;
    waitingFor(id: string): number;
    handle(request: BoardRequest, by: Drawer): void;
    sketch(id: string, by: string, drawing: Sketch, replacesOwn: boolean): Promise<Sketched>;
    carry(from: string, to: string): void;
    forget(id: string): void;
    leave(socketId: string): void;
    showAllowed(): void;
    flush(): void;
}
export {};
