import { DEFAULT_VINYL_TRACK_ID, FURNITURE_FOOTPRINTS, FurnitureKindSchema, getFurnitureHalfExtents, VINYL_TRACKS, VinylTrackIdSchema, } from "@t3-office/protocol";
import { MAX_PHRASE_LENGTH, MAX_WAITING_PHRASES, MIN_PHRASE_INTERVAL_MS, } from "./discord/agentSpeechQueue.js";
import { CALL_PERSON_TOOL, callPerson } from "./callPersonTool.js";
import { timingSafeEqualString } from "./discord/auth.js";
import { BOARD_TOOLS, useBoards } from "./mcpBoards.js";
import { findZoneAtPoint, isPointInOffice, isPointInWalkableMap } from "./layout.js";
import { RELEASE_TOOL, announceRelease } from "./releaseTool.js";
import { MEETING_TOOL, holdMeeting } from "./meetingTool.js";
import { formatChessBoardAscii, GAME_FURNITURE_KINDS, } from "./officeTracker.js";
const OWNER_ONLY_T3_TOOL_PREFIXES = [
    "t3_worktree_",
    "t3_project_",
    "t3_mcp_",
    "t3_environment_",
    "schedule_",
    "request_secret",
];
const OWNER_ONLY_T3_TOOLS = new Set([
    "t3_thread_launch",
    "create_threads",
    "delegate_task",
]);
const THREAD_MUTATING_T3_TOOLS = new Set([
    "t3_thread_send",
    "t3_thread_configure",
    "t3_thread_organize",
    "t3_thread_interrupt",
]);
const SAFE_READONLY_T3_TOOLS = new Set(["orchestrator_capabilities", "tool_search"]);
function safeQueryOwnerToken(req) {
    try {
        const rawUrl = req.url ?? "/mcp";
        if (rawUrl.startsWith("//"))
            return "";
        const url = new URL(rawUrl, "http://office.local");
        return (url.searchParams.get("ownerToken") ?? "").trim();
    }
    catch {
        return "";
    }
}
function resolveRequester(req, ctx) {
    const explicitHeader = req.headers["x-t3-office-owner-token"];
    const ownerHeaderToken = typeof explicitHeader === "string" ? explicitHeader.trim() : "";
    const queryOwnerToken = safeQueryOwnerToken(req);
    const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
    const candidateToken = ownerHeaderToken || queryOwnerToken || (bearer && bearer !== ctx.bearerToken ? bearer : "");
    if (candidateToken && ctx.resolveOwnerByToken) {
        const owner = ctx.resolveOwnerByToken(candidateToken);
        if (owner) {
            const hostActiveSpeaker = owner.hostId
                ? (ctx.getActiveVakhterSpeaker?.(owner.hostId) ?? null)
                : null;
            if (hostActiveSpeaker) {
                return {
                    userId: hostActiveSpeaker.userId,
                    displayName: hostActiveSpeaker.displayName,
                    source: "vakhter_speaker",
                    hostId: owner.hostId ?? null,
                };
            }
            const activeSpeaker = ctx.getActiveVakhterSpeaker?.() ?? null;
            const vakhterHostId = ctx.getVakhterHostId?.() ?? null;
            const isTokenFromVakhterHost = vakhterHostId !== null &&
                ctx.isHostOwner !== undefined &&
                ctx.isHostOwner(vakhterHostId, owner.userId, owner.displayName);
            if (activeSpeaker && isTokenFromVakhterHost && !owner.hostId) {
                return {
                    userId: activeSpeaker.userId,
                    displayName: activeSpeaker.displayName,
                    source: "vakhter_speaker",
                    hostId: owner.hostId ?? null,
                };
            }
            return {
                userId: owner.userId,
                displayName: owner.displayName,
                source: "owner_token",
                hostId: owner.hostId ?? null,
            };
        }
    }
    return { userId: null, displayName: null, source: "anonymous", hostId: null };
}
function getVisibleHosts(ctx) {
    const all = ctx.getHosts();
    if (!ctx.isHostPresent)
        return all;
    return all.filter((h) => ctx.isHostPresent(h.id));
}
function isRequesterHostOwner(ctx, requester, host) {
    if (requester.source === "anonymous")
        return false;
    if (ctx.isHostOwner) {
        return ctx.isHostOwner(host.id, requester.userId ?? "", requester.displayName ?? "");
    }
    if (!requester.displayName)
        return false;
    return host.ownerName.trim().toLowerCase() === requester.displayName.trim().toLowerCase();
}
function listPeople(ctx) {
    const byId = new Map();
    for (const { id, name } of [...ctx.getAvatars(), ...ctx.getVoiceParticipants()]) {
        byId.set(id, { id, name });
    }
    return [...byId.values()];
}
function checkLaunchAccess(ctx, requester, host) {
    if (isRequesterHostOwner(ctx, requester, host))
        return { allowed: true, permission: null };
    const permission = ctx.launchPermissions.find(host.id, requester.userId);
    if (permission)
        return { allowed: true, permission };
    const permitted = ctx.launchPermissions.activeOn(host.id).map(({ person }) => `"${person.name}"`);
    return {
        allowed: false,
        error: [
            `Access denied: only ${host.ownerName} can launch new threads on host "${host.name}".`,
            `The current request comes from "${requester.displayName ?? "unknown"}".`,
            permitted.length > 0
                ? `${host.ownerName} has permitted one launch to ${permitted.join(", ")}. If that was meant to be the current person, ask ${host.ownerName} to confirm.`
                : `${host.ownerName} can permit one launch in advance: ask them to say so, then call office_t3_launch_permission in their turn.`,
        ].join(" "),
    };
}
function launchWith(ctx, permission, launch) {
    return permission ? ctx.launchPermissions.use(permission, launch) : launch();
}
export function findSharedOfficeRoom(layout, hostId, threadId) {
    const direct = layout.rooms.find((r) => r.hostId === hostId && r.threadId === threadId);
    if (direct)
        return direct;
    const zone = layout.zones.find((z) => z.hostId === hostId && z.targetThreadId === threadId && Boolean(z.roomId));
    if (!zone?.roomId)
        return null;
    return layout.rooms.find((r) => r.id === zone.roomId) ?? null;
}
function isVakhterThread(ctx, hostId, threadId) {
    const list = ctx.getVakhterThreads?.() ?? [];
    return list.some((t) => t.hostId === hostId && t.threadId === threadId);
}
function openRoomsForLaunchedThreads(ctx, hostId, result) {
    const launched = asObj(result);
    const entries = Array.isArray(launched?.threads) ? launched.threads : [launched];
    for (const entry of entries) {
        const threadId = asObj(entry)?.threadId;
        if (typeof threadId === "string")
            ctx.openPrivateRoom(hostId, threadId);
    }
}
function checkThreadReadAccess(ctx, requester, host, threadId) {
    if (ctx.isHostPresent && !ctx.isHostPresent(host.id)) {
        return {
            allowed: false,
            error: `Access denied: ${host.ownerName} is not currently in T3 Office.`,
        };
    }
    if (isRequesterHostOwner(ctx, requester, host)) {
        return { allowed: true };
    }
    if (isVakhterThread(ctx, host.id, threadId)) {
        return { allowed: true };
    }
    const room = findSharedOfficeRoom(ctx.getLayout(), host.id, threadId);
    if (!room || room.isPrivate) {
        return {
            allowed: false,
            error: `Access denied: thread "${threadId}" on host "${host.name}" is private and not shared in T3 Office.`,
        };
    }
    return { allowed: true };
}
function checkThreadWriteAccess(ctx, requester, host, threadId) {
    if (ctx.isHostPresent && !ctx.isHostPresent(host.id)) {
        return {
            allowed: false,
            error: `Access denied: ${host.ownerName} is not currently in T3 Office.`,
        };
    }
    if (isRequesterHostOwner(ctx, requester, host)) {
        return { allowed: true };
    }
    const room = findSharedOfficeRoom(ctx.getLayout(), host.id, threadId);
    if (!room || room.isPrivate) {
        return {
            allowed: false,
            error: `Access denied: thread "${threadId}" on host "${host.name}" is private and not shared in T3 Office.`,
        };
    }
    if (!room.unlocked) {
        return {
            allowed: false,
            error: `Access denied: room "${room.title}" on host "${host.name}" is locked by ${host.ownerName}. Only the owner can modify a locked room.`,
        };
    }
    return { allowed: true };
}
function listBoards(ctx, requester) {
    const layout = ctx.getLayout();
    return ctx
        .getFurniture()
        .filter(({ kind }) => kind === "whiteboard")
        .map((item) => {
        const area = areaContainingPoint(layout, item.x, item.y);
        const host = area.kind === "room" ? ctx.getHosts().find(({ id }) => id === area.room.hostId) : undefined;
        if (area.kind === "hallway" || !host)
            return { item, room: area.label, refusesSight: null, refusesInk: null };
        const [read, write] = [checkThreadReadAccess, checkThreadWriteAccess].map((check) => check(ctx, requester, host, area.room.threadId));
        return { item, room: area.label, refusesSight: read.allowed ? null : read.error, refusesInk: write.allowed ? null : write.error };
    });
}
function nameAuthor(ctx, author) {
    const host = ctx.getHosts().find(({ id }) => author === `agent:${id}`);
    if (host)
        return `an agent of ${host.ownerName}`;
    return ctx.getAvatars().find(({ id }) => id === author)?.name ?? "somebody who is not here now";
}
const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);
const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const MAX_MCP_BODY_BYTES = 128 * 1024;
const DEFAULT_MCP_ACTOR = "Вахтёр";
const FURNITURE_KIND_ENUM = Object.keys(FURNITURE_FOOTPRINTS);
const VINYL_TRACK_ENUM = VINYL_TRACKS.map((t) => t.id);
const VINYL_TRACK_GUIDE = VINYL_TRACKS.map((t) => `${t.id} (${t.title} — ${t.vibe})`).join(", ");
const PLACEMENT_SPOT_ENUM = [
    "auto",
    "center",
    "left",
    "right",
    "top",
    "bottom",
    "top_left",
    "top_right",
    "bottom_left",
    "bottom_right",
];
const HALLWAY_ALIASES = new Set(["hallway", "corridor", "lobby", "main", "коридор", "холл"]);
const MCP_TOOLS = [
    {
        name: "office_overview",
        description: "Get a complete live snapshot of T3 Office: who is currently on the map and where, active rooms and AI agents, playing vinyl music, all active minigames (chess, ping-pong, couch duel/memory, arcade, synth, slots), and recent activity.",
        inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
        },
    },
    {
        name: "office_people",
        description: "List every person currently on the T3 Office map with their exact zone/room, coordinates, seated furniture, voice/typing/smoking/drinking state, and nearby people.",
        inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
        },
    },
    {
        name: "office_games",
        description: "Inspect all minigames and game stations on the map: chess tables (including full 6x6 board, piece layout, whose turn, move history, captures, and players), ping-pong (scores and rally), couch/table party games (duel & memory rounds, scores, seats), arcade, synth station, and slot machines.",
        inputSchema: {
            type: "object",
            properties: {
                furnitureId: {
                    type: "string",
                    description: "Optional specific furnitureId to inspect a single game station.",
                },
                kind: {
                    type: "string",
                    enum: [
                        "chess_table",
                        "ping_pong",
                        "sofa",
                        "meeting_table",
                        "arcade",
                        "synth_station",
                        "slot_machine",
                    ],
                    description: "Optional filter by game station furniture kind.",
                },
                activeOnly: {
                    type: "boolean",
                    description: "If true, return only stations with an active lobby, ongoing match, or recent play.",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_map",
        description: "Inspect the full T3 Office map layout: office dimensions, hallway bounds, all rooms (bounds, doorway, agent status, owner, lock state, subagent cubicles, occupants), and all placed furniture (id, kind, zone, position, rotationDeg, lit/off state, vinyl track, seated players).",
        inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
        },
    },
    {
        name: "office_activity",
        description: "Get the recent chronological activity feed on the T3 Office map (game starts, chess moves, game results/records, vinyl track changes, furniture placement/moves/removal/interactions, people joining/leaving). recentLaunches lists how long the latest page launches took, stage by stage in ms since the page opened. recentFaults lists what broke in people's pages, such as a shader their graphics card refused.",
        inputSchema: {
            type: "object",
            properties: {
                limit: {
                    type: "integer",
                    minimum: 1,
                    maximum: 60,
                    description: "Maximum number of recent events to return (default 25).",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_read_furniture",
        description: "ALWAYS call this BEFORE placing, moving, rotating, or removing furniture. Returns exact room/hallway dimensions (width, height, rect, doorRect), occupied desk/cubicle zones, and every placed furniture item with its exact id, kind, coordinates, footprint size, rotationDeg, lit/track state, and seated players.",
        inputSchema: {
            type: "object",
            properties: {
                room: {
                    type: "string",
                    description: "Optional room filter by id, title, projectName, ownerName, or 'hallway'. Omit to inspect the hallway and every room.",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_place_furniture",
        description: "Place a new piece of furniture on the T3 Office map. ALWAYS call office_read_furniture first to see room dimensions and what is already placed. Specify a room (by id, title, project, owner, or 'hallway'), or nearPerson (player name), or exact (x, y) coordinates. Automatically finds a clean collision-free spot avoiding desks and other furniture when x/y are omitted.",
        inputSchema: {
            type: "object",
            properties: {
                kind: {
                    type: "string",
                    enum: FURNITURE_KIND_ENUM,
                    description: "Type of furniture to place.",
                },
                room: {
                    type: "string",
                    description: "Target room by id, title, projectName, ownerName, or 'hallway' (default 'hallway' when x/y and nearPerson are omitted).",
                },
                spot: {
                    type: "string",
                    enum: PLACEMENT_SPOT_ENUM,
                    description: "Preferred placement area inside the room/hallway (default 'auto').",
                },
                nearPerson: {
                    type: "string",
                    description: "Optional name of a person on the map to place the furniture near.",
                },
                x: {
                    type: "number",
                    description: "Optional exact office X coordinate (requires y).",
                },
                y: {
                    type: "number",
                    description: "Optional exact office Y coordinate (requires x).",
                },
                rotationDeg: {
                    type: "number",
                    description: "Rotation in degrees (e.g. 0, 90, 180, 270; default 0).",
                },
                actorName: {
                    type: "string",
                    description: "Optional actor label for the activity feed (default 'Вахтёр').",
                },
            },
            required: ["kind"],
            additionalProperties: false,
        },
    },
    {
        name: "office_move_furniture",
        description: "Move and/or rotate an existing piece of furniture on the T3 Office map by furnitureId. ALWAYS call office_read_furniture first to get exact furnitureId and room dimensions. Supports moving into another room/hallway (with optional spot), moving near a person, nudging by dx/dy, setting exact (x, y), or rotating in place via rotationDeg.",
        inputSchema: {
            type: "object",
            properties: {
                furnitureId: {
                    type: "string",
                    description: "Exact furniture id from office_read_furniture or office_place_furniture.",
                },
                room: {
                    type: "string",
                    description: "Move into this room (by id, title, projectName, ownerName, or 'hallway').",
                },
                spot: {
                    type: "string",
                    enum: PLACEMENT_SPOT_ENUM,
                    description: "Preferred placement area inside the target room/hallway (default 'auto').",
                },
                nearPerson: {
                    type: "string",
                    description: "Move near this person on the map.",
                },
                x: {
                    type: "number",
                    description: "Exact target X coordinate.",
                },
                y: {
                    type: "number",
                    description: "Exact target Y coordinate.",
                },
                dx: {
                    type: "number",
                    description: "Relative X offset in pixels from current position.",
                },
                dy: {
                    type: "number",
                    description: "Relative Y offset in pixels from current position.",
                },
                rotationDeg: {
                    type: "number",
                    description: "New rotation in degrees (omit to keep current rotation).",
                },
                actorName: {
                    type: "string",
                    description: "Optional actor label for the activity feed (default 'Вахтёр').",
                },
            },
            required: ["furnitureId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_remove_furniture",
        description: "Remove one or more furniture items from the T3 Office map by furnitureId or furnitureIds. ALWAYS call office_read_furniture first to inspect IDs.",
        inputSchema: {
            type: "object",
            properties: {
                furnitureId: {
                    type: "string",
                    description: "Single furniture id to remove.",
                },
                furnitureIds: {
                    type: "array",
                    items: { type: "string" },
                    minItems: 1,
                    maxItems: 40,
                    description: "Multiple furniture ids to remove in one call.",
                },
                actorName: {
                    type: "string",
                    description: "Optional actor label for the activity feed (default 'Вахтёр').",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_interact_furniture",
        description: "Interact with an interactive object on the map (call office_read_furniture first for IDs): turn lights/lamps/neon/fireplace on or off (set lit or omit to toggle), spin a slot machine, serve a coffee/soda from espresso_bar/vending_machine (optionally to targetPerson), control a jukebox, strike the gong, or trigger effects on aquariums/plants/etc.",
        inputSchema: {
            type: "object",
            properties: {
                furnitureId: {
                    type: "string",
                    description: "Exact furniture id from office_read_furniture.",
                },
                lit: {
                    type: "boolean",
                    description: "For lamps, neon signs, fireplace, or jukebox: explicitly set on (true) or off (false). Omit to toggle.",
                },
                track: {
                    type: ["string", "null"],
                    enum: [...VINYL_TRACK_ENUM, null],
                    description: `For jukebox only: select vinyl track (${VINYL_TRACK_GUIDE}) or null to pause.`,
                },
                targetPerson: {
                    type: "string",
                    description: "For vending_machine or espresso_bar: optional name of a person on the map to hand the drink to.",
                },
                actorName: {
                    type: "string",
                    description: "Optional actor label for the activity feed (default 'Вахтёр').",
                },
            },
            required: ["furnitureId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_vinyl",
        description: `Control the office vinyl player (jukebox): play a specific track, pause, or toggle playback. Tracks: ${VINYL_TRACK_GUIDE}.`,
        inputSchema: {
            type: "object",
            properties: {
                action: {
                    type: "string",
                    enum: ["play", "pause", "toggle"],
                    description: "Playback action: play (with optional track), pause, or toggle.",
                },
                track: {
                    type: "string",
                    enum: VINYL_TRACK_ENUM,
                    description: `Optional track id when playing: ${VINYL_TRACK_GUIDE}.`,
                },
                furnitureId: {
                    type: "string",
                    description: "Optional jukebox furnitureId (defaults to the first jukebox on the map).",
                },
                actorName: {
                    type: "string",
                    description: "Optional actor label for the activity feed (default 'Вахтёр').",
                },
            },
            required: ["action"],
            additionalProperties: false,
        },
    },
    {
        name: "office_hosts",
        description: "List every participant's connected T3 Code host in T3 Office (hostId, name, ownerName, connection status, projects, providers, and pinned office rooms). Use this instead of local t3_environment_links.",
        inputSchema: {
            type: "object",
            properties: {},
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_list",
        description: "Federated replacement for t3_thread_list across ALL connected participants' T3 Code hosts (or a single hostId/ownerName). Returns threads tagged with hostId, hostName, ownerName, pinnedInOffice, roomId, and unlocked.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name. Omit to list threads across ALL connected participants.",
                },
                projectId: { type: "string" },
                titleContains: { type: "string" },
                statuses: {
                    type: "array",
                    items: { type: "string" },
                    maxItems: 10,
                },
                includeSubagents: { type: "boolean" },
                pinnedOnly: {
                    type: "boolean",
                    description: "If true, return only threads currently pinned as rooms in T3 Office.",
                },
                limit: { type: "integer", minimum: 1, maximum: 100 },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_read",
        description: "Federated replacement for t3_thread_read across ALL participants' T3 Code hosts. Reads messages or activity of any thread. Auto-resolves hostId from threadId if hostId is omitted.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name (auto-resolved from threadId when omitted).",
                },
                threadId: { type: "string" },
                view: { type: "string", enum: ["messages", "activity"] },
                itemId: { type: "string" },
                textOffset: { type: "integer", minimum: 0 },
                afterPosition: { type: "integer", minimum: -1 },
                beforePosition: { type: "integer", minimum: 0 },
                limit: { type: "integer", minimum: 1, maximum: 100 },
                runLimit: { type: "integer", minimum: 1, maximum: 50 },
                maxCharsPerItem: { type: "integer", minimum: 1, maximum: 20000 },
            },
            required: ["threadId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_send",
        description: "Federated replacement for t3_thread_send across ALL participants' T3 Code hosts. Sends a message/instruction to any participant's thread: a working agent sees it inside its current turn, an idle one starts a turn, and nothing waits in a queue. Auto-resolves hostId from threadId when omitted.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name (auto-resolved from threadId when omitted).",
                },
                threadId: { type: "string" },
                message: { type: "string" },
                mode: { type: "string", enum: ["steer", "restart"], default: "steer" },
                freshContext: { type: "boolean" },
                clientRequestId: { type: "string" },
            },
            required: ["threadId", "message"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_launch",
        description: "Federated replacement for t3_thread_launch across ALL participants' T3 Code hosts. Creates and optionally starts a new thread on the chosen participant's host. It appears on the office map as a room right away; only the host owner can read it until they unlock the room.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Target hostId, host name, or owner name (from office_hosts).",
                },
                title: { type: "string" },
                projectId: { type: "string" },
                scratch: { type: "boolean" },
                message: { type: "string" },
                modelSelection: {
                    type: "object",
                    properties: {
                        instanceId: { type: "string" },
                        model: { type: "string" },
                        options: { type: "object" },
                    },
                    required: ["instanceId", "model"],
                },
                runtimeMode: {
                    type: "string",
                    enum: ["approval-required", "auto-accept-edits", "auto", "full-access"],
                },
                interactionMode: { type: "string", enum: ["default", "plan"] },
                workspaceStrategy: { type: "object" },
                clientRequestId: { type: "string" },
            },
            required: ["title"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_launch_permission",
        description: "Lets the host owner permit another person to launch ONE thread on the owner's host within 10 minutes. Call it right away in the owner's own turn when they say that somebody else will describe a task to run on their machine, for example «сейчас Глеб расскажет, что сделать, запусти это на моём компьютере». Without it that person's launch is denied. The server accepts it only while the owner is the one speaking to Вахтёр: a claim by anybody else that the owner agreed is not a permission. Spoken names often differ from nicknames: omit personId to list the people here, and if it is not clear who is meant, ask the owner instead of guessing. allowed=false takes the permission back.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "The owner's hostId, host name, or owner name (from office_hosts).",
                },
                personId: { type: "string", description: "Id of the permitted person, from this tool's own list." },
                allowed: { type: "boolean", description: "Defaults to true." },
            },
            required: ["hostId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_configure",
        description: "Federated replacement for t3_thread_configure across ALL participants' T3 Code hosts. Reads or updates a thread's provider, model, and options.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name (auto-resolved from threadId when omitted).",
                },
                threadId: { type: "string" },
                modelSelection: {
                    type: "object",
                    properties: {
                        instanceId: { type: "string" },
                        model: { type: "string" },
                        options: { type: "object" },
                    },
                    required: ["instanceId", "model"],
                },
            },
            required: ["threadId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_organize",
        description: "Federated replacement for t3_thread_organize across ALL participants' T3 Code hosts (pin, unpin, snooze, unsnooze, settle, unsettle, archive, unarchive, mark_unread). The host owner's pin also opens the thread as a private room on the office map, and unpin closes that room.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name (auto-resolved from threadId when omitted).",
                },
                threadId: { type: "string" },
                action: {
                    type: "string",
                    enum: ["pin", "unpin", "snooze", "unsnooze", "settle", "unsettle", "archive", "unarchive", "mark_unread"],
                },
                snoozedUntil: { type: "string" },
            },
            required: ["threadId", "action"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_thread_interrupt",
        description: "Federated replacement for t3_thread_interrupt across ALL participants' T3 Code hosts. Stops a running turn on any participant's thread.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name (auto-resolved from threadId when omitted).",
                },
                threadId: { type: "string" },
                runId: { type: "string" },
                reason: { type: "string" },
                stop: { type: "boolean" },
            },
            required: ["threadId"],
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_project_list",
        description: "Federated replacement for t3_project_list across ALL connected participants' T3 Code hosts (or a specific hostId/ownerName).",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name. Omit for all connected participants.",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_tool_search",
        description: "Search ALL T3 MCP tools available on participants' connected T3 Code hosts (orchestrator_capabilities, delegate_task, task_status, preview_* browser, device_* simulator/emulator, html_preview/html_render, t3_worktree_*, pull_request_*, ci_*, schedule_task, t3_project_*, etc.). Call office_t3_tool_call with any returned tool name and a hostId.",
        inputSchema: {
            type: "object",
            properties: {
                query: {
                    type: "string",
                    description: "Search query by tool name or purpose (e.g. 'preview', 'device', 'worktree', 'pull_request', 'delegate', 'schedule'). Omit to list eager tools.",
                },
                hostId: {
                    type: "string",
                    description: "Optional hostId, host name, or owner name to inspect that host's exact tool catalog.",
                },
            },
            additionalProperties: false,
        },
    },
    {
        name: "office_t3_tool_call",
        description: "Invoke ANY T3 Code MCP tool on any connected participant's T3 host (find schemas with office_t3_tool_search). Gives 100% parity with every participant's T3 MCP.",
        inputSchema: {
            type: "object",
            properties: {
                hostId: {
                    type: "string",
                    description: "Target hostId, host name, or owner name (optional if arguments.threadId uniquely identifies a host or only one host is connected).",
                },
                name: {
                    type: "string",
                    description: "Exact T3 Code MCP tool name to execute on the target host.",
                },
                arguments: {
                    type: "object",
                    description: "Arguments object passed to that T3 Code MCP tool.",
                },
            },
            required: ["name"],
            additionalProperties: false,
        },
    },
    ...BOARD_TOOLS,
    RELEASE_TOOL,
];
const SPEECH_QUEUE_TOOL = {
    name: "office_speech_queue",
    description: "See how busy the voice call is before you use office_speak: how many agent phrases are waiting, about how many seconds of speech that is, which agent is speaking now, and whether people paused agent speech. Read-only: it never adds anything to the queue.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
};
const SPEECH_PAUSE_TOOL = {
    name: "office_speech_pause",
    description: "Pause or resume the voices of ALL agents in the call (not Вахтёр's own replies). Call it with paused=true when a person asks agents to be quiet, stop talking or pause («пусть агенты помолчат», «поставь очередь на паузу»): speech stops at once, even mid-phrase. Call it with paused=false only when a person asks to let agents talk again; that works only for Вахтёр acting on a spoken request.",
    inputSchema: {
        type: "object",
        properties: { paused: { type: "boolean" } },
        required: ["paused"],
        additionalProperties: false,
    },
};
const SPEAK_TOOL = {
    name: "office_speak",
    description: [
        "Experimental. Say one short phrase out loud to the people in the office voice call. It interrupts people who are busy, so speak only when they would want to hear it right now: you need a person's decision, something is broken, or a large task is finished. Progress updates, small fixes and greetings belong in your chat, not in the call.",
        "Call office_speech_queue first. The longer the queue, the more important your reason must be: with an empty queue any useful result is fine; when several phrases are already waiting, stay silent unless a person must act or something is broken.",
        `The phrase joins a shared queue and is spoken in a quiet moment, after your room's name, so do not introduce yourself. Use the language of the people in the call, plain words, no links, paths or code, at most ${MAX_PHRASE_LENGTH} characters, at most one phrase per ${MIN_PHRASE_INTERVAL_MS / 1_000} seconds. A newer phrase replaces your older one that is still waiting.`,
        "Returns at once with a status; do not wait for the speech. Nobody is guaranteed to hear it: phrases that could not be spoken within two minutes are dropped, so always write the same information in your chat too.",
    ].join("\n"),
    inputSchema: {
        type: "object",
        properties: {
            threadId: {
                type: "string",
                description: "Your own T3 thread id: the value of the T3CODE_THREAD_ID environment variable.",
            },
            text: { type: "string", description: `What to say, up to ${MAX_PHRASE_LENGTH} characters.` },
        },
        required: ["threadId", "text"],
        additionalProperties: false,
    },
};
const SPEECH_STATUS_NOTES = {
    queued: "The phrase is in the queue and will be spoken in a quiet moment.",
    paused: "People paused agent speech. The phrase waits, and is dropped if they do not resume soon. Do not retry.",
    disabled: "The owner of this T3 has not let their agents speak. Nothing was queued.",
    no_room: "Only agents with a room on the office map may speak, and this thread has none. Nothing was queued.",
    no_call: "There is no voice call right now. Nothing was queued.",
    empty: "Nothing is left to say after removing links, paths and code. Nothing was queued.",
    too_long: `The phrase is longer than ${MAX_PHRASE_LENGTH} characters. Nothing was queued.`,
    too_often: "You spoke very recently. Nothing was queued.",
    queue_full: `Already ${MAX_WAITING_PHRASES} phrases are waiting. Nothing was queued; write it in your chat instead.`,
};
function listTools(ctx, requester) {
    const tools = requester.hostId === null ? MCP_TOOLS : [...MCP_TOOLS, CALL_PERSON_TOOL, MEETING_TOOL];
    if (!ctx.agentSpeech.isEnabled)
        return tools;
    const canSpeak = requester.hostId !== null && ctx.agentSpeech.isAllowed(requester.hostId);
    return [...tools, SPEECH_QUEUE_TOOL, SPEECH_PAUSE_TOOL, ...(canSpeak ? [SPEAK_TOOL] : [])];
}
function describeSpeechQueue({ agentSpeech }) {
    const { paused, speaker, waiting, waitingSeconds } = agentSpeech.getState();
    return { paused, speakingNow: speaker?.name ?? null, waitingPhrases: waiting, waitingSeconds };
}
function normalizeDeg(rad) {
    const deg = Math.round(((rad * 180) / Math.PI) % 360);
    return deg < 0 ? deg + 360 : deg;
}
function degToRad(deg) {
    return (deg * Math.PI) / 180;
}
function rectsOverlap(a, b, pad = 0) {
    return !(a.x + a.w + pad <= b.x ||
        b.x + b.w + pad <= a.x ||
        a.y + a.h + pad <= b.y ||
        b.y + b.h + pad <= a.y);
}
function findPersonByName(avatars, query) {
    const needle = query.trim().toLowerCase();
    if (!needle)
        return null;
    const exact = avatars.find((a) => a.name.trim().toLowerCase() === needle);
    if (exact)
        return exact;
    return avatars.find((a) => a.name.toLowerCase().includes(needle)) ?? null;
}
function resolveTargetArea(layout, roomQuery) {
    const raw = roomQuery?.trim();
    if (!raw || HALLWAY_ALIASES.has(raw.toLowerCase())) {
        return {
            ok: true,
            area: { kind: "hallway", rect: layout.hallwayRect, label: "Hallway" },
        };
    }
    const needle = raw.toLowerCase();
    const exact = layout.rooms.find((r) => r.id.toLowerCase() === needle ||
        r.threadId.toLowerCase() === needle ||
        r.title.trim().toLowerCase() === needle ||
        r.projectName.trim().toLowerCase() === needle ||
        r.ownerName.trim().toLowerCase() === needle);
    if (exact) {
        return {
            ok: true,
            area: { kind: "room", room: exact, rect: exact.rect, label: exact.title },
        };
    }
    const partial = layout.rooms.filter((r) => r.id.toLowerCase().includes(needle) ||
        r.title.toLowerCase().includes(needle) ||
        r.projectName.toLowerCase().includes(needle) ||
        r.ownerName.toLowerCase().includes(needle));
    if (partial.length === 1) {
        const match = partial[0];
        return {
            ok: true,
            area: { kind: "room", room: match, rect: match.rect, label: match.title },
        };
    }
    const available = layout.rooms.map((r) => `"${r.title}" (${r.id})`).join(", ");
    if (partial.length > 1) {
        return {
            ok: false,
            error: `Ambiguous room "${raw}". Matches: ${partial.map((r) => `"${r.title}" (${r.id})`).join(", ")}`,
        };
    }
    return {
        ok: false,
        error: `Room "${raw}" not found. Use "hallway" or one of: ${available || "none"}`,
    };
}
function spotAnchorInRect(rect, spot, hw, hh) {
    const padX = Math.min(rect.w / 2 - 4, hw + 18);
    const padY = Math.min(rect.h / 2 - 4, hh + 18);
    const leftX = rect.x + padX;
    const rightX = rect.x + rect.w - padX;
    const midX = rect.x + rect.w / 2;
    const topY = rect.y + padY;
    const bottomY = rect.y + rect.h - padY;
    const midY = rect.y + rect.h / 2;
    switch (spot) {
        case "left":
            return { x: leftX, y: midY };
        case "right":
            return { x: rightX, y: midY };
        case "top":
            return { x: midX, y: topY };
        case "bottom":
            return { x: midX, y: bottomY };
        case "top_left":
            return { x: leftX, y: topY };
        case "top_right":
            return { x: rightX, y: topY };
        case "bottom_left":
            return { x: leftX, y: bottomY };
        case "bottom_right":
            return { x: rightX, y: bottomY };
        case "center":
            return { x: midX, y: midY };
        case "auto":
        default:
            return { x: midX, y: midY };
    }
}
function findFreeSpotInArea(params) {
    const { layout, furniture, kind, rotation, area, spot, preferredPoint, ignoreFurnitureId } = params;
    const { hw, hh } = getFurnitureHalfExtents(kind, rotation);
    const wallMargin = 14;
    const rect = area.rect;
    const minX = Math.ceil(rect.x + wallMargin + hw);
    const maxX = Math.floor(rect.x + rect.w - wallMargin - hw);
    const minY = Math.ceil(rect.y + wallMargin + hh);
    const maxY = Math.floor(rect.y + rect.h - wallMargin - hh);
    if (minX > maxX || minY > maxY) {
        return null;
    }
    const roomZones = area.kind === "room"
        ? layout.zones.filter((z) => z.roomId === area.room.id)
        : layout.zones.filter((z) => z.kind === "vakhter");
    const existingBoxes = furniture
        .filter((f) => f.id !== ignoreFurnitureId)
        .map((f) => {
        const ext = getFurnitureHalfExtents(f.kind, f.rotation);
        return { x: f.x - ext.hw, y: f.y - ext.hh, w: ext.hw * 2, h: ext.hh * 2 };
    });
    const target = preferredPoint ?? spotAnchorInRect(rect, spot, hw, hh);
    const step = 16;
    for (const furnPad of [8, 2]) {
        let best = null;
        for (let y = minY; y <= maxY; y += step) {
            for (let x = minX; x <= maxX; x += step) {
                if (!isPointInOffice(layout, x, y, 0))
                    continue;
                const box = { x: x - hw, y: y - hh, w: hw * 2, h: hh * 2 };
                let blocked = false;
                for (const z of roomZones) {
                    if (rectsOverlap(box, z.rect, 8)) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked)
                    continue;
                for (const existing of existingBoxes) {
                    if (rectsOverlap(box, existing, furnPad)) {
                        blocked = true;
                        break;
                    }
                }
                if (blocked)
                    continue;
                let score = Math.hypot(x - target.x, y - target.y);
                if (preferredPoint && score < 24) {
                    score += (24 - score) * 3;
                }
                if (spot === "auto" && !preferredPoint) {
                    const edgeDist = Math.min(x - minX, maxX - x, y - minY, maxY - y);
                    score = edgeDist * 0.65 + Math.hypot(x - target.x, y - target.y) * 0.25;
                }
                if (!best || score < best.score) {
                    best = { x, y, score };
                }
            }
        }
        if (best) {
            return { x: Math.round(best.x), y: Math.round(best.y) };
        }
    }
    return null;
}
function areaContainingPoint(layout, x, y) {
    for (const room of layout.rooms) {
        const r = room.rect;
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            return { kind: "room", room, rect: room.rect, label: room.title };
        }
    }
    return { kind: "hallway", rect: layout.hallwayRect, label: "Hallway" };
}
function formatPlacedFurnitureResult(layout, item) {
    const loc = zoneLabelForPoint(layout, item.x, item.y);
    const trackMeta = item.kind === "jukebox"
        ? VINYL_TRACKS.find((t) => t.id === (item.track ?? DEFAULT_VINYL_TRACK_ID)) ?? null
        : null;
    return {
        id: item.id,
        kind: item.kind,
        x: Math.round(item.x),
        y: Math.round(item.y),
        rotation: item.rotation,
        rotationDeg: normalizeDeg(item.rotation),
        lit: item.lit ?? true,
        zoneId: loc.zoneId,
        zoneLabel: loc.zoneLabel,
        ...(item.kind === "jukebox"
            ? {
                playing: item.lit ?? true,
                trackId: item.track ?? DEFAULT_VINYL_TRACK_ID,
                trackTitle: trackMeta?.title ?? null,
            }
            : {}),
    };
}
function zoneLabelForPoint(layout, x, y) {
    const zone = findZoneAtPoint(layout, x, y);
    if (!zone) {
        return { zoneId: null, zoneKind: "outside", zoneLabel: "Hallway / Outside" };
    }
    return { zoneId: zone.id, zoneKind: zone.kind, zoneLabel: zone.label };
}
function resolveZoneById(layout, zoneId) {
    if (!zoneId)
        return null;
    return layout.zones.find((z) => z.id === zoneId) ?? null;
}
function buildPeopleSnapshot(ctx) {
    const layout = ctx.getLayout();
    const avatars = ctx.getAvatars();
    const furnitureById = new Map(ctx.getFurniture().map((f) => [f.id, f]));
    return avatars.map((avatar) => {
        const zone = resolveZoneById(layout, avatar.activeZoneId) ?? findZoneAtPoint(layout, avatar.x, avatar.y);
        const sittingFurniture = avatar.sittingOnId ? (furnitureById.get(avatar.sittingOnId) ?? null) : null;
        const nearbyPeople = avatars
            .filter((other) => other.id !== avatar.id && Math.hypot(other.x - avatar.x, other.y - avatar.y) <= 180)
            .map((other) => ({
            name: other.name,
            distance: Math.round(Math.hypot(other.x - avatar.x, other.y - avatar.y)),
        }))
            .sort((a, b) => a.distance - b.distance);
        return {
            id: avatar.id,
            name: avatar.name,
            x: Math.round(avatar.x),
            y: Math.round(avatar.y),
            facing: avatar.facing,
            zoneId: zone?.id ?? null,
            zoneKind: zone?.kind ?? "outside",
            zoneLabel: zone?.label ?? "Hallway",
            sittingOn: sittingFurniture
                ? {
                    furnitureId: sittingFurniture.id,
                    kind: sittingFurniture.kind,
                    seatSlot: avatar.seatSlot ?? null,
                }
                : null,
            speaking: avatar.holdingPtt,
            doNotDisturb: avatar.doNotDisturb,
            typing: avatar.typing,
            smoking: avatar.smoking,
            drinking: avatar.drinking,
            heldDrink: avatar.heldDrink ? `${avatar.heldDrink.name} (${avatar.heldDrink.sipsLeft} sips)` : null,
            nearbyPeople,
        };
    });
}
function formatGameEntry(game, furnitureItem, layout, avatars) {
    const loc = zoneLabelForPoint(layout, furnitureItem.x, furnitureItem.y);
    const seatedPlayers = avatars
        .filter((a) => a.sittingOnId === furnitureItem.id)
        .map((a) => a.name);
    const nearbyPlayers = avatars
        .filter((a) => Math.hypot(a.x - furnitureItem.x, a.y - furnitureItem.y) <= 130)
        .map((a) => a.name);
    const participants = game.slots
        .filter((s) => s.kind !== "empty")
        .map((s) => ({
        seatIndex: s.index,
        role: game.kind === "chess_table"
            ? s.index === 0
                ? "white"
                : "black"
            : `player_${s.index + 1}`,
        type: s.kind,
        name: s.name,
        ready: s.ready,
    }));
    const chessDetails = game.chess
        ? {
            turn: game.chess.turn === "w" ? "white" : "black",
            whitePlayer: participants.find((p) => p.seatIndex === 0)?.name ?? null,
            blackPlayer: participants.find((p) => p.seatIndex === 1)?.name ?? null,
            whiteCaptures: game.chess.whiteCaptures,
            blackCaptures: game.chess.blackCaptures,
            lastMove: game.chess.lastMove,
            moveCount: game.chess.moves.length,
            recentMoves: game.chess.moves.slice(-16),
            boardAscii: formatChessBoardAscii(game.chess.board),
        }
        : null;
    const liveScoresList = Object.values(game.liveScores).map((s) => ({
        player: s.actorName,
        score: s.score,
        ...(s.wave !== undefined ? { wave: s.wave } : {}),
        ...(s.combo !== undefined ? { combo: s.combo } : {}),
    }));
    return {
        furnitureId: game.furnitureId,
        kind: game.kind,
        zoneId: loc.zoneId,
        zoneLabel: loc.zoneLabel,
        position: { x: Math.round(furnitureItem.x), y: Math.round(furnitureItem.y) },
        phase: game.phase,
        subGame: game.subGame,
        matchId: game.matchId,
        participants,
        seatedPlayers,
        nearbyPlayers,
        ...(chessDetails ? { chess: chessDetails } : {}),
        ...(game.pingPong ? { pingPong: game.pingPong } : {}),
        ...(game.duel ? { duel: game.duel } : {}),
        ...(game.memory ? { memory: game.memory } : {}),
        ...(liveScoresList.length > 0 ? { liveScores: liveScoresList } : {}),
        ...(game.lastSpin ? { lastSpin: game.lastSpin } : {}),
        ...(game.lastResult ? { lastResult: game.lastResult } : {}),
        ...(game.highScore ? { highScore: game.highScore } : {}),
        updatedAt: game.updatedAt || null,
    };
}
function buildGamesSnapshot(ctx, args) {
    const layout = ctx.getLayout();
    const avatars = ctx.getAvatars();
    const furniture = ctx.getFurniture();
    const furnitureById = new Map(furniture.map((f) => [f.id, f]));
    const games = ctx.tracker.listGames(furniture, ctx.getHighScores());
    let entries = games
        .map((g) => {
        const item = furnitureById.get(g.furnitureId);
        if (!item)
            return null;
        return formatGameEntry(g, item, layout, avatars);
    })
        .filter((entry) => entry !== null);
    if (args.furnitureId) {
        entries = entries.filter((e) => e.furnitureId === args.furnitureId);
    }
    if (args.kind) {
        entries = entries.filter((e) => e.kind === args.kind);
    }
    if (args.activeOnly) {
        entries = entries.filter((e) => e.phase === "playing" ||
            e.phase === "lobby" ||
            e.participants.length > 0 ||
            e.lastResult !== null ||
            e.lastSpin !== null);
    }
    return {
        totalStations: entries.length,
        activeMatches: entries.filter((e) => e.phase === "playing").length,
        lobbies: entries.filter((e) => e.phase === "lobby").length,
        games: entries,
    };
}
function buildMapSnapshot(ctx) {
    const layout = ctx.getLayout();
    const avatars = ctx.getAvatars();
    const furniture = ctx.getFurniture();
    const gamesById = new Map(ctx.tracker.listGames(furniture, ctx.getHighScores()).map((g) => [g.furnitureId, g]));
    const rooms = layout.rooms.map((room) => {
        const occupants = avatars
            .filter((a) => {
            const z = resolveZoneById(layout, a.activeZoneId) ?? findZoneAtPoint(layout, a.x, a.y);
            return z?.roomId === room.id;
        })
            .map((a) => a.name);
        const cubicles = layout.zones
            .filter((z) => z.roomId === room.id && z.kind === "cubicle")
            .map((z) => ({
            zoneId: z.id,
            label: z.label,
            subtitle: z.subtitle ?? null,
            status: z.status ?? null,
            provider: z.provider ?? null,
        }));
        return {
            id: room.id,
            threadId: room.threadId,
            title: room.title,
            projectName: room.projectName,
            ownerName: room.ownerName || null,
            status: room.status,
            unlocked: room.unlocked,
            hostEnabled: room.hostEnabled,
            rect: room.rect,
            doorRect: room.doorRect,
            occupants,
            cubicles,
        };
    });
    const furnitureSummary = furniture.map((item) => {
        const loc = zoneLabelForPoint(layout, item.x, item.y);
        const seatedPlayers = avatars
            .filter((a) => a.sittingOnId === item.id)
            .map((a) => a.name);
        const game = gamesById.get(item.id);
        const trackMeta = item.kind === "jukebox"
            ? VINYL_TRACKS.find((t) => t.id === (item.track ?? DEFAULT_VINYL_TRACK_ID)) ?? null
            : null;
        return {
            id: item.id,
            kind: item.kind,
            zoneId: loc.zoneId,
            zoneLabel: loc.zoneLabel,
            x: Math.round(item.x),
            y: Math.round(item.y),
            rotation: item.rotation,
            rotationDeg: normalizeDeg(item.rotation),
            lit: item.lit ?? true,
            ...(item.kind === "jukebox"
                ? {
                    playing: item.lit ?? true,
                    trackId: item.track ?? DEFAULT_VINYL_TRACK_ID,
                    trackTitle: trackMeta?.title ?? null,
                    trackVibe: trackMeta?.vibe ?? null,
                }
                : {}),
            ...(seatedPlayers.length > 0 ? { seatedPlayers } : {}),
            ...(GAME_FURNITURE_KINDS.has(item.kind) ? { gamePhase: game?.phase ?? "idle" } : {}),
        };
    });
    return {
        roomName: ctx.roomName,
        dimensions: { width: layout.width, height: layout.height },
        hallwayRect: layout.hallwayRect,
        rooms,
        furnitureCount: furnitureSummary.length,
        furniture: furnitureSummary,
    };
}
function buildOverviewSnapshot(ctx) {
    const people = buildPeopleSnapshot(ctx);
    const games = buildGamesSnapshot(ctx, { activeOnly: true });
    const allGames = buildGamesSnapshot(ctx, {});
    const map = buildMapSnapshot(ctx);
    const furniture = ctx.getFurniture();
    const playingVinyl = furniture.find((f) => f.kind === "jukebox" && (f.lit ?? true)) ?? null;
    const vinylMeta = playingVinyl
        ? VINYL_TRACKS.find((t) => t.id === (playingVinyl.track ?? DEFAULT_VINYL_TRACK_ID)) ?? null
        : null;
    const vakhter = ctx.getVakhterStatus();
    return {
        roomName: ctx.roomName,
        serverTimeIso: new Date().toISOString(),
        onlineCount: people.length,
        people,
        rooms: map.rooms,
        connectedHosts: getVisibleHosts(ctx).map((h) => ({
            id: h.id,
            name: h.name,
            ownerName: h.ownerName,
            connected: h.connected,
            enabled: h.enabled,
        })),
        vinyl: playingVinyl
            ? {
                playing: true,
                furnitureId: playingVinyl.id,
                trackId: playingVinyl.track ?? DEFAULT_VINYL_TRACK_ID,
                title: vinylMeta?.title ?? null,
                vibe: vinylMeta?.vibe ?? null,
            }
            : { playing: false },
        vakhter: {
            connected: vakhter.connected,
            channelName: vakhter.channelName,
            phase: vakhter.phase,
            threads: (ctx.getVakhterThreads?.() ?? []).filter((t) => !ctx.isHostPresent || ctx.isHostPresent(t.hostId)),
        },
        gamesSummary: {
            totalStations: allGames.totalStations,
            activeMatches: games.activeMatches,
            lobbies: games.lobbies,
            activeGames: games.games,
        },
        recentActivity: ctx.tracker.getRecentActivity(15),
    };
}
function buildAreaFurnitureSnapshot(area, layout, furniture, avatars) {
    const r = area.rect;
    const items = furniture
        .filter((f) => f.x >= r.x && f.x <= r.x + r.w && f.y >= r.y && f.y <= r.y + r.h)
        .map((f) => {
        const ext = getFurnitureHalfExtents(f.kind, f.rotation);
        const seatedPlayers = avatars.filter((a) => a.sittingOnId === f.id).map((a) => a.name);
        const trackMeta = f.kind === "jukebox"
            ? VINYL_TRACKS.find((t) => t.id === (f.track ?? DEFAULT_VINYL_TRACK_ID)) ?? null
            : null;
        return {
            id: f.id,
            kind: f.kind,
            x: Math.round(f.x),
            y: Math.round(f.y),
            width: Math.round(ext.hw * 2),
            height: Math.round(ext.hh * 2),
            rotationDeg: normalizeDeg(f.rotation),
            lit: f.lit ?? true,
            ...(f.kind === "jukebox"
                ? {
                    playing: f.lit ?? true,
                    trackId: f.track ?? DEFAULT_VINYL_TRACK_ID,
                    trackTitle: trackMeta?.title ?? null,
                }
                : {}),
            ...(seatedPlayers.length > 0 ? { seatedPlayers } : {}),
        };
    });
    const occupiedZones = area.kind === "room"
        ? layout.zones
            .filter((z) => z.roomId === area.room.id)
            .map((z) => ({ kind: z.kind, label: z.label, rect: z.rect }))
        : layout.zones
            .filter((z) => z.kind === "vakhter")
            .map((z) => ({ kind: z.kind, label: z.label, rect: z.rect }));
    return {
        id: area.kind === "room" ? area.room.id : "hallway",
        kind: area.kind,
        label: area.label,
        ...(area.kind === "room"
            ? {
                threadId: area.room.threadId,
                projectName: area.room.projectName,
                ownerName: area.room.ownerName || null,
                unlocked: area.room.unlocked,
                doorRect: area.room.doorRect,
            }
            : {}),
        width: Math.round(r.w),
        height: Math.round(r.h),
        rect: r,
        occupiedZones,
        furnitureCount: items.length,
        furniture: items,
    };
}
function toT3SendMode(mode) {
    return mode === "restart" ? "restart" : "auto";
}
function resolveTargetHost(ctx, hostQuery, threadIdHint) {
    const connected = getVisibleHosts(ctx).filter((h) => h.enabled && h.connected);
    const availableLabel = connected
        .map((h) => `"${h.name}" (id=${h.id}, owner=${h.ownerName})`)
        .join(", ");
    if (connected.length === 0) {
        return { ok: false, error: "No connected T3 Code hosts in T3 Office." };
    }
    const raw = hostQuery?.trim();
    if (raw && raw.length > 0) {
        const needle = raw.toLowerCase();
        const exact = connected.find((h) => h.id.toLowerCase() === needle ||
            h.name.trim().toLowerCase() === needle ||
            h.ownerName.trim().toLowerCase() === needle);
        const matches = exact
            ? [exact]
            : connected.filter((h) => h.id.toLowerCase().includes(needle) ||
                h.name.toLowerCase().includes(needle) ||
                h.ownerName.toLowerCase().includes(needle));
        if (matches.length === 1) {
            const host = matches[0];
            const adapter = ctx.getAdapter(host.id);
            if (!adapter) {
                return { ok: false, error: `Adapter unavailable for host "${host.id}".` };
            }
            return { ok: true, host, adapter };
        }
        if (matches.length > 1) {
            return {
                ok: false,
                error: `Ambiguous hostId "${raw}". Matches: ${matches.map((h) => `${h.name} (id=${h.id}, owner=${h.ownerName})`).join(", ")}`,
            };
        }
        return {
            ok: false,
            error: `Host "${raw}" not found or offline. Connected hosts: ${availableLabel}`,
        };
    }
    if (threadIdHint) {
        const matchingHostIds = new Set();
        for (const t of ctx.getAllThreads()) {
            if (t.id === threadIdHint || t.subagents.some((s) => s.childThreadId === threadIdHint)) {
                matchingHostIds.add(t.hostId);
            }
        }
        for (const z of ctx.getLayout().zones) {
            if (z.hostId && (z.threadId === threadIdHint || z.targetThreadId === threadIdHint)) {
                matchingHostIds.add(z.hostId);
            }
        }
        for (const vt of ctx.getVakhterThreads?.() ?? []) {
            if (vt.threadId === threadIdHint) {
                matchingHostIds.add(vt.hostId);
            }
        }
        const matchingConnected = connected.filter((h) => matchingHostIds.has(h.id));
        if (matchingConnected.length === 1) {
            const host = matchingConnected[0];
            const adapter = ctx.getAdapter(host.id);
            if (adapter)
                return { ok: true, host, adapter };
        }
    }
    if (connected.length === 1) {
        const host = connected[0];
        const adapter = ctx.getAdapter(host.id);
        if (adapter)
            return { ok: true, host, adapter };
    }
    return {
        ok: false,
        error: `Specify hostId (or ownerName). Connected hosts: ${availableLabel}`,
    };
}
function asObj(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : null;
}
async function executeTool(ctx, requester, name, rawArgs) {
    const args = typeof rawArgs === "object" && rawArgs !== null && !Array.isArray(rawArgs)
        ? rawArgs
        : {};
    if (name === "office_overview") {
        return { ok: true, data: buildOverviewSnapshot(ctx) };
    }
    if (name === "office_people") {
        const people = buildPeopleSnapshot(ctx);
        return { ok: true, data: { onlineCount: people.length, people } };
    }
    if (name === "office_games") {
        const furnitureId = typeof args.furnitureId === "string" ? args.furnitureId : undefined;
        const kind = typeof args.kind === "string" ? args.kind : undefined;
        const activeOnly = typeof args.activeOnly === "boolean" ? args.activeOnly : undefined;
        return {
            ok: true,
            data: buildGamesSnapshot(ctx, { furnitureId, kind, activeOnly }),
        };
    }
    if (name === "office_map") {
        return { ok: true, data: buildMapSnapshot(ctx) };
    }
    if (name === "office_activity") {
        const limit = typeof args.limit === "number" && Number.isFinite(args.limit) ? args.limit : 25;
        const events = ctx.tracker.getRecentActivity(limit);
        return { ok: true, data: { count: events.length, events, recentLaunches: ctx.getRecentLaunches(), recentFaults: ctx.getRecentFaults() } };
    }
    if (BOARD_TOOLS.some((tool) => tool.name === name)) {
        return useBoards(name, args, listBoards(ctx, requester), ctx.boards, `agent:${requester.hostId ?? "guest"}`, (author) => nameAuthor(ctx, author));
    }
    if (name === RELEASE_TOOL.name) {
        if (requester.source === "anonymous" || !requester.displayName) {
            return { ok: false, errorMessage: "Access denied: only a known person can announce a release." };
        }
        return announceRelease(ctx.gong, requester.displayName, rawArgs);
    }
    if (name === CALL_PERSON_TOOL.name) {
        if (requester.hostId === null) {
            return { ok: false, errorMessage: "Access denied: only agents of a connected T3 host can call people." };
        }
        return callPerson(ctx.robotCalls, ctx.getAvatars(), requester.hostId, rawArgs);
    }
    if (name === MEETING_TOOL.name) {
        if (requester.source === "anonymous" || !requester.displayName) {
            return { ok: false, errorMessage: "Access denied: only a known person can hold a meeting." };
        }
        return holdMeeting(ctx.meetings, { id: requester.userId ?? "", name: requester.displayName }, rawArgs);
    }
    if (name === SPEECH_QUEUE_TOOL.name) {
        return { ok: true, data: describeSpeechQueue(ctx) };
    }
    if (name === SPEECH_PAUSE_TOOL.name) {
        if (typeof args.paused !== "boolean") {
            return { ok: false, errorMessage: "paused must be true or false." };
        }
        if (!args.paused && requester.source !== "vakhter_speaker") {
            return {
                ok: false,
                errorMessage: "Access denied: only a person can resume agent speech, by asking Вахтёр or with the button in T3 Office.",
            };
        }
        const { droppedAsStale } = ctx.agentSpeech.setPaused(args.paused);
        return { ok: true, data: { ...describeSpeechQueue(ctx), droppedAsStale } };
    }
    if (name === SPEAK_TOOL.name) {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        if (!threadId || typeof args.text !== "string") {
            return { ok: false, errorMessage: "threadId and text are required." };
        }
        if (requester.hostId === null) {
            return { ok: false, errorMessage: "Access denied: only agents of a connected T3 host can speak." };
        }
        if (isVakhterThread(ctx, requester.hostId, threadId)) {
            return { ok: false, errorMessage: "Вахтёр's replies are already spoken in the call." };
        }
        const result = ctx.agentSpeech.say(requester.hostId, threadId, args.text);
        return {
            ok: true,
            data: { ...result, note: SPEECH_STATUS_NOTES[result.status], queue: describeSpeechQueue(ctx) },
        };
    }
    if (name === "office_read_furniture") {
        const layout = ctx.getLayout();
        const furniture = ctx.getFurniture();
        const avatars = ctx.getAvatars();
        if (typeof args.room === "string" && args.room.trim().length > 0) {
            const resolved = resolveTargetArea(layout, args.room);
            if (!resolved.ok) {
                return { ok: false, errorMessage: resolved.error };
            }
            return {
                ok: true,
                data: {
                    area: buildAreaFurnitureSnapshot(resolved.area, layout, furniture, avatars),
                },
            };
        }
        const areas = [
            buildAreaFurnitureSnapshot({ kind: "hallway", rect: layout.hallwayRect, label: "Hallway" }, layout, furniture, avatars),
            ...layout.rooms.map((room) => buildAreaFurnitureSnapshot({ kind: "room", room, rect: room.rect, label: room.title }, layout, furniture, avatars)),
        ];
        return {
            ok: true,
            data: {
                officeDimensions: { width: layout.width, height: layout.height },
                totalFurniture: furniture.length,
                areas,
            },
        };
    }
    const actorName = typeof args.actorName === "string" && args.actorName.trim().length > 0
        ? args.actorName.trim().slice(0, 48)
        : DEFAULT_MCP_ACTOR;
    if (name === "office_place_furniture") {
        const parsedKind = FurnitureKindSchema.safeParse(args.kind);
        if (!parsedKind.success) {
            return {
                ok: false,
                errorMessage: `Invalid furniture kind. Allowed kinds: ${FURNITURE_KIND_ENUM.join(", ")}`,
            };
        }
        const kind = parsedKind.data;
        const rotationDeg = typeof args.rotationDeg === "number" && Number.isFinite(args.rotationDeg)
            ? args.rotationDeg
            : 0;
        const rotation = degToRad(rotationDeg);
        const layout = ctx.getLayout();
        const hasX = typeof args.x === "number" && Number.isFinite(args.x);
        const hasY = typeof args.y === "number" && Number.isFinite(args.y);
        let targetX;
        let targetY;
        if (hasX || hasY) {
            if (!hasX || !hasY) {
                return { ok: false, errorMessage: "Both x and y must be provided together." };
            }
            targetX = Math.round(args.x);
            targetY = Math.round(args.y);
            if (!isPointInWalkableMap(layout, targetX, targetY, 12)) {
                return { ok: false, errorMessage: `Coordinates (${targetX}, ${targetY}) are outside the office map.` };
            }
        }
        else if (typeof args.nearPerson === "string" && args.nearPerson.trim().length > 0) {
            const person = findPersonByName(ctx.getAvatars(), args.nearPerson);
            if (!person) {
                const names = ctx.getAvatars().map((a) => a.name);
                return {
                    ok: false,
                    errorMessage: `Person "${args.nearPerson}" not found on the map. Online: ${names.length > 0 ? names.join(", ") : "nobody"}`,
                };
            }
            const area = areaContainingPoint(layout, person.x, person.y);
            const spot = findFreeSpotInArea({
                layout,
                furniture: ctx.getFurniture(),
                kind,
                rotation,
                area,
                spot: "center",
                preferredPoint: { x: person.x, y: person.y },
            });
            if (!spot) {
                return {
                    ok: false,
                    errorMessage: `No free spot to place ${kind} near ${person.name} in ${area.label}.`,
                };
            }
            targetX = spot.x;
            targetY = spot.y;
        }
        else {
            const resolved = resolveTargetArea(layout, typeof args.room === "string" ? args.room : undefined);
            if (!resolved.ok) {
                return { ok: false, errorMessage: resolved.error };
            }
            const rawSpot = typeof args.spot === "string" ? args.spot : "auto";
            const spot = PLACEMENT_SPOT_ENUM.includes(rawSpot)
                ? rawSpot
                : "auto";
            const pos = findFreeSpotInArea({
                layout,
                furniture: ctx.getFurniture(),
                kind,
                rotation,
                area: resolved.area,
                spot,
            });
            if (!pos) {
                return {
                    ok: false,
                    errorMessage: `No collision-free spot available for ${kind} in ${resolved.area.label}.`,
                };
            }
            targetX = pos.x;
            targetY = pos.y;
        }
        const placed = ctx.placeFurniture({ kind, x: targetX, y: targetY, rotation, actorName });
        return {
            ok: true,
            data: {
                placed: formatPlacedFurnitureResult(layout, placed),
            },
        };
    }
    if (name === "office_move_furniture") {
        const furnitureId = typeof args.furnitureId === "string" ? args.furnitureId.trim() : "";
        if (!furnitureId) {
            return { ok: false, errorMessage: "furnitureId is required." };
        }
        const existing = ctx.getFurniture().find((f) => f.id === furnitureId);
        if (!existing) {
            return { ok: false, errorMessage: `Furniture "${furnitureId}" not found.` };
        }
        const layout = ctx.getLayout();
        const rotation = typeof args.rotationDeg === "number" && Number.isFinite(args.rotationDeg)
            ? degToRad(args.rotationDeg)
            : existing.rotation;
        const hasX = typeof args.x === "number" && Number.isFinite(args.x);
        const hasY = typeof args.y === "number" && Number.isFinite(args.y);
        const hasDx = typeof args.dx === "number" && Number.isFinite(args.dx);
        const hasDy = typeof args.dy === "number" && Number.isFinite(args.dy);
        const hasRoom = typeof args.room === "string" && args.room.trim().length > 0;
        const hasSpot = typeof args.spot === "string" && args.spot.trim().length > 0;
        const hasNearPerson = typeof args.nearPerson === "string" && args.nearPerson.trim().length > 0;
        let targetX = existing.x;
        let targetY = existing.y;
        if (hasX || hasY) {
            targetX = Math.round(hasX ? args.x : existing.x);
            targetY = Math.round(hasY ? args.y : existing.y);
            if (!isPointInWalkableMap(layout, targetX, targetY, 12)) {
                return { ok: false, errorMessage: `Target coordinates (${targetX}, ${targetY}) are outside the office map.` };
            }
        }
        else if (hasDx || hasDy) {
            targetX = Math.round(existing.x + (hasDx ? args.dx : 0));
            targetY = Math.round(existing.y + (hasDy ? args.dy : 0));
            if (!isPointInWalkableMap(layout, targetX, targetY, 12)) {
                return { ok: false, errorMessage: `Moved coordinates (${targetX}, ${targetY}) are outside the office map.` };
            }
        }
        else if (hasNearPerson) {
            const person = findPersonByName(ctx.getAvatars(), args.nearPerson);
            if (!person) {
                const names = ctx.getAvatars().map((a) => a.name);
                return {
                    ok: false,
                    errorMessage: `Person "${args.nearPerson}" not found on the map. Online: ${names.length > 0 ? names.join(", ") : "nobody"}`,
                };
            }
            const area = areaContainingPoint(layout, person.x, person.y);
            const pos = findFreeSpotInArea({
                layout,
                furniture: ctx.getFurniture(),
                kind: existing.kind,
                rotation,
                area,
                spot: "center",
                preferredPoint: { x: person.x, y: person.y },
                ignoreFurnitureId: existing.id,
            });
            if (!pos) {
                return {
                    ok: false,
                    errorMessage: `No free spot to move ${existing.kind} near ${person.name} in ${area.label}.`,
                };
            }
            targetX = pos.x;
            targetY = pos.y;
        }
        else if (hasRoom || hasSpot) {
            const areaResult = hasRoom
                ? resolveTargetArea(layout, args.room)
                : { ok: true, area: areaContainingPoint(layout, existing.x, existing.y) };
            if (!areaResult.ok) {
                return { ok: false, errorMessage: areaResult.error };
            }
            const rawSpot = typeof args.spot === "string" ? args.spot : "auto";
            const spot = PLACEMENT_SPOT_ENUM.includes(rawSpot)
                ? rawSpot
                : "auto";
            const pos = findFreeSpotInArea({
                layout,
                furniture: ctx.getFurniture(),
                kind: existing.kind,
                rotation,
                area: areaResult.area,
                spot,
                ignoreFurnitureId: existing.id,
            });
            if (!pos) {
                return {
                    ok: false,
                    errorMessage: `No collision-free spot available for ${existing.kind} in ${areaResult.area.label}.`,
                };
            }
            targetX = pos.x;
            targetY = pos.y;
        }
        else if (typeof args.rotationDeg !== "number" || !Number.isFinite(args.rotationDeg)) {
            return {
                ok: false,
                errorMessage: "Provide at least one of: x/y, dx/dy, room, spot, nearPerson, or rotationDeg.",
            };
        }
        const moved = ctx.moveFurniture({ id: existing.id, x: targetX, y: targetY, rotation, actorName });
        if (!moved) {
            return { ok: false, errorMessage: `Furniture "${existing.id}" could not be moved.` };
        }
        return {
            ok: true,
            data: {
                moved: formatPlacedFurnitureResult(layout, moved),
            },
        };
    }
    if (name === "office_remove_furniture") {
        const ids = [];
        if (typeof args.furnitureId === "string" && args.furnitureId.trim().length > 0) {
            ids.push(args.furnitureId.trim());
        }
        if (Array.isArray(args.furnitureIds)) {
            for (const entry of args.furnitureIds) {
                if (typeof entry === "string" && entry.trim().length > 0) {
                    ids.push(entry.trim());
                }
            }
        }
        const uniqueIds = Array.from(new Set(ids));
        if (uniqueIds.length === 0) {
            return { ok: false, errorMessage: "Provide furnitureId or furnitureIds to remove." };
        }
        const layout = ctx.getLayout();
        const removed = [];
        const notFound = [];
        for (const id of uniqueIds) {
            const item = ctx.removeFurniture({ id, actorName });
            if (item) {
                removed.push(formatPlacedFurnitureResult(layout, item));
            }
            else {
                notFound.push(id);
            }
        }
        if (removed.length === 0) {
            return { ok: false, errorMessage: `No matching furniture found for: ${notFound.join(", ")}` };
        }
        return {
            ok: true,
            data: {
                removedCount: removed.length,
                removed,
                ...(notFound.length > 0 ? { notFound } : {}),
            },
        };
    }
    if (name === "office_interact_furniture") {
        const furnitureId = typeof args.furnitureId === "string" ? args.furnitureId.trim() : "";
        if (!furnitureId) {
            return { ok: false, errorMessage: "furnitureId is required." };
        }
        const lit = typeof args.lit === "boolean" ? args.lit : undefined;
        let track;
        if (args.track === null) {
            track = null;
        }
        else if (typeof args.track === "string") {
            const parsedTrack = VinylTrackIdSchema.safeParse(args.track);
            if (!parsedTrack.success) {
                return { ok: false, errorMessage: `Invalid vinyl track "${args.track}". Allowed: ${VINYL_TRACK_ENUM.join(", ")}` };
            }
            track = parsedTrack.data;
        }
        let targetAvatarId = null;
        if (typeof args.targetPerson === "string" && args.targetPerson.trim().length > 0) {
            const target = findPersonByName(ctx.getAvatars(), args.targetPerson);
            if (!target) {
                const names = ctx.getAvatars().map((a) => a.name);
                return {
                    ok: false,
                    errorMessage: `Person "${args.targetPerson}" not found on the map. Online: ${names.length > 0 ? names.join(", ") : "nobody"}`,
                };
            }
            targetAvatarId = target.id;
        }
        const result = ctx.interactFurniture({
            furnitureId,
            lit,
            track,
            targetAvatarId,
            actorName,
        });
        if (!result) {
            return { ok: false, errorMessage: `Furniture "${furnitureId}" not found.` };
        }
        return {
            ok: true,
            data: {
                furniture: formatPlacedFurnitureResult(ctx.getLayout(), result.item),
                outcome: result.outcome,
                label: result.label,
                ...(result.reels ? { reels: result.reels } : {}),
                ...(result.targetPerson ? { targetPerson: result.targetPerson } : {}),
            },
        };
    }
    if (name === "office_vinyl") {
        const action = typeof args.action === "string" ? args.action : "";
        if (action !== "play" && action !== "pause" && action !== "toggle") {
            return { ok: false, errorMessage: 'action must be one of "play", "pause", or "toggle".' };
        }
        const furniture = ctx.getFurniture();
        const requestedId = typeof args.furnitureId === "string" ? args.furnitureId.trim() : "";
        const jukebox = requestedId
            ? furniture.find((f) => f.id === requestedId && f.kind === "jukebox")
            : furniture.find((f) => f.kind === "jukebox");
        if (!jukebox) {
            return {
                ok: false,
                errorMessage: requestedId
                    ? `Jukebox "${requestedId}" not found.`
                    : "No vinyl player (jukebox) is placed on the map yet. Place one with office_place_furniture(kind='jukebox').",
            };
        }
        let track;
        let lit;
        if (action === "pause") {
            track = null;
            lit = false;
        }
        else if (action === "play") {
            if (typeof args.track === "string") {
                const parsedTrack = VinylTrackIdSchema.safeParse(args.track);
                if (!parsedTrack.success) {
                    return {
                        ok: false,
                        errorMessage: `Invalid vinyl track "${args.track}". Allowed: ${VINYL_TRACK_ENUM.join(", ")}`,
                    };
                }
                track = parsedTrack.data;
            }
            else {
                track = jukebox.track ?? DEFAULT_VINYL_TRACK_ID;
            }
            lit = true;
        }
        else {
            lit = undefined;
        }
        const result = ctx.interactFurniture({
            furnitureId: jukebox.id,
            lit,
            track,
            actorName,
        });
        if (!result) {
            return { ok: false, errorMessage: `Failed to control jukebox "${jukebox.id}".` };
        }
        return {
            ok: true,
            data: {
                furniture: formatPlacedFurnitureResult(ctx.getLayout(), result.item),
                playing: result.item.lit ?? true,
                trackId: result.item.track ?? DEFAULT_VINYL_TRACK_ID,
                label: result.label,
            },
        };
    }
    if (name === "office_hosts") {
        const layout = ctx.getLayout();
        const hosts = getVisibleHosts(ctx).map((h) => {
            const owned = isRequesterHostOwner(ctx, requester, h);
            const pinnedRooms = layout.rooms
                .filter((r) => r.hostId === h.id)
                .map((r) => ({
                roomId: r.id,
                threadId: r.threadId,
                title: r.title,
                projectName: r.projectName,
                status: r.status,
                unlocked: r.unlocked,
            }));
            const sharedProjectNames = new Set(pinnedRooms.map((r) => r.projectName).filter((p) => Boolean(p)));
            return {
                id: h.id,
                name: h.name,
                ownerName: h.ownerName,
                isOwnedByRequester: owned,
                canRequesterLaunchThreads: checkLaunchAccess(ctx, requester, h).allowed,
                connected: h.connected,
                enabled: h.enabled,
                speechAvailable: h.speechAvailable,
                ttsAvailable: h.ttsAvailable,
                projects: owned ? h.projects : h.projects.filter((p) => sharedProjectNames.has(p.name)),
                providers: h.providers.map((p) => ({
                    providerInstanceId: p.providerInstanceId,
                    driverKind: p.driverKind,
                    displayName: p.displayName,
                    modelsCount: p.models.length,
                })),
                pinnedRooms,
            };
        });
        return {
            ok: true,
            data: {
                requester: {
                    name: requester.displayName,
                    source: requester.source,
                },
                count: hosts.length,
                hosts,
            },
        };
    }
    if (name === "office_t3_project_list") {
        const hostQuery = typeof args.hostId === "string" ? args.hostId : undefined;
        const layout = ctx.getLayout();
        const targetHosts = hostQuery
            ? (() => {
                const r = resolveTargetHost(ctx, hostQuery);
                return r.ok ? [r] : r;
            })()
            : getVisibleHosts(ctx)
                .filter((h) => h.enabled && h.connected)
                .map((host) => ({ host, adapter: ctx.getAdapter(host.id) }))
                .filter((x) => x.adapter !== null);
        if (!Array.isArray(targetHosts)) {
            return { ok: false, errorMessage: targetHosts.error };
        }
        const results = await Promise.all(targetHosts.map(async ({ host, adapter }) => {
            const owned = isRequesterHostOwner(ctx, requester, host);
            if (!owned) {
                const sharedProjectNames = new Set(layout.rooms
                    .filter((r) => r.hostId === host.id && r.projectName)
                    .map((r) => r.projectName));
                return host.projects
                    .filter((p) => sharedProjectNames.has(p.name))
                    .map((p) => ({
                    ...p,
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                }));
            }
            if (adapter.callMcpTool) {
                try {
                    const raw = asObj(await adapter.callMcpTool("t3_project_list", {}));
                    const list = Array.isArray(raw?.projects) ? raw.projects : [];
                    return list.map((p) => ({
                        ...(asObj(p) ?? {}),
                        hostId: host.id,
                        hostName: host.name,
                        ownerName: host.ownerName,
                    }));
                }
                catch {
                    // Fall through to cached projects
                }
            }
            return host.projects.map((p) => ({
                ...p,
                hostId: host.id,
                hostName: host.name,
                ownerName: host.ownerName,
            }));
        }));
        const projects = results.flat();
        return { ok: true, data: { count: projects.length, projects } };
    }
    if (name === "office_t3_thread_list") {
        const hostQuery = typeof args.hostId === "string" ? args.hostId : undefined;
        const pinnedOnly = args.pinnedOnly === true;
        const includeSubagents = args.includeSubagents === true;
        const limit = typeof args.limit === "number" && Number.isFinite(args.limit) ? args.limit : 50;
        const titleNeedle = typeof args.titleContains === "string" && args.titleContains.trim().length > 0
            ? args.titleContains.trim().toLowerCase()
            : null;
        const statusesFilter = Array.isArray(args.statuses)
            ? new Set(args.statuses.filter((s) => typeof s === "string"))
            : null;
        const layout = ctx.getLayout();
        const roomByThreadKey = new Map(layout.rooms.map((r) => [`${r.hostId}:${r.threadId}`, r]));
        const targetHosts = hostQuery
            ? (() => {
                const r = resolveTargetHost(ctx, hostQuery);
                return r.ok ? [r] : r;
            })()
            : getVisibleHosts(ctx)
                .filter((h) => h.enabled && h.connected)
                .map((host) => ({ host, adapter: ctx.getAdapter(host.id) }))
                .filter((x) => x.adapter !== null);
        if (!Array.isArray(targetHosts)) {
            return { ok: false, errorMessage: targetHosts.error };
        }
        const forwardArgs = {
            ...(typeof args.projectId === "string" ? { projectId: args.projectId } : { allProjects: true }),
            ...(typeof args.titleContains === "string" ? { titleContains: args.titleContains } : {}),
            ...(Array.isArray(args.statuses) ? { statuses: args.statuses } : {}),
            ...(typeof args.includeSubagents === "boolean"
                ? { includeSubagents: args.includeSubagents }
                : {}),
            limit,
        };
        const vakhterThreadsByHost = new Map();
        for (const vt of ctx.getVakhterThreads?.() ?? []) {
            let arr = vakhterThreadsByHost.get(vt.hostId);
            if (!arr) {
                arr = [];
                vakhterThreadsByHost.set(vt.hostId, arr);
            }
            arr.push({ threadId: vt.threadId, ownerName: vt.ownerName });
        }
        const perHost = await Promise.all(targetHosts.map(async ({ host, adapter }) => {
            const owned = isRequesterHostOwner(ctx, requester, host);
            const mustRestrictToOffice = !owned || pinnedOnly;
            const hostVakhterThreads = vakhterThreadsByHost.get(host.id) ?? [];
            const vakhterIdSet = new Set(hostVakhterThreads.map((v) => v.threadId));
            const appendMissingVakhterThreads = (items) => {
                if (pinnedOnly)
                    return items;
                const seen = new Set(items.map((item) => String(item.threadId ?? "")));
                for (const vt of hostVakhterThreads) {
                    if (seen.has(vt.threadId))
                        continue;
                    const title = `Вахтёр — ${vt.ownerName}`;
                    if (titleNeedle && !title.toLowerCase().includes(titleNeedle))
                        continue;
                    items.push({
                        threadId: vt.threadId,
                        title,
                        projectId: null,
                        projectName: "Вахтёр",
                        status: "idle",
                        hostId: host.id,
                        hostName: host.name,
                        ownerName: host.ownerName,
                        pinnedInOffice: false,
                        isVakhter: true,
                        roomId: null,
                        unlocked: null,
                    });
                }
                return items;
            };
            if (!mustRestrictToOffice && adapter.callMcpTool) {
                try {
                    const raw = asObj(await adapter.callMcpTool("t3_thread_list", forwardArgs));
                    const list = Array.isArray(raw?.threads) ? raw.threads : [];
                    const mapped = list
                        .map((entry) => {
                        const rec = asObj(entry);
                        if (!rec)
                            return null;
                        const tid = typeof rec.id === "string" ? rec.id : typeof rec.threadId === "string" ? rec.threadId : null;
                        if (!tid)
                            return null;
                        const room = roomByThreadKey.get(`${host.id}:${tid}`) ?? null;
                        return {
                            ...rec,
                            threadId: tid,
                            hostId: host.id,
                            hostName: host.name,
                            ownerName: host.ownerName,
                            pinnedInOffice: room !== null,
                            ...(vakhterIdSet.has(tid) ? { isVakhter: true } : {}),
                            roomId: room?.id ?? null,
                            unlocked: room?.unlocked ?? null,
                        };
                    })
                        .filter((x) => x !== null);
                    return appendMissingVakhterThreads(mapped).slice(0, limit);
                }
                catch {
                    // Fall through to cached threads
                }
            }
            const sourceThreads = mustRestrictToOffice ? ctx.getThreads() : ctx.getAllThreads();
            const items = [];
            for (const t of sourceThreads) {
                if (t.hostId !== host.id)
                    continue;
                const room = roomByThreadKey.get(`${host.id}:${t.id}`) ?? null;
                if (mustRestrictToOffice && !room)
                    continue;
                if (titleNeedle && !t.title.toLowerCase().includes(titleNeedle))
                    continue;
                if (statusesFilter && !statusesFilter.has(t.status))
                    continue;
                items.push({
                    threadId: t.id,
                    title: t.title,
                    projectId: t.projectId,
                    projectName: t.projectName,
                    status: t.status,
                    updatedAt: t.updatedAt,
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    pinnedInOffice: room !== null,
                    roomId: room?.id ?? null,
                    unlocked: room?.unlocked ?? null,
                });
                if (includeSubagents && t.subagents.length > 0) {
                    for (const sub of t.subagents) {
                        if (!sub.childThreadId)
                            continue;
                        if (titleNeedle && !sub.title.toLowerCase().includes(titleNeedle))
                            continue;
                        if (statusesFilter && !statusesFilter.has(sub.status))
                            continue;
                        items.push({
                            threadId: sub.childThreadId,
                            title: sub.title,
                            parentThreadId: t.id,
                            isSubagent: true,
                            projectId: t.projectId,
                            projectName: t.projectName,
                            status: sub.status,
                            hostId: host.id,
                            hostName: host.name,
                            ownerName: host.ownerName,
                            pinnedInOffice: room !== null,
                            roomId: room?.id ?? null,
                            unlocked: room?.unlocked ?? null,
                        });
                    }
                }
                if (items.length >= limit)
                    break;
            }
            return appendMissingVakhterThreads(items).slice(0, limit);
        }));
        const threads = perHost.flat();
        return {
            ok: true,
            data: {
                hostsQueried: targetHosts.map(({ host }) => ({
                    hostId: host.id,
                    name: host.name,
                    ownerName: host.ownerName,
                    isOwnedByRequester: isRequesterHostOwner(ctx, requester, host),
                })),
                count: threads.length,
                threads,
            },
        };
    }
    if (name === "office_t3_thread_read") {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        if (!threadId)
            return { ok: false, errorMessage: "threadId is required." };
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadId);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkThreadReadAccess(ctx, requester, host, threadId);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        const { hostId: _ignored, ...rest } = args;
        try {
            const result = adapter.callMcpTool
                ? await adapter.callMcpTool("t3_thread_read", rest)
                : await adapter.readThread(threadId);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to read thread",
            };
        }
    }
    if (name === "office_t3_thread_send") {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        const message = typeof args.message === "string" ? args.message : "";
        if (!threadId || !message) {
            return { ok: false, errorMessage: "threadId and message are required." };
        }
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadId);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkThreadWriteAccess(ctx, requester, host, threadId);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        const { hostId: _ignored, ...rest } = args;
        const mode = toT3SendMode(args.mode);
        try {
            const result = await ctx.briefings.deliver(host.id, threadId, message, async (text) => adapter.callMcpTool
                ? adapter.callMcpTool("t3_thread_send", { ...rest, message: text, mode })
                : (await adapter.sendMessage(threadId, text, mode),
                    { ok: true, threadId }));
            void ctx.refreshHost(host.id).catch(() => undefined);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to send message to thread",
            };
        }
    }
    if (name === "office_t3_thread_launch") {
        const title = typeof args.title === "string" ? args.title.trim() : "";
        if (!title)
            return { ok: false, errorMessage: "title is required." };
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkLaunchAccess(ctx, requester, host);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        const { hostId: _ignored, ...rest } = args;
        try {
            const result = await launchWith(ctx, access.permission, () => ctx.briefings.callT3Tool(host.id, "t3_thread_launch", rest, async (launchArgs) => adapter.callMcpTool
                ? adapter.callMcpTool("t3_thread_launch", launchArgs)
                : {
                    threadId: await adapter.launchThread({
                        title,
                        projectId: typeof args.projectId === "string" ? args.projectId : null,
                        scratch: args.scratch === true,
                        message: typeof launchArgs.message === "string" ? launchArgs.message : undefined,
                    }),
                }));
            openRoomsForLaunchedThreads(ctx, host.id, result);
            void ctx.refreshHost(host.id).catch(() => undefined);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to launch thread",
            };
        }
    }
    if (name === "office_t3_launch_permission") {
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host } = resolved;
        if (requester.source !== "vakhter_speaker" || !isRequesterHostOwner(ctx, requester, host)) {
            return {
                ok: false,
                errorMessage: `Access denied: only ${host.ownerName} can give or take back this permission, in their own request to Вахтёр. The current request comes from "${requester.displayName ?? "unknown"}".`,
            };
        }
        const people = listPeople(ctx).filter(({ id }) => id !== requester.userId);
        const person = people.find(({ id }) => id === args.personId);
        if (!person) {
            return {
                ok: true,
                data: {
                    recorded: false,
                    next: `Nothing is recorded yet. Call again with the personId ${host.ownerName} means, or ask them if it is not clear.`,
                    people,
                },
            };
        }
        if (args.allowed === false) {
            ctx.launchPermissions.revoke(host.id, person.id);
            return { ok: true, data: { recorded: true, allowed: false, person, hostName: host.name } };
        }
        const { expiresAt } = ctx.launchPermissions.allow(host.id, person);
        return {
            ok: true,
            data: {
                recorded: true,
                allowed: true,
                person,
                hostName: host.name,
                launches: 1,
                expiresAt: new Date(expiresAt).toISOString(),
            },
        };
    }
    if (name === "office_t3_thread_configure") {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        if (!threadId)
            return { ok: false, errorMessage: "threadId is required." };
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadId);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkThreadWriteAccess(ctx, requester, host, threadId);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        const { hostId: _ignored, ...rest } = args;
        try {
            const result = adapter.callMcpTool
                ? await adapter.callMcpTool("t3_thread_configure", rest)
                : { ok: false, message: "Host adapter does not expose raw MCP configure." };
            void ctx.refreshHost(host.id).catch(() => undefined);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to configure thread",
            };
        }
    }
    if (name === "office_t3_thread_organize") {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        const action = typeof args.action === "string" ? args.action.trim() : "";
        if (!threadId || !action)
            return { ok: false, errorMessage: "threadId and action are required." };
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadId);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkThreadWriteAccess(ctx, requester, host, threadId);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        const { hostId: _ignored, ...rest } = args;
        try {
            let result;
            if (adapter.callMcpTool) {
                result = await adapter.callMcpTool("t3_thread_organize", rest);
            }
            else if (action === "settle") {
                await adapter.settleThread(threadId);
                result = { ok: true, action };
            }
            else if (action === "archive") {
                await adapter.archiveThread(threadId);
                result = { ok: true, action };
            }
            else if (action === "unarchive") {
                await adapter.unarchiveThread(threadId);
                result = { ok: true, action };
            }
            else {
                return { ok: false, errorMessage: `Action "${action}" requires a live T3 MCP host.` };
            }
            if (isRequesterHostOwner(ctx, requester, host)) {
                if (action === "pin")
                    ctx.openPrivateRoom(host.id, threadId);
                if (action === "unpin")
                    ctx.closeRoom(host.id, threadId);
            }
            void ctx.refreshHost(host.id).catch(() => undefined);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to organize thread",
            };
        }
    }
    if (name === "office_t3_thread_interrupt") {
        const threadId = typeof args.threadId === "string" ? args.threadId.trim() : "";
        if (!threadId)
            return { ok: false, errorMessage: "threadId is required." };
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadId);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const access = checkThreadWriteAccess(ctx, requester, host, threadId);
        if (!access.allowed)
            return { ok: false, errorMessage: access.error };
        if (!adapter.callMcpTool) {
            return { ok: false, errorMessage: `Host "${host.name}" does not support raw MCP calls.` };
        }
        const { hostId: _ignored, ...rest } = args;
        try {
            const result = await adapter.callMcpTool("t3_thread_interrupt", rest);
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : "Failed to interrupt thread",
            };
        }
    }
    if (name === "office_t3_tool_search") {
        const query = typeof args.query === "string" ? args.query.trim() : "";
        const hostQuery = typeof args.hostId === "string" ? args.hostId : undefined;
        const connected = ctx
            .getHosts()
            .filter((h) => h.enabled && h.connected)
            .map((host) => ({ host, adapter: ctx.getAdapter(host.id) }))
            .filter((x) => x.adapter !== null);
        let target = null;
        if (hostQuery) {
            const r = resolveTargetHost(ctx, hostQuery);
            if (!r.ok)
                return { ok: false, errorMessage: r.error };
            target = r;
        }
        else {
            target = connected.find((c) => Boolean(c.adapter.listMcpTools)) ?? connected[0] ?? null;
        }
        if (!target) {
            return { ok: false, errorMessage: "No connected T3 Code hosts available." };
        }
        const byName = new Map();
        const needle = query.toLowerCase();
        if (target.adapter.listMcpTools) {
            try {
                const eager = await target.adapter.listMcpTools();
                for (const t of eager) {
                    if (!needle ||
                        t.name.toLowerCase().includes(needle) ||
                        (t.description?.toLowerCase().includes(needle) ?? false)) {
                        byName.set(t.name, t);
                    }
                }
            }
            catch {
                // Ignore if host doesn't expose tools/list
            }
        }
        if (query.length > 0 && target.adapter.callMcpTool) {
            try {
                const searchRaw = asObj(await target.adapter.callMcpTool("tool_search", { query }));
                const found = Array.isArray(searchRaw?.tools) ? searchRaw.tools : [];
                for (const entry of found) {
                    const rec = asObj(entry);
                    const tname = typeof rec?.name === "string" ? rec.name : null;
                    if (!tname)
                        continue;
                    byName.set(tname, {
                        name: tname,
                        ...(typeof rec?.description === "string" ? { description: rec.description } : {}),
                        ...(asObj(rec?.inputSchema) ? { inputSchema: asObj(rec?.inputSchema) } : {}),
                    });
                }
            }
            catch {
                // Host may not have deferred tool_search
            }
        }
        const tools = Array.from(byName.values());
        return {
            ok: true,
            data: {
                hostId: target.host.id,
                hostName: target.host.name,
                ownerName: target.host.ownerName,
                count: tools.length,
                tools,
            },
        };
    }
    if (name === "office_t3_tool_call") {
        const toolName = typeof args.name === "string" ? args.name.trim() : "";
        if (!toolName)
            return { ok: false, errorMessage: "name is required." };
        const givenArgs = asObj(args.arguments) ?? {};
        const toolArgs = toolName === "t3_thread_send" ? { ...givenArgs, mode: toT3SendMode(givenArgs.mode) } : givenArgs;
        const threadHint = typeof toolArgs.threadId === "string" ? toolArgs.threadId : undefined;
        const resolved = resolveTargetHost(ctx, typeof args.hostId === "string" ? args.hostId : undefined, threadHint);
        if (!resolved.ok)
            return { ok: false, errorMessage: resolved.error };
        const { host, adapter } = resolved;
        const owned = isRequesterHostOwner(ctx, requester, host);
        const launchAccess = toolName === "t3_thread_launch" ? checkLaunchAccess(ctx, requester, host) : null;
        if (launchAccess && !launchAccess.allowed) {
            return { ok: false, errorMessage: launchAccess.error };
        }
        if (!owned && !launchAccess) {
            if (toolName === "t3_thread_list") {
                const layout = ctx.getLayout();
                const sharedRooms = layout.rooms.filter((r) => r.hostId === host.id);
                return {
                    ok: true,
                    data: {
                        hostId: host.id,
                        hostName: host.name,
                        ownerName: host.ownerName,
                        tool: toolName,
                        result: {
                            threads: sharedRooms.map((r) => ({
                                id: r.threadId,
                                threadId: r.threadId,
                                title: r.title,
                                projectName: r.projectName,
                                status: r.status,
                                pinnedInOffice: true,
                                roomId: r.id,
                                unlocked: r.unlocked,
                            })),
                        },
                    },
                };
            }
            if (toolName === "t3_thread_read") {
                if (!threadHint) {
                    return { ok: false, errorMessage: "Access denied: threadId is required for non-owner thread read." };
                }
                const access = checkThreadReadAccess(ctx, requester, host, threadHint);
                if (!access.allowed)
                    return { ok: false, errorMessage: access.error };
            }
            else if (THREAD_MUTATING_T3_TOOLS.has(toolName)) {
                if (!threadHint) {
                    return { ok: false, errorMessage: "Access denied: threadId is required for non-owner thread write." };
                }
                const access = checkThreadWriteAccess(ctx, requester, host, threadHint);
                if (!access.allowed)
                    return { ok: false, errorMessage: access.error };
            }
            else if (!SAFE_READONLY_T3_TOOLS.has(toolName)) {
                const isOwnerOnly = OWNER_ONLY_T3_TOOLS.has(toolName) ||
                    OWNER_ONLY_T3_TOOL_PREFIXES.some((p) => toolName.startsWith(p));
                if (isOwnerOnly || !threadHint) {
                    return {
                        ok: false,
                        errorMessage: `Access denied: only ${host.ownerName} can invoke "${toolName}" on host "${host.name}".`,
                    };
                }
                const access = checkThreadWriteAccess(ctx, requester, host, threadHint);
                if (!access.allowed)
                    return { ok: false, errorMessage: access.error };
            }
        }
        const callMcpTool = adapter.callMcpTool?.bind(adapter);
        if (!callMcpTool) {
            return {
                ok: false,
                errorMessage: `Host "${host.name}" does not support proxying raw T3 MCP tools.`,
            };
        }
        try {
            const result = await launchWith(ctx, launchAccess?.permission ?? null, () => ctx.briefings.callT3Tool(host.id, toolName, toolArgs, (briefedArgs) => callMcpTool(toolName, briefedArgs)));
            if (toolName === "t3_thread_launch" || toolName === "create_threads") {
                openRoomsForLaunchedThreads(ctx, host.id, result);
            }
            if (toolName.startsWith("t3_thread_") ||
                toolName.startsWith("t3_project_") ||
                toolName === "create_threads") {
                void ctx.refreshHost(host.id).catch(() => undefined);
            }
            return {
                ok: true,
                data: {
                    hostId: host.id,
                    hostName: host.name,
                    ownerName: host.ownerName,
                    tool: toolName,
                    result,
                },
            };
        }
        catch (err) {
            return {
                ok: false,
                errorMessage: err instanceof Error ? err.message : `Failed calling ${toolName}`,
            };
        }
    }
    return { ok: false, errorMessage: `Unknown tool: ${name}` };
}
async function handleSingleJsonRpc(ctx, requester, message) {
    const hasId = message.id !== undefined;
    const id = message.id ?? null;
    if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
        if (!hasId)
            return null;
        return {
            jsonrpc: "2.0",
            id,
            error: { code: -32600, message: "Invalid JSON-RPC request" },
        };
    }
    const method = message.method;
    const params = typeof message.params === "object" && message.params !== null && !Array.isArray(message.params)
        ? message.params
        : {};
    if (method.startsWith("notifications/")) {
        return null;
    }
    if (method === "initialize") {
        const requestedVersion = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
            ? requestedVersion
            : DEFAULT_PROTOCOL_VERSION;
        return {
            jsonrpc: "2.0",
            id,
            result: {
                protocolVersion,
                capabilities: {
                    tools: { listChanged: false },
                },
                serverInfo: {
                    name: "t3-office",
                    version: "0.1.0",
                },
                instructions: "Use t3-office MCP INSTEAD of built-in local t3-code MCP tools for all office and multi-participant T3 operations. For T3 threads, projects, and any T3 MCP tool across ALL participants' machines, use office_hosts, office_t3_thread_list, office_t3_thread_read, office_t3_thread_send, office_t3_thread_launch, office_t3_launch_permission, office_t3_thread_configure, office_t3_thread_organize, office_t3_thread_interrupt, office_t3_project_list, office_t3_tool_search, and office_t3_tool_call. For map inspection and office control, use office_overview, office_people, office_games, office_map, office_activity, office_read_furniture, office_place_furniture, office_move_furniture, office_remove_furniture, office_interact_furniture, and office_vinyl. For the whiteboards people draw on, use office_whiteboard_look and office_whiteboard_draw. ALWAYS call office_read_furniture BEFORE placing, moving, rotating, or removing furniture so you see exact room dimensions, occupied zones, and furniture IDs.",
            },
        };
    }
    if (method === "ping") {
        return { jsonrpc: "2.0", id, result: {} };
    }
    if (method === "tools/list") {
        return {
            jsonrpc: "2.0",
            id,
            result: {
                tools: listTools(ctx, requester),
            },
        };
    }
    if (method === "tools/call") {
        const toolName = typeof params.name === "string" ? params.name : "";
        if (!toolName) {
            return {
                jsonrpc: "2.0",
                id,
                error: { code: -32602, message: "Missing tool name" },
            };
        }
        const outcome = await executeTool(ctx, requester, toolName, params.arguments);
        if (!outcome.ok) {
            return {
                jsonrpc: "2.0",
                id,
                result: {
                    isError: true,
                    content: [{ type: "text", text: outcome.errorMessage ?? "Tool execution failed" }],
                },
            };
        }
        return {
            jsonrpc: "2.0",
            id,
            result: {
                content: [
                    ...(outcome.image ? [{ type: "image", ...outcome.image }] : []),
                    { type: "text", text: JSON.stringify(outcome.data, null, 2) },
                ],
                structuredContent: outcome.data,
            },
        };
    }
    if (!hasId)
        return null;
    return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
    };
}
function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on("data", (chunk) => {
            total += chunk.byteLength;
            if (total > MAX_MCP_BODY_BYTES) {
                reject(new Error("Payload too large"));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}
function setCorsHeaders(res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, X-T3-Office-Owner-Token, Mcp-Session-Id, MCP-Protocol-Version");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version");
}
export async function handleOfficeMcpHttp(req, res, ctx) {
    setCorsHeaders(res);
    if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
    }
    if (ctx.requireAuth || ctx.bearerToken) {
        const auth = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
        const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
        const bearerValid = Boolean(ctx.bearerToken) &&
            bearer.length > 0 &&
            timingSafeEqualString(bearer, ctx.bearerToken);
        if (!bearerValid) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Unauthorized" }));
            return;
        }
    }
    if (req.method === "DELETE") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
    }
    if (req.method !== "POST") {
        res.writeHead(405, {
            Allow: "POST, DELETE, OPTIONS",
            "Content-Type": "application/json",
        });
        res.end(JSON.stringify({ error: "Method Not Allowed" }));
        return;
    }
    let rawBody;
    try {
        rawBody = await readRequestBody(req);
    }
    catch (err) {
        const tooLarge = err instanceof Error && err.message === "Payload too large";
        res.writeHead(tooLarge ? 413 : 400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: { code: -32700, message: tooLarge ? "Payload too large" : "Failed to read body" },
        }));
        return;
    }
    let parsed;
    try {
        parsed = JSON.parse(rawBody);
    }
    catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: { code: -32700, message: "Parse error" },
        }));
        return;
    }
    const requester = resolveRequester(req, ctx);
    if (Array.isArray(parsed)) {
        const rawResponses = await Promise.all(parsed.map((item) => typeof item === "object" && item !== null
            ? handleSingleJsonRpc(ctx, requester, item)
            : Promise.resolve({
                jsonrpc: "2.0",
                id: null,
                error: { code: -32600, message: "Invalid Request" },
            })));
        const responses = rawResponses.filter((r) => r !== null);
        if (responses.length === 0) {
            res.writeHead(202);
            res.end();
            return;
        }
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(responses));
        return;
    }
    if (typeof parsed !== "object" || parsed === null) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
            jsonrpc: "2.0",
            id: null,
            error: { code: -32600, message: "Invalid Request" },
        }));
        return;
    }
    const response = await handleSingleJsonRpc(ctx, requester, parsed);
    if (!response) {
        res.writeHead(202);
        res.end();
        return;
    }
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(response));
}
