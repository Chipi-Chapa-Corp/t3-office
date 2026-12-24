import { type PlacedFurniture } from "@t3-office/protocol";
import { z } from "zod";
declare const PersistedHostSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    ownerName: z.ZodString;
    ownerUserId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUrl: z.ZodString;
    token: z.ZodString;
    mcpToken: z.ZodNullable<z.ZodString>;
    enabled: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    id: string;
    name: string;
    ownerName: string;
    baseUrl: string;
    token: string;
    mcpToken: string | null;
    ownerUserId?: string | null | undefined;
    enabled?: boolean | undefined;
}, {
    id: string;
    name: string;
    ownerName: string;
    baseUrl: string;
    token: string;
    mcpToken: string | null;
    ownerUserId?: string | null | undefined;
    enabled?: boolean | undefined;
}>;
declare const PersistedPinSchema: z.ZodObject<{
    hostId: z.ZodString;
    threadId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    hostId: string;
    threadId: string;
}, {
    hostId: string;
    threadId: string;
}>;
declare const ArchivedFurnitureItemSchema: z.ZodObject<{
    kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket"]>;
    rx: z.ZodNumber;
    ry: z.ZodNumber;
    rotation: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
    rotation: number;
    rx: number;
    ry: number;
}, {
    kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
    rotation: number;
    rx: number;
    ry: number;
}>;
declare const ArchivedRoomTemplateSchema: z.ZodObject<{
    sourceKey: z.ZodString;
    items: z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket"]>;
        rx: z.ZodNumber;
        ry: z.ZodNumber;
        rotation: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        rotation: number;
        rx: number;
        ry: number;
    }, {
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        rotation: number;
        rx: number;
        ry: number;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    items: {
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        rotation: number;
        rx: number;
        ry: number;
    }[];
    sourceKey: string;
}, {
    items: {
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        rotation: number;
        rx: number;
        ry: number;
    }[];
    sourceKey: string;
}>;
export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;
export type PersistedPinnedThread = z.infer<typeof PersistedPinSchema>;
export type ArchivedFurnitureItem = z.infer<typeof ArchivedFurnitureItemSchema>;
export type ArchivedRoomTemplate = z.infer<typeof ArchivedRoomTemplateSchema>;
export interface PersistedOfficeData {
    readonly hosts: PersistedDirectHost[];
    readonly pinnedThreads: PersistedPinnedThread[];
    readonly unlockedThreads: PersistedPinnedThread[];
    readonly privateThreads: PersistedPinnedThread[];
    readonly furniture: PlacedFurniture[];
    readonly archivedRooms: ArchivedRoomTemplate[];
    readonly roomSlots: Record<string, number>;
    readonly cubicleSeats: Record<string, string[]>;
}
export declare class HostStore {
    #private;
    constructor(filePath: string);
    load(): PersistedOfficeData;
    save(data: PersistedOfficeData): void;
}
export {};
