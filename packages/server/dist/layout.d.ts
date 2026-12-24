import { type OfficeLayout, type OfficeZone, type Rect, type T3ThreadSummary } from "@t3-office/protocol";
export declare const HALLWAY_ORIGIN_X = 72;
export declare const HALLWAY_ORIGIN_Y = 2000;
export declare const HALLWAY_BAND_HEIGHT = 152;
export declare function pointInRect(x: number, y: number, rect: Rect): boolean;
export declare function isPointInOffice(layout: OfficeLayout, x: number, y: number, pad?: number): boolean;
export declare function isPointInWalkableMap(layout: OfficeLayout, x: number, y: number, pad?: number): boolean;
export interface HostRoomMeta {
    readonly ownerColor: string;
    readonly ownerName: string;
    readonly ownerUserId: string | null;
    readonly hostEnabled: boolean;
}
export declare function buildOfficeLayout(threads: readonly T3ThreadSummary[], colorByHostId?: ReadonlyMap<string, string>, slotByThreadKey?: ReadonlyMap<string, number>, hostMetaById?: ReadonlyMap<string, HostRoomMeta>, unlockedThreadKeys?: ReadonlySet<string>, minHallwayWidth?: number, privateThreadKeys?: ReadonlySet<string>, cubicleSeats?: ReadonlyMap<string, readonly string[]>): OfficeLayout;
export declare function findZoneAtPoint(layout: OfficeLayout, x: number, y: number): OfficeZone | null;
