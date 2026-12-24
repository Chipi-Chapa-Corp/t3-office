import { type GraffitiStroke, type JanitorState, type OfficeLayout, type PlacedFurniture, type Point2D } from "@t3-office/protocol";
export interface JanitorControllerOptions {
    readonly sleepDurationMs?: number;
    readonly getLayout: () => OfficeLayout;
    readonly getFurniture?: () => readonly PlacedFurniture[];
    readonly getLyingCat?: () => Point2D | null;
    readonly getGraffitiStrokes: () => readonly GraffitiStroke[];
    readonly eraseGraffitiAt: (x: number, y: number, radiusLayout: number) => number;
    readonly onStateChange: (state: JanitorState) => void;
    readonly releaseFromCarrier?: () => Point2D | null;
    readonly onCannotReach?: (areaTitle: string) => void;
}
export declare class JanitorController {
    #private;
    constructor(options: JanitorControllerOptions);
    getState(): JanitorState;
    canBeKnockedOut(): boolean;
    canBePickedUp(): boolean;
    knockOut(angle: number, impactInMs: number): void;
    putDown(point: Point2D, angle: number, landsInMs: number): void;
    start(): void;
    stop(): void;
    onLayoutChanged(): void;
    tick(dtMs: number): void;
}
