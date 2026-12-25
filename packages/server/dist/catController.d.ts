import { type CatNews, type OfficeLayout, type PlacedFurniture, type Point2D } from "@t3-office/protocol";
export interface Walker extends Point2D {
    readonly id: string;
    readonly angle: number;
}
export interface CatControllerOptions {
    readonly getLayout: () => OfficeLayout;
    readonly getFurniture: () => readonly PlacedFurniture[];
    readonly getSitters: () => readonly Point2D[];
    readonly getWalkers: () => readonly Walker[];
    readonly onChange: (news: CatNews) => void;
    readonly weatherSeed: number;
    readonly random?: () => number;
    readonly now?: () => number;
}
export declare class CatController {
    #private;
    constructor(options: CatControllerOptions);
    getNews(): CatNews;
    pet(id: string, isPetting: boolean): void;
    carry(id: string, isCarrying: boolean): void;
    getLyingPoint(): Point2D | null;
    start(): void;
    stop(): void;
    tick(): void;
}
