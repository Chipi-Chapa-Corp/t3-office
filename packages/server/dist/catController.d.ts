import { type CatPlan, type OfficeLayout, type PlacedFurniture, type Point2D } from "@t3-office/protocol";
export interface Walker extends Point2D {
    readonly id: string;
}
export interface CatControllerOptions {
    readonly getLayout: () => OfficeLayout;
    readonly getFurniture: () => readonly PlacedFurniture[];
    readonly getSitters: () => readonly Point2D[];
    readonly getWalkers: () => readonly Walker[];
    readonly onChange: (plan: CatPlan, petters: readonly string[]) => void;
    readonly random?: () => number;
    readonly now?: () => number;
}
export declare class CatController {
    #private;
    constructor(options: CatControllerOptions);
    getPlan(): CatPlan;
    getPetters(): readonly string[];
    pet(id: string, isPetting: boolean): void;
    getLyingPoint(): Point2D | null;
    start(): void;
    stop(): void;
    tick(): void;
}
