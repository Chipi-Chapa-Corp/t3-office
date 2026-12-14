import type http from "node:http";
import {
  DEFAULT_VINYL_TRACK_ID,
  VINYL_TRACKS,
  type AvatarState,
  type OfficeLayout,
  type OfficeZone,
  type PlacedFurniture,
  type T3HostSummary,
  type T3ThreadSummary,
  type VakhterStatus,
} from "@t3-office/protocol";
import { findZoneAtPoint } from "./layout.ts";
import {
  formatChessBoardAscii,
  GAME_FURNITURE_KINDS,
  type OfficeActivityTracker,
  type TrackedGameState,
} from "./officeTracker.ts";

export interface OfficeMcpContext {
  readonly roomName: string;
  readonly getLayout: () => OfficeLayout;
  readonly getAvatars: () => readonly AvatarState[];
  readonly getFurniture: () => readonly PlacedFurniture[];
  readonly getHosts: () => readonly T3HostSummary[];
  readonly getThreads: () => readonly T3ThreadSummary[];
  readonly getVakhterStatus: () => VakhterStatus;
  readonly getHighScores: () => ReadonlyMap<string, { readonly score: number; readonly holder: string }>;
  readonly tracker: OfficeActivityTracker;
  readonly bearerToken?: string;
}

interface JsonRpcRequest {
  readonly jsonrpc?: unknown;
  readonly id?: string | number | null;
  readonly method?: unknown;
  readonly params?: unknown;
}

interface McpToolDef {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);
const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const MAX_MCP_BODY_BYTES = 128 * 1024;

const MCP_TOOLS: readonly McpToolDef[] = [
  {
    name: "office_overview",
    description:
      "Get a complete live snapshot of T3 Office: who is currently on the map and where, active rooms and AI agents, playing vinyl music, all active minigames (chess, ping-pong, couch duel/memory, arcade, synth, slots), and recent activity.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "office_people",
    description:
      "List every person currently on the T3 Office map with their exact zone/room, coordinates, seated furniture, voice/typing/smoking/drinking state, and nearby people.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "office_games",
    description:
      "Inspect all minigames and game stations on the map: chess tables (including full 6x6 board, piece layout, whose turn, move history, captures, and players), ping-pong (scores and rally), couch/table party games (duel & memory rounds, scores, seats), arcade, synth station, and slot machines.",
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
    description:
      "Inspect the full T3 Office map layout: office dimensions, all rooms (agent status, owner, lock state, subagent cubicles, occupants), and all placed furniture (zone, position, lit/off state, vinyl track, seated players).",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "office_activity",
    description:
      "Get the recent chronological activity feed on the T3 Office map (game starts, chess moves, game results/records, vinyl track changes, furniture interactions, people joining/leaving).",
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
];

function zoneLabelForPoint(layout: OfficeLayout, x: number, y: number): {
  readonly zoneId: string | null;
  readonly zoneKind: OfficeZone["kind"] | "outside";
  readonly zoneLabel: string;
} {
  const zone = findZoneAtPoint(layout, x, y);
  if (!zone) {
    return { zoneId: null, zoneKind: "outside", zoneLabel: "Hallway / Outside" };
  }
  return { zoneId: zone.id, zoneKind: zone.kind, zoneLabel: zone.label };
}

function resolveZoneById(layout: OfficeLayout, zoneId: string | null): OfficeZone | null {
  if (!zoneId) return null;
  return layout.zones.find((z) => z.id === zoneId) ?? null;
}

function buildPeopleSnapshot(ctx: OfficeMcpContext) {
  const layout = ctx.getLayout();
  const avatars = ctx.getAvatars();
  const furnitureById = new Map(ctx.getFurniture().map((f) => [f.id, f]));

  return avatars.map((avatar) => {
    const zone =
      resolveZoneById(layout, avatar.activeZoneId) ?? findZoneAtPoint(layout, avatar.x, avatar.y);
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
      typing: avatar.typing,
      smoking: avatar.smoking,
      drinking: avatar.drinking,
      heldDrink: avatar.heldDrink ? `${avatar.heldDrink.name} (${avatar.heldDrink.sipsLeft} sips)` : null,
      nearbyPeople,
    };
  });
}

