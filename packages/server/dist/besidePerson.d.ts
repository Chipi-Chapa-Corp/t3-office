import { type OfficeLayout, type PlacedFurniture, type Point2D, type Rect } from "@t3-office/protocol";
export interface Standing extends Point2D {
    readonly angle: number;
}
export declare function findArea(layout: OfficeLayout, { x, y }: Point2D): Rect | null;
export declare function findSpotBeside(layout: OfficeLayout, furniture: readonly PlacedFurniture[], person: Standing, others: readonly Point2D[]): Point2D | null;
