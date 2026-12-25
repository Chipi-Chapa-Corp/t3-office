import { type ClientMessage, type ServerMessage } from "@t3-office/protocol";
export declare class TestSocket {
    #private;
    private constructor();
    static connect(port: number): Promise<TestSocket>;
    static join(port: number, name: string, more?: Partial<Extract<ClientMessage, {
        type: "join";
    }>>): Promise<{
        socket: TestSocket;
        welcome: {
            type: "welcome";
            selfId: string;
            roomName: string;
            publicOrigin?: string | null | undefined;
            serverTimeMs?: number | undefined;
            weatherSeed?: number | undefined;
            layout: {
                width: number;
                height: number;
                hallwayRect: {
                    x: number;
                    y: number;
                    w: number;
                    h: number;
                };
                rooms: {
                    id: string;
                    hostId: string;
                    threadId: string;
                    projectId: string;
                    projectName: string;
                    title: string;
                    status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting";
                    ownerName: string;
                    ownerUserId: string | null;
                    ownerColor: string;
                    unlocked: boolean;
                    isPrivate: boolean;
                    hostEnabled: boolean;
                    rect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    doorRect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    mainDeskZoneId: string;
                    cubicleZoneIds: string[];
                }[];
                zones: {
                    id: string;
                    kind: "cubicle" | "hallway" | "main_desk" | "new_room_door" | "vakhter";
                    rect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    roomId: string | null;
                    hostId: string | null;
                    threadId: string | null;
                    targetThreadId: string | null;
                    subagentId: string | null;
                    label: string;
                    subtitle: string | null;
                    status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting" | null;
                    writable: boolean;
                    accentColor: string;
                    provider: string | null;
                    agentSeat: {
                        x: number;
                        y: number;
                    } | null;
                }[];
                newRoomDoor: {
                    id: string;
                    kind: "cubicle" | "hallway" | "main_desk" | "new_room_door" | "vakhter";
                    rect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    roomId: string | null;
                    hostId: string | null;
                    threadId: string | null;
                    targetThreadId: string | null;
                    subagentId: string | null;
                    label: string;
                    subtitle: string | null;
                    status: "cancelled" | "completed" | "failed" | "idle" | "interrupted" | "preparing" | "queued" | "rolled_back" | "running" | "starting" | "waiting" | null;
                    writable: boolean;
                    accentColor: string;
                    provider: string | null;
                    agentSeat: {
                        x: number;
                        y: number;
                    } | null;
                };
                janitorRoom?: {
                    id: string;
                    rect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    doorRect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    bedRect: {
                        x: number;
                        y: number;
                        w: number;
                        h: number;
                    };
                    mopSpot: {
                        x: number;
                        y: number;
                    };
                    label: string;
                } | undefined;
                quarters: readonly "the-mile"[];
            };
            avatars: {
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
            }[];
            hosts: {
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
            }[];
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
            availableThreads: {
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
            things: {
                id: string;
                step: number;
                note?: string | undefined;
                made?: {
                    what: string;
                    at: number;
                }[] | undefined;
                isKept?: boolean | undefined;
                picture?: string | undefined;
                place: {
                    type: "held";
                    by: string;
                    isUsed: boolean;
                } | {
                    type: "worn";
                    by: string;
                } | {
                    frame: {
                        area: string;
                        isEast: boolean;
                        isSouth: boolean;
                    };
                    spot: {
                        at: [number, number, number];
                        turn: [number, number, number, number];
                    };
                    flight: {
                        at: [number, number, number];
                        turn: [number, number, number, number];
                    }[] | null;
                    type: "left";
                    since: number;
                } | {
                    type: "gone";
                    since: number;
                    departure: {
                        frame: {
                            area: string;
                            isEast: boolean;
                            isSouth: boolean;
                        };
                        flight: {
                            at: [number, number, number];
                            turn: [number, number, number, number];
                        }[];
                    } | null;
                } | {
                    type: "home";
                };
            }[];
            runs: {
                by: string;
                machine: string;
                seed: number;
                tick: number;
                presses: [number, number][];
            }[];
            champions: Partial<Record<"claw" | "moon_cat" | "moon_step", {
                name: string;
                score: number;
            }[]>>;
            cellar: {
                light: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                music: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                ball: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                fog: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                laundry: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                wash: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
                steam: {
                    isOn: boolean;
                    at: number;
                    pulls: number;
                    by: string | null;
                };
            };
            benches: {
                id: string;
                work: string;
                by: string;
                at: number;
            }[];
            vakhter?: {
                enabled: boolean;
                connected: boolean;
                phase: "error" | "idle" | "listening" | "offline" | "speaking" | "thinking";
                channelName: string | null;
                guildId: string | null;
                hostId: string | null;
                threadId: string | null;
                threadsByHost?: Record<string, string> | undefined;
                activeSpeakers: string[];
                activeTranscript: string;
                lastCommand: string | null;
                lastReply: string | null;
                lastError: string | null;
                recording: boolean;
                updatedAt: number;
            } | undefined;
            agentSpeech: {
                allowedHostIds: string[];
                paused: boolean;
                speaker: {
                    name: string;
                    zoneId: string;
                } | null;
                waiting: number;
                waitingSeconds: number;
            };
            janitor?: {
                x: number;
                y: number;
                angle: number;
                phase: "grabbing_mop" | "lying_down" | "patrolling" | "recovering" | "returning_bed" | "returning_mop" | "scrubbing" | "sleeping" | "unconscious" | "waking";
                holdingMop: boolean;
                scrubTargetX: number | null;
                scrubTargetY: number | null;
                sleepRemainingMs: number;
                targetRoomTitle: string | null;
                knockout: {
                    angle: number;
                    impactAt: number;
                    settledAt: number;
                    wakeAt: number;
                } | null;
                droppedMop: {
                    x: number;
                    y: number;
                    angle: number;
                } | null;
            } | undefined;
            composerDrafts?: {
                channelKey: string;
                authorId: string | null;
                authorName: string | null;
                text: string;
                tentativeVoice: string;
                recording: boolean;
                updatedAt: number;
            }[] | undefined;
            graffiti?: {
                id: string;
                authorId: string;
                authorName: string;
                color: string;
                radius: number;
                surface: "floor" | "wall";
                nx: number;
                ny: number;
                nz: number;
                points: {
                    x: number;
                    y: number;
                    z: number;
                }[];
                timestamp: number;
            }[] | undefined;
            leaderboard?: Record<string, {
                playerName: string;
                wins: number;
                bestScore: number;
                gamesPlayed: number;
                lastSummary: string;
                updatedAt: number;
            }[]> | undefined;
            frontendBuild?: {
                buildId: string;
                entryJs: string;
                earlyJs: string;
                cssFiles: string[];
                startFiles: string[];
            } | null | undefined;
            isNewToWardrobe: boolean;
        };
    }>;
    send(msg: ClientMessage): void;
    sendBinary(bytes: Uint8Array): void;
    waitFor<T extends ServerMessage["type"]>(type: T, predicate?: (msg: Extract<ServerMessage, {
        type: T;
    }>) => boolean, timeoutMs?: number): Promise<Extract<ServerMessage, {
        type: T;
    }>>;
    close(): void;
}