function formatGameEntry(
  game: TrackedGameState,
  furnitureItem: PlacedFurniture,
  layout: OfficeLayout,
  avatars: readonly AvatarState[],
) {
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
      role:
        game.kind === "chess_table"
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

function buildGamesSnapshot(
  ctx: OfficeMcpContext,
  args: { readonly furnitureId?: string; readonly kind?: string; readonly activeOnly?: boolean },
) {
  const layout = ctx.getLayout();
  const avatars = ctx.getAvatars();
  const furniture = ctx.getFurniture();
  const furnitureById = new Map(furniture.map((f) => [f.id, f]));
  const games = ctx.tracker.listGames(furniture, ctx.getHighScores());

  let entries = games
    .map((g) => {
      const item = furnitureById.get(g.furnitureId);
      if (!item) return null;
      return formatGameEntry(g, item, layout, avatars);
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (args.furnitureId) {
    entries = entries.filter((e) => e.furnitureId === args.furnitureId);
  }
  if (args.kind) {
    entries = entries.filter((e) => e.kind === args.kind);
  }
  if (args.activeOnly) {
    entries = entries.filter(
      (e) =>
        e.phase === "playing" ||
        e.phase === "lobby" ||
        e.participants.length > 0 ||
        e.lastResult !== null ||
        e.lastSpin !== null,
    );
  }

  return {
    totalStations: entries.length,
    activeMatches: entries.filter((e) => e.phase === "playing").length,
    lobbies: entries.filter((e) => e.phase === "lobby").length,
    games: entries,
  };
}

function buildMapSnapshot(ctx: OfficeMcpContext) {
  const layout = ctx.getLayout();
  const avatars = ctx.getAvatars();
  const furniture = ctx.getFurniture();
  const gamesById = new Map(
    ctx.tracker.listGames(furniture, ctx.getHighScores()).map((g) => [g.furnitureId, g]),
  );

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
    const trackMeta =
      item.kind === "jukebox"
        ? VINYL_TRACKS.find((t) => t.id === (item.track ?? DEFAULT_VINYL_TRACK_ID)) ?? null
        : null;
    return {
      id: item.id,
      kind: item.kind,
      zoneId: loc.zoneId,
      zoneLabel: loc.zoneLabel,
      x: Math.round(item.x),
      y: Math.round(item.y),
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
    rooms,
    furnitureCount: furnitureSummary.length,
    furniture: furnitureSummary,
  };
}

function buildOverviewSnapshot(ctx: OfficeMcpContext) {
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
    connectedHosts: ctx.getHosts().map((h) => ({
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

function executeTool(ctx: OfficeMcpContext, name: string, rawArgs: unknown): {
  readonly ok: boolean;
  readonly data?: unknown;
  readonly errorMessage?: string;
} {
  const args =
    typeof rawArgs === "object" && rawArgs !== null && !Array.isArray(rawArgs)
      ? (rawArgs as Record<string, unknown>)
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
    return { ok: true, data: { count: events.length, events } };
  }
  return { ok: false, errorMessage: `Unknown tool: ${name}` };
}

function handleSingleJsonRpc(ctx: OfficeMcpContext, message: JsonRpcRequest): Record<string, unknown> | null {
  const hasId = message.id !== undefined;
  const id = message.id ?? null;

  if (message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    if (!hasId) return null;
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid JSON-RPC request" },
    };
  }

  const method = message.method;
  const params =
    typeof message.params === "object" && message.params !== null && !Array.isArray(message.params)
      ? (message.params as Record<string, unknown>)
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
        instructions:
          "Use office_overview, office_people, office_games, office_map, and office_activity to inspect live players, rooms, vinyl music, and minigames (including 6x6 chess boards, ping-pong, couch duel/memory, arcade, synth, and slots) in T3 Office.",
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
        tools: MCP_TOOLS,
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
    const outcome = executeTool(ctx, toolName, params.arguments);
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
        content: [{ type: "text", text: JSON.stringify(outcome.data, null, 2) }],
        structuredContent: outcome.data,
      },
    };
  }

  if (!hasId) return null;
  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

function readRequestBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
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

function setCorsHeaders(res: http.ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version");
}

export async function handleOfficeMcpHttp(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  ctx: OfficeMcpContext,
): Promise<void> {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (ctx.bearerToken) {
    const auth = req.headers.authorization ?? "";
    if (auth !== `Bearer ${ctx.bearerToken}`) {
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

  let rawBody: string;
  try {
    rawBody = await readRequestBody(req);
  } catch (err) {
    const tooLarge = err instanceof Error && err.message === "Payload too large";
    res.writeHead(tooLarge ? 413 : 400, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: tooLarge ? "Payload too large" : "Failed to read body" },
      }),
    );
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      }),
    );
    return;
  }

  if (Array.isArray(parsed)) {
    const responses = parsed
      .map((item) =>
        typeof item === "object" && item !== null
          ? handleSingleJsonRpc(ctx, item as JsonRpcRequest)
          : {
              jsonrpc: "2.0",
              id: null,
              error: { code: -32600, message: "Invalid Request" },
            },
      )
      .filter((r): r is Record<string, unknown> => r !== null);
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
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request" },
      }),
    );
    return;
  }

  const response = handleSingleJsonRpc(ctx, parsed as JsonRpcRequest);
  if (!response) {
    res.writeHead(202);
    res.end();
    return;
  }

  res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(response));
}
