import type { BoardElement, BoardPicture, PlacedFurniture, Sketch } from "@t3-office/protocol";
export declare const DRAW_EVERY_MS = 10000;
export declare const LOOK_AT_BOARD: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            boardId: {
                type: string;
                description: string;
            };
        };
        additionalProperties: boolean;
    };
};
export declare const DRAW_ON_BOARD: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            boardId: {
                type: string;
                description: string;
            };
            elements: {
                type: string;
                minItems: number;
                maxItems: number;
                items: {
                    type: string;
                    properties: {
                        type: {
                            type: string;
                            enum: readonly ["rectangle", "ellipse", "diamond", "arrow", "line", "text", "frame"];
                        };
                    };
                    required: string[];
                    additionalProperties: boolean;
                };
            };
            mermaid: {
                type: string;
                description: string;
            };
            replaceMine: {
                type: string;
                description: string;
            };
        };
        additionalProperties: boolean;
    };
};
export declare const BOARD_TOOLS: {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            boardId: {
                type: string;
                description: string;
            };
        };
        additionalProperties: boolean;
    };
}[];
export interface McpBoard {
    readonly item: PlacedFurniture;
    readonly room: string;
    readonly refusesSight: string | null;
    readonly refusesInk: string | null;
}
export type Sketched = {
    readonly drawn: number;
} | {
    readonly isWaiting: true;
} | {
    readonly refusal: string;
};
export interface BoardArtist {
    drawnOn(id: string): readonly {
        readonly by: string;
        readonly element: BoardElement;
    }[];
    waitingFor(id: string): number;
    pictureOf(id: string): BoardPicture | null;
    sketch(id: string, by: string, drawing: Sketch, replacesOwn: boolean): Promise<Sketched>;
}
export interface ToolImage {
    readonly data: string;
    readonly mimeType: string;
}
type Outcome = {
    readonly ok: true;
    readonly data: unknown;
    readonly image?: ToolImage;
} | {
    readonly ok: false;
    readonly errorMessage: string;
};
export declare function useBoards(tool: string, args: unknown, all: readonly McpBoard[], artist: BoardArtist, by: string, nameOf: (author: string) => string): Promise<Outcome>;
export {};
