import { z } from "zod";
export declare const LIVE_SESSION_TTL_MS = 60000;
declare const LiveSessionSchema: z.ZodObject<{
    savedAt: z.ZodNumber;
    avatars: z.ZodArray<z.ZodObject<{
        externalUserId: z.ZodString;
        avatar: z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            color: z.ZodString;
            look: z.ZodDefault<z.ZodString>;
            x: z.ZodNumber;
            y: z.ZodNumber;
            elev: z.ZodDefault<z.ZodNumber>;
            perch: z.ZodDefault<z.ZodNullable<z.ZodObject<{
                vehicle: z.ZodString;
                ahead: z.ZodNumber;
                side: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                vehicle: string;
                ahead: number;
                side: number;
            }, {
                vehicle: string;
                ahead: number;
                side: number;
            }>>>;
            floor: z.ZodDefault<z.ZodNumber>;
            elsewhere: z.ZodDefault<z.ZodNullable<z.ZodObject<{
                place: z.ZodString;
                copy: z.ZodString;
            } & {
                from: z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                    floor: z.ZodNumber;
                    facing: z.ZodEnum<["up", "down", "left", "right"]>;
                }, "strip", z.ZodTypeAny, {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                }, {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                }>;
            }, "strip", z.ZodTypeAny, {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            }, {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            }>>>;
            facing: z.ZodEnum<["up", "down", "left", "right"]>;
            activeZoneId: z.ZodNullable<z.ZodString>;
            holdingPtt: z.ZodBoolean;
            smoking: z.ZodBoolean;
            typing: z.ZodDefault<z.ZodBoolean>;
            drinking: z.ZodDefault<z.ZodBoolean>;
            heldDrink: z.ZodDefault<z.ZodNullable<z.ZodObject<{
                kind: z.ZodEnum<["soda", "coffee"]>;
                name: z.ZodString;
                color: z.ZodString;
                sipsLeft: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            }, {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            }>>>;
            sittingOnId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            seatSlot: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
            seatRotation: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
            stance: z.ZodDefault<z.ZodNullable<z.ZodEnum<["dance", "floor"]>>>;
            atBoard: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            isReading: z.ZodDefault<z.ZodBoolean>;
            carriedFurnitureKind: z.ZodDefault<z.ZodNullable<z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>>>;
            carriedAgentZoneId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            holdingMop: z.ZodDefault<z.ZodBoolean>;
            stunnedUntil: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
            fallsForward: z.ZodDefault<z.ZodBoolean>;
            doNotDisturb: z.ZodDefault<z.ZodBoolean>;
            voiceSource: z.ZodEnum<["browser", "discord"]>;
            personalT3HostId: z.ZodNullable<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            id: string;
            name: string;
            color: string;
            look: string;
            x: number;
            y: number;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            floor: number;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatSlot: number | null;
            seatRotation: number | null;
            stance: "dance" | "floor" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null;
            carriedAgentZoneId: string | null;
            holdingMop: boolean;
            stunnedUntil: number | null;
            fallsForward: boolean;
            doNotDisturb: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        }, {
            id: string;
            name: string;
            color: string;
            look?: string | undefined;
            x: number;
            y: number;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            floor?: number | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null | undefined;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatSlot?: number | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "dance" | "floor" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            holdingMop?: boolean | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        }>;
    }, "strip", z.ZodTypeAny, {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            color: string;
            look: string;
            x: number;
            y: number;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            floor: number;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatSlot: number | null;
            seatRotation: number | null;
            stance: "dance" | "floor" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null;
            carriedAgentZoneId: string | null;
            holdingMop: boolean;
            stunnedUntil: number | null;
            fallsForward: boolean;
            doNotDisturb: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        };
    }, {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            color: string;
            look?: string | undefined;
            x: number;
            y: number;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            floor?: number | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null | undefined;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatSlot?: number | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "dance" | "floor" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            holdingMop?: boolean | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        };
    }>, "many">;
    hosts: z.ZodArray<z.ZodObject<{
        summary: z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            ownerName: z.ZodString;
            ownerUserId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            mode: z.ZodEnum<["direct", "tunnel", "demo"]>;
            connected: z.ZodBoolean;
            enabled: z.ZodDefault<z.ZodBoolean>;
            speechAvailable: z.ZodBoolean;
            localSpeechReady: z.ZodOptional<z.ZodBoolean>;
            ttsAvailable: z.ZodBoolean;
            projects: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                name: z.ZodString;
                path: z.ZodString;
            }, "strip", z.ZodTypeAny, {
                id: string;
                name: string;
                path: string;
            }, {
                id: string;
                name: string;
                path: string;
            }>, "many">;
            providers: z.ZodDefault<z.ZodArray<z.ZodObject<{
                providerInstanceId: z.ZodString;
                driverKind: z.ZodString;
                displayName: z.ZodString;
                models: z.ZodDefault<z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    label: z.ZodOptional<z.ZodString>;
                    options: z.ZodOptional<z.ZodArray<z.ZodObject<{
                        id: z.ZodString;
                        values: z.ZodArray<z.ZodUnion<[z.ZodString, z.ZodBoolean]>, "many">;
                        default: z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodBoolean]>>;
                    }, "strip", z.ZodTypeAny, {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }, {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }>, "many">>;
                    favorite: z.ZodOptional<z.ZodBoolean>;
                }, "strip", z.ZodTypeAny, {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }, {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }>, "many">>;
                runtimeModes: z.ZodOptional<z.ZodArray<z.ZodEnum<["approval-required", "auto-accept-edits", "auto", "full-access"]>, "many">>;
            }, "strip", z.ZodTypeAny, {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }, {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }>, "many">>;
            threadsCount: z.ZodNumber;
            lastError: z.ZodNullable<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
        }, {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled?: boolean | undefined;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
            threadsCount: number;
            lastError: string | null;
        }>;
        threads: z.ZodArray<z.ZodObject<{
            mediaCount: z.ZodOptional<z.ZodNumber>;
            browserTabCount: z.ZodOptional<z.ZodNumber>;
            deviceCount: z.ZodOptional<z.ZodNumber>;
            stands: z.ZodOptional<z.ZodArray<z.ZodEnum<["media", "browser", "device"]>, "many">>;
            id: z.ZodString;
            hostId: z.ZodString;
            projectId: z.ZodString;
            projectName: z.ZodString;
            title: z.ZodString;
            status: z.ZodEnum<["idle", "preparing", "queued", "starting", "running", "waiting", "completed", "interrupted", "failed", "cancelled", "rolled_back"]>;
            updatedAt: z.ZodString;
            model: z.ZodNullable<z.ZodString>;
            provider: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            branch: z.ZodNullable<z.ZodString>;
            lastActivity: z.ZodNullable<z.ZodString>;
            runtimeMode: z.ZodOptional<z.ZodEnum<["approval-required", "auto-accept-edits", "auto", "full-access"]>>;
            interactionMode: z.ZodOptional<z.ZodEnum<["default", "plan"]>>;
            subagents: z.ZodArray<z.ZodObject<{
                mediaCount: z.ZodOptional<z.ZodNumber>;
                browserTabCount: z.ZodOptional<z.ZodNumber>;
                deviceCount: z.ZodOptional<z.ZodNumber>;
                stands: z.ZodOptional<z.ZodArray<z.ZodEnum<["media", "browser", "device"]>, "many">>;
                id: z.ZodString;
                parentThreadId: z.ZodString;
                childThreadId: z.ZodNullable<z.ZodString>;
                title: z.ZodString;
                role: z.ZodString;
                status: z.ZodEnum<["idle", "preparing", "queued", "starting", "running", "waiting", "completed", "interrupted", "failed", "cancelled", "rolled_back"]>;
                writable: z.ZodBoolean;
                provider: z.ZodDefault<z.ZodNullable<z.ZodString>>;
                lastActivity: z.ZodNullable<z.ZodString>;
            }, "strip", z.ZodTypeAny, {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider: string | null;
                lastActivity: string | null;
            }, {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider?: string | null | undefined;
                lastActivity: string | null;
            }>, "many">;
        }, "strip", z.ZodTypeAny, {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider: string | null;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider: string | null;
                lastActivity: string | null;
            }[];
        }, {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider?: string | null | undefined;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider?: string | null | undefined;
                lastActivity: string | null;
            }[];
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
        };
        threads: {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider: string | null;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider: string | null;
                lastActivity: string | null;
            }[];
        }[];
    }, {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled?: boolean | undefined;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
            threadsCount: number;
            lastError: string | null;
        };
        threads: {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider?: string | null | undefined;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider?: string | null | undefined;
                lastActivity: string | null;
            }[];
        }[];
    }>, "many">;
    absentHostIds: z.ZodArray<z.ZodString, "many">;
    minigameSnapshots: z.ZodArray<z.ZodObject<{
        furnitureId: z.ZodString;
        kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>;
        payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        actorId: z.ZodString;
        actorName: z.ZodString;
        updatedAt: z.ZodNumber;
        left: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        furnitureId: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
        updatedAt: number;
        left: string[];
    }, {
        furnitureId: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
        updatedAt: number;
        left?: string[] | undefined;
    }>, "many">;
    deliveredGameMessages: z.ZodArray<z.ZodObject<{
        deliveryId: z.ZodString;
        deliveredAt: z.ZodNumber;
        event: z.ZodNullable<z.ZodObject<{
            type: z.ZodLiteral<"minigame_event">;
            furnitureId: z.ZodString;
            kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket", "gong"]>;
            actorId: z.ZodString;
            actorName: z.ZodString;
            payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
            timestamp: z.ZodNumber;
            deliveryId: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        }, {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        }>>;
    }, "strip", z.ZodTypeAny, {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        } | null;
    }, {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        } | null;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    savedAt: number;
    avatars: {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            color: string;
            look: string;
            x: number;
            y: number;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            floor: number;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatSlot: number | null;
            seatRotation: number | null;
            stance: "dance" | "floor" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null;
            carriedAgentZoneId: string | null;
            holdingMop: boolean;
            stunnedUntil: number | null;
            fallsForward: boolean;
            doNotDisturb: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        };
    }[];
    hosts: {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
        };
        threads: {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider: string | null;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider: string | null;
                lastActivity: string | null;
            }[];
        }[];
    }[];
    absentHostIds: string[];
    minigameSnapshots: {
        furnitureId: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
        updatedAt: number;
        left: string[];
    }[];
    deliveredGameMessages: {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        } | null;
    }[];
}, {
    savedAt: number;
    avatars: {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            color: string;
            look?: string | undefined;
            x: number;
            y: number;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            floor?: number | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "down" | "left" | "right" | "up";
                };
            } | null | undefined;
            facing: "down" | "left" | "right" | "up";
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                kind: "coffee" | "soda";
                name: string;
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatSlot?: number | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "dance" | "floor" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            holdingMop?: boolean | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        };
    }[];
    hosts: {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            ownerUserId?: string | null | undefined;
            mode: "demo" | "direct" | "tunnel";
            connected: boolean;
            enabled?: boolean | undefined;
            speechAvailable: boolean;
            localSpeechReady?: boolean | undefined;
            ttsAvailable: boolean;
            projects: {
                id: string;
                name: string;
                path: string;
            }[];
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    label?: string | undefined;
                    options?: {
                        id: string;
                        values: (string | boolean)[];
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("approval-required" | "auto" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
            threadsCount: number;
            lastError: string | null;
        };
        threads: {
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("browser" | "device" | "media")[] | undefined;
            id: string;
            hostId: string;
            projectId: string;
            projectName: string;
            title: string;
            status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
            updatedAt: string;
            model: string | null;
            provider?: string | null | undefined;
            branch: string | null;
            lastActivity: string | null;
            runtimeMode?: "approval-required" | "auto" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            subagents: {
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("browser" | "device" | "media")[] | undefined;
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                writable: boolean;
                provider?: string | null | undefined;
                lastActivity: string | null;
            }[];
        }[];
    }[];
    absentHostIds: string[];
    minigameSnapshots: {
        furnitureId: string;
        kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
        updatedAt: number;
        left?: string[] | undefined;
    }[];
    deliveredGameMessages: {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            furnitureId: string;
            kind: "aquarium" | "arcade" | "armchair" | "beanbag" | "bookshelf" | "chess_table" | "coffee_table" | "espresso_bar" | "fireplace" | "floor_lamp" | "gong" | "jukebox" | "lounge_bench" | "meeting_table" | "mop_bucket" | "neon_sign" | "ping_pong" | "plant" | "ride_rack" | "slot_machine" | "sofa" | "spray_rack" | "synth_station" | "table_lamp" | "vending_machine" | "whiteboard";
            actorId: string;
            actorName: string;
            payload: Record<string, unknown>;
            timestamp: number;
            deliveryId?: string | undefined;
        } | null;
    }[];
}>;
export type LiveSession = z.infer<typeof LiveSessionSchema>;
export declare function saveLiveSession(filePath: string, session: LiveSession): void;
export declare function takeLiveSession(filePath: string): LiveSession | null;
export {};
