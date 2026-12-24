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
    ownerUserId?: string | null | undefined;
    baseUrl: string;
    token: string;
    mcpToken: string | null;
    enabled?: boolean | undefined;
}, {
    id: string;
    name: string;
    ownerName: string;
    ownerUserId?: string | null | undefined;
    baseUrl: string;
    token: string;
    mcpToken: string | null;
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
    kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>;
    rx: z.ZodNumber;
    ry: z.ZodNumber;
    rotation: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
    rx: number;
    ry: number;
    rotation: number;
}, {
    kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
    rx: number;
    ry: number;
    rotation: number;
}>;
declare const ArchivedRoomTemplateSchema: z.ZodObject<{
    sourceKey: z.ZodString;
    items: z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>;
        rx: z.ZodNumber;
        ry: z.ZodNumber;
        rotation: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        rx: number;
        ry: number;
        rotation: number;
    }, {
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        rx: number;
        ry: number;
        rotation: number;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    sourceKey: string;
    items: {
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        rx: number;
        ry: number;
        rotation: number;
    }[];
}, {
    sourceKey: string;
    items: {
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        rx: number;
        ry: number;
        rotation: number;
    }[];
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
