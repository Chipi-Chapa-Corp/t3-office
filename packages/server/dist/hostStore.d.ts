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
declare const PersistedStateSchema: z.ZodObject<{
    hosts: z.ZodArray<z.ZodObject<{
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
    }>, "many">;
    pinnedThreads: z.ZodDefault<z.ZodArray<z.ZodObject<{
        hostId: z.ZodString;
        threadId: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        hostId: string;
        threadId: string;
    }, {
        hostId: string;
        threadId: string;
    }>, "many">>;
    unlockedThreads: z.ZodDefault<z.ZodArray<z.ZodObject<{
        hostId: z.ZodString;
        threadId: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        hostId: string;
        threadId: string;
    }, {
        hostId: string;
        threadId: string;
    }>, "many">>;
    privateThreads: z.ZodDefault<z.ZodArray<z.ZodObject<{
        hostId: z.ZodString;
        threadId: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        hostId: string;
        threadId: string;
    }, {
        hostId: string;
        threadId: string;
    }>, "many">>;
    furniture: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>;
        x: z.ZodNumber;
        y: z.ZodNumber;
        rotation: z.ZodNumber;
        lit: z.ZodDefault<z.ZodBoolean>;
        track: z.ZodOptional<z.ZodEnum<["acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive", ...("acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive")[]]>>;
        anchor: z.ZodOptional<z.ZodDiscriminatedUnion<"area", [z.ZodObject<{
            area: z.ZodLiteral<"room">;
            roomId: z.ZodString;
            rx: z.ZodNumber;
            ry: z.ZodNumber;
            edgeX: z.ZodOptional<z.ZodEnum<["left", "right"]>>;
            edgeY: z.ZodOptional<z.ZodEnum<["top", "bottom"]>>;
            offsetX: z.ZodOptional<z.ZodNumber>;
            offsetY: z.ZodOptional<z.ZodNumber>;
        }, "strip", z.ZodTypeAny, {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        }, {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        }>, z.ZodObject<{
            area: z.ZodLiteral<"hallway">;
            ox: z.ZodNumber;
            oy: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            area: "hallway";
            ox: number;
            oy: number;
        }, {
            area: "hallway";
            ox: number;
            oy: number;
        }>, z.ZodObject<{
            area: z.ZodLiteral<"patio">;
            rx: z.ZodNumber;
            ry: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            area: "patio";
            rx: number;
            ry: number;
        }, {
            area: "patio";
            rx: number;
            ry: number;
        }>]>>;
    }, "strip", z.ZodTypeAny, {
        id: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        x: number;
        y: number;
        rotation: number;
        lit: boolean;
        track?: "acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive" | undefined;
        anchor?: {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        } | {
            area: "hallway";
            ox: number;
            oy: number;
        } | {
            area: "patio";
            rx: number;
            ry: number;
        } | undefined;
    }, {
        id: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        x: number;
        y: number;
        rotation: number;
        lit?: boolean | undefined;
        track?: "acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive" | undefined;
        anchor?: {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        } | {
            area: "hallway";
            ox: number;
            oy: number;
        } | {
            area: "patio";
            rx: number;
            ry: number;
        } | undefined;
    }>, "many">>;
    archivedRooms: z.ZodDefault<z.ZodArray<z.ZodObject<{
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
    }>, "many">>;
    roomSlots: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    cubicleSeats: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodArray<z.ZodString, "many">>>;
}, "strip", z.ZodTypeAny, {
    hosts: {
        id: string;
        name: string;
        ownerName: string;
        ownerUserId?: string | null | undefined;
        baseUrl: string;
        token: string;
        mcpToken: string | null;
        enabled?: boolean | undefined;
    }[];
    pinnedThreads: {
        hostId: string;
        threadId: string;
    }[];
    unlockedThreads: {
        hostId: string;
        threadId: string;
    }[];
    privateThreads: {
        hostId: string;
        threadId: string;
    }[];
    furniture: {
        id: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        x: number;
        y: number;
        rotation: number;
        lit: boolean;
        track?: "acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive" | undefined;
        anchor?: {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        } | {
            area: "hallway";
            ox: number;
            oy: number;
        } | {
            area: "patio";
            rx: number;
            ry: number;
        } | undefined;
    }[];
    archivedRooms: {
        sourceKey: string;
        items: {
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            rx: number;
            ry: number;
            rotation: number;
        }[];
    }[];
    roomSlots: Record<string, number>;
    cubicleSeats: Record<string, string[]>;
}, {
    hosts: {
        id: string;
        name: string;
        ownerName: string;
        ownerUserId?: string | null | undefined;
        baseUrl: string;
        token: string;
        mcpToken: string | null;
        enabled?: boolean | undefined;
    }[];
    pinnedThreads?: {
        hostId: string;
        threadId: string;
    }[] | undefined;
    unlockedThreads?: {
        hostId: string;
        threadId: string;
    }[] | undefined;
    privateThreads?: {
        hostId: string;
        threadId: string;
    }[] | undefined;
    furniture?: {
        id: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        x: number;
        y: number;
        rotation: number;
        lit?: boolean | undefined;
        track?: "acoustic_cider" | "bossa_cafe" | "funk_jam" | "jazz_blues" | "lofi_chill" | "new_year" | "november_snow" | "retro_arcade" | "snowfall_piano" | "synth_drive" | undefined;
        anchor?: {
            area: "room";
            roomId: string;
            rx: number;
            ry: number;
            edgeX?: "left" | "right" | undefined;
            edgeY?: "bottom" | "top" | undefined;
            offsetX?: number | undefined;
            offsetY?: number | undefined;
        } | {
            area: "hallway";
            ox: number;
            oy: number;
        } | {
            area: "patio";
            rx: number;
            ry: number;
        } | undefined;
    }[] | undefined;
    archivedRooms?: {
        sourceKey: string;
        items: {
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            rx: number;
            ry: number;
            rotation: number;
        }[];
    }[] | undefined;
    roomSlots?: Record<string, number> | undefined;
    cubicleSeats?: Record<string, string[]> | undefined;
}>;
export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;
export type PersistedPinnedThread = z.infer<typeof PersistedPinSchema>;
export type ArchivedFurnitureItem = z.infer<typeof ArchivedFurnitureItemSchema>;
export type ArchivedRoomTemplate = z.infer<typeof ArchivedRoomTemplateSchema>;
export type PersistedOfficeData = z.infer<typeof PersistedStateSchema>;
export declare class HostStore {
    #private;
    constructor(filePath: string);
    load(): PersistedOfficeData;
    save(data: PersistedOfficeData): void;
}
export {};
