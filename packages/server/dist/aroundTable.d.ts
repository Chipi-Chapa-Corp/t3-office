import { type MeetingPlace, type OfficeLayout, type PlacedFurniture, type Point2D } from "@t3-office/protocol";
export declare function findPlacesAround(layout: OfficeLayout, furniture: readonly PlacedFurniture[], table: PlacedFurniture, takenSlots: ReadonlySet<number>, people: readonly Point2D[], count: number): MeetingPlace[];
