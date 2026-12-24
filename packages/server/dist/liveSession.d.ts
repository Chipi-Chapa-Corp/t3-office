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
                    facing: "left" | "down" | "up" | "right";
                }, {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                }>;
            }, "strip", z.ZodTypeAny, {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            }, {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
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
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            }, {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            }>>>;
            sittingOnId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            seatSlot: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
            seatRotation: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
            stance: z.ZodDefault<z.ZodNullable<z.ZodEnum<["dance", "floor"]>>>;
            atBoard: z.ZodDefault<z.ZodNullable<z.ZodString>>;
            isReading: z.ZodDefault<z.ZodBoolean>;
            carriedFurnitureKind: z.ZodDefault<z.ZodNullable<z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket"]>>>;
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
            x: number;
            y: number;
            seatSlot: number | null;
            floor: number;
            facing: "left" | "down" | "up" | "right";
            holdingMop: boolean;
            color: string;
            look: string;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatRotation: number | null;
            stance: "floor" | "dance" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null;
            carriedAgentZoneId: string | null;
            stunnedUntil: number | null;
            fallsForward: boolean;
            doNotDisturb: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
        }, {
            id: string;
            name: string;
            x: number;
            y: number;
            facing: "left" | "down" | "up" | "right";
            color: string;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
            seatSlot?: number | null | undefined;
            floor?: number | undefined;
            holdingMop?: boolean | undefined;
            look?: string | undefined;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null | undefined;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "floor" | "dance" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
        }>;
    }, "strip", z.ZodTypeAny, {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            x: number;
            y: number;
            seatSlot: number | null;
            floor: number;
            facing: "left" | "down" | "up" | "right";
            holdingMop: boolean;
            color: string;
            look: string;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatRotation: number | null;
            stance: "floor" | "dance" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null;
            carriedAgentZoneId: string | null;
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
            x: number;
            y: number;
            facing: "left" | "down" | "up" | "right";
            color: string;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
            seatSlot?: number | null | undefined;
            floor?: number | undefined;
            holdingMop?: boolean | undefined;
            look?: string | undefined;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null | undefined;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "floor" | "dance" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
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
                path: string;
                id: string;
                name: string;
            }, {
                path: string;
                id: string;
                name: string;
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
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }, {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }>, "many">>;
                    favorite: z.ZodOptional<z.ZodBoolean>;
                }, "strip", z.ZodTypeAny, {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }, {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }>, "many">>;
                runtimeModes: z.ZodOptional<z.ZodArray<z.ZodEnum<["approval-required", "auto-accept-edits", "auto", "full-access"]>, "many">>;
            }, "strip", z.ZodTypeAny, {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }, {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }>, "many">>;
            threadsCount: z.ZodNumber;
            lastError: z.ZodNullable<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            id: string;
            name: string;
            ownerName: string;
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            localSpeechReady?: boolean | undefined;
        }, {
            id: string;
            name: string;
            ownerName: string;
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            enabled?: boolean | undefined;
            localSpeechReady?: boolean | undefined;
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
        }>;
        threads: z.ZodArray<z.ZodObject<{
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
                id: z.ZodString;
                parentThreadId: z.ZodString;
                childThreadId: z.ZodNullable<z.ZodString>;
                title: z.ZodString;
                role: z.ZodString;
                status: z.ZodEnum<["idle", "preparing", "queued", "starting", "running", "waiting", "completed", "interrupted", "failed", "cancelled", "rolled_back"]>;
                writable: z.ZodBoolean;
                provider: z.ZodDefault<z.ZodNullable<z.ZodString>>;
                lastActivity: z.ZodNullable<z.ZodString>;
                mediaCount: z.ZodOptional<z.ZodNumber>;
                browserTabCount: z.ZodOptional<z.ZodNumber>;
                deviceCount: z.ZodOptional<z.ZodNumber>;
                stands: z.ZodOptional<z.ZodArray<z.ZodEnum<["media", "browser", "device"]>, "many">>;
            }, "strip", z.ZodTypeAny, {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                provider: string | null;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }, {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                provider?: string | null | undefined;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }>, "many">;
            mediaCount: z.ZodOptional<z.ZodNumber>;
            browserTabCount: z.ZodOptional<z.ZodNumber>;
            deviceCount: z.ZodOptional<z.ZodNumber>;
            stands: z.ZodOptional<z.ZodArray<z.ZodEnum<["media", "browser", "device"]>, "many">>;
        }, "strip", z.ZodTypeAny, {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            provider: string | null;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                provider: string | null;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }, {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                provider?: string | null | undefined;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            provider?: string | null | undefined;
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            localSpeechReady?: boolean | undefined;
        };
        threads: {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            provider: string | null;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                provider: string | null;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }[];
    }, {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            enabled?: boolean | undefined;
            localSpeechReady?: boolean | undefined;
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
        };
        threads: {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                provider?: string | null | undefined;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            provider?: string | null | undefined;
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }[];
    }>, "many">;
    absentHostIds: z.ZodArray<z.ZodString, "many">;
    minigameSnapshots: z.ZodArray<z.ZodObject<{
        furnitureId: z.ZodString;
        kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket"]>;
        payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        actorId: z.ZodString;
        actorName: z.ZodString;
        updatedAt: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        updatedAt: number;
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        furnitureId: string;
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
    }, {
        updatedAt: number;
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        furnitureId: string;
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
    }>, "many">;
    deliveredGameMessages: z.ZodArray<z.ZodObject<{
        deliveryId: z.ZodString;
        deliveredAt: z.ZodNumber;
        event: z.ZodNullable<z.ZodObject<{
            type: z.ZodLiteral<"minigame_event">;
            furnitureId: z.ZodString;
            kind: z.ZodEnum<["sofa", "armchair", "beanbag", "lounge_bench", "meeting_table", "coffee_table", "plant", "bookshelf", "espresso_bar", "arcade", "slot_machine", "floor_lamp", "table_lamp", "neon_sign", "jukebox", "whiteboard", "ping_pong", "aquarium", "fireplace", "chess_table", "vending_machine", "synth_station", "spray_rack", "ride_rack", "mop_bucket"]>;
            actorId: z.ZodString;
            actorName: z.ZodString;
            payload: z.ZodRecord<z.ZodString, z.ZodUnknown>;
            timestamp: z.ZodNumber;
            deliveryId: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        }, {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        }>>;
    }, "strip", z.ZodTypeAny, {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        } | null;
    }, {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        } | null;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    avatars: {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            x: number;
            y: number;
            seatSlot: number | null;
            floor: number;
            facing: "left" | "down" | "up" | "right";
            holdingMop: boolean;
            color: string;
            look: string;
            elev: number;
            perch: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null;
            elsewhere: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            typing: boolean;
            drinking: boolean;
            heldDrink: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null;
            sittingOnId: string | null;
            seatRotation: number | null;
            stance: "floor" | "dance" | null;
            atBoard: string | null;
            isReading: boolean;
            carriedFurnitureKind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null;
            carriedAgentZoneId: string | null;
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
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            enabled: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            providers: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[];
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            localSpeechReady?: boolean | undefined;
        };
        threads: {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            provider: string | null;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                provider: string | null;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }[];
    }[];
    savedAt: number;
    absentHostIds: string[];
    minigameSnapshots: {
        updatedAt: number;
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        furnitureId: string;
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
    }[];
    deliveredGameMessages: {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        } | null;
    }[];
}, {
    avatars: {
        externalUserId: string;
        avatar: {
            id: string;
            name: string;
            x: number;
            y: number;
            facing: "left" | "down" | "up" | "right";
            color: string;
            activeZoneId: string | null;
            holdingPtt: boolean;
            smoking: boolean;
            voiceSource: "browser" | "discord";
            personalT3HostId: string | null;
            seatSlot?: number | null | undefined;
            floor?: number | undefined;
            holdingMop?: boolean | undefined;
            look?: string | undefined;
            elev?: number | undefined;
            perch?: {
                vehicle: string;
                ahead: number;
                side: number;
            } | null | undefined;
            elsewhere?: {
                place: string;
                copy: string;
                from: {
                    x: number;
                    y: number;
                    floor: number;
                    facing: "left" | "down" | "up" | "right";
                };
            } | null | undefined;
            typing?: boolean | undefined;
            drinking?: boolean | undefined;
            heldDrink?: {
                name: string;
                kind: "soda" | "coffee";
                color: string;
                sipsLeft: number;
            } | null | undefined;
            sittingOnId?: string | null | undefined;
            seatRotation?: number | null | undefined;
            stance?: "floor" | "dance" | null | undefined;
            atBoard?: string | null | undefined;
            isReading?: boolean | undefined;
            carriedFurnitureKind?: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket" | null | undefined;
            carriedAgentZoneId?: string | null | undefined;
            stunnedUntil?: number | null | undefined;
            fallsForward?: boolean | undefined;
            doNotDisturb?: boolean | undefined;
        };
    }[];
    hosts: {
        summary: {
            id: string;
            name: string;
            ownerName: string;
            mode: "direct" | "tunnel" | "demo";
            connected: boolean;
            speechAvailable: boolean;
            ttsAvailable: boolean;
            projects: {
                path: string;
                id: string;
                name: string;
            }[];
            threadsCount: number;
            lastError: string | null;
            ownerUserId?: string | null | undefined;
            enabled?: boolean | undefined;
            localSpeechReady?: boolean | undefined;
            providers?: {
                providerInstanceId: string;
                driverKind: string;
                displayName: string;
                models?: {
                    id: string;
                    options?: {
                        values: (string | boolean)[];
                        id: string;
                        default?: string | boolean | undefined;
                    }[] | undefined;
                    label?: string | undefined;
                    favorite?: boolean | undefined;
                }[] | undefined;
                runtimeModes?: ("auto" | "approval-required" | "auto-accept-edits" | "full-access")[] | undefined;
            }[] | undefined;
        };
        threads: {
            status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
            id: string;
            model: string | null;
            hostId: string;
            updatedAt: string;
            title: string;
            lastActivity: string | null;
            projectId: string;
            projectName: string;
            branch: string | null;
            subagents: {
                status: "idle" | "preparing" | "queued" | "starting" | "running" | "waiting" | "completed" | "interrupted" | "failed" | "cancelled" | "rolled_back";
                id: string;
                parentThreadId: string;
                childThreadId: string | null;
                title: string;
                role: string;
                writable: boolean;
                lastActivity: string | null;
                provider?: string | null | undefined;
                mediaCount?: number | undefined;
                browserTabCount?: number | undefined;
                deviceCount?: number | undefined;
                stands?: ("media" | "browser" | "device")[] | undefined;
            }[];
            provider?: string | null | undefined;
            runtimeMode?: "auto" | "approval-required" | "auto-accept-edits" | "full-access" | undefined;
            interactionMode?: "default" | "plan" | undefined;
            mediaCount?: number | undefined;
            browserTabCount?: number | undefined;
            deviceCount?: number | undefined;
            stands?: ("media" | "browser" | "device")[] | undefined;
        }[];
    }[];
    savedAt: number;
    absentHostIds: string[];
    minigameSnapshots: {
        updatedAt: number;
        kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
        furnitureId: string;
        payload: Record<string, unknown>;
        actorId: string;
        actorName: string;
    }[];
    deliveredGameMessages: {
        deliveryId: string;
        deliveredAt: number;
        event: {
            type: "minigame_event";
            kind: "sofa" | "armchair" | "beanbag" | "lounge_bench" | "meeting_table" | "coffee_table" | "plant" | "bookshelf" | "espresso_bar" | "arcade" | "slot_machine" | "floor_lamp" | "table_lamp" | "neon_sign" | "jukebox" | "whiteboard" | "ping_pong" | "aquarium" | "fireplace" | "chess_table" | "vending_machine" | "synth_station" | "spray_rack" | "ride_rack" | "mop_bucket";
            timestamp: number;
            furnitureId: string;
            payload: Record<string, unknown>;
            actorId: string;
            actorName: string;
            deliveryId?: string | undefined;
        } | null;
    }[];
}>;
export type LiveSession = z.infer<typeof LiveSessionSchema>;
export declare function saveLiveSession(filePath: string, session: LiveSession): void;
export declare function takeLiveSession(filePath: string): LiveSession | null;
export {};
