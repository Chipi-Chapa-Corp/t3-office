import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { ServerMessageSchema, type ClientMessage, type ServerMessage } from "@t3-office/protocol";
import { startOfficeServer } from "./index.ts";

class TestSocket {
  readonly #ws: WebSocket;
  readonly #queue: ServerMessage[] = [];
  readonly #waiters: Array<(msg: ServerMessage) => void> = [];

  private constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.on("message", (raw) => {
      const parsed = ServerMessageSchema.parse(JSON.parse(raw.toString()));
      const waiter = this.#waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        this.#queue.push(parsed);
      }
    });
  }

  static connect(port: number): Promise<TestSocket> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
      ws.once("open", () => resolve(new TestSocket(ws)));
      ws.once("error", reject);
    });
  }

  send(msg: ClientMessage): void {
    this.#ws.send(JSON.stringify(msg));
  }

  async waitFor<T extends ServerMessage["type"]>(
    type: T,
    predicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 3_000,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const idx = this.#queue.findIndex(
        (m) => m.type === type && (!predicate || predicate(m as Extract<ServerMessage, { type: T }>)),
      );
      if (idx >= 0) {
        return this.#queue.splice(idx, 1)[0] as Extract<ServerMessage, { type: T }>;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const next = await new Promise<ServerMessage | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), remaining);
        this.#waiters.push((m) => {
          clearTimeout(timer);
          resolve(m);
        });
      });
      if (!next) break;
      if (
        next.type === type &&
        (!predicate || predicate(next as Extract<ServerMessage, { type: T }>))
      ) {
        return next as Extract<ServerMessage, { type: T }>;
      }
      this.#queue.push(next);
    }
    throw new Error(`Timed out waiting for ${type}`);
  }

  close(): void {
    this.#ws.close();
  }
}

async function callMcp(
  port: number,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    json: text ? JSON.parse(text) : null,
  };
}

describe("T3 Office MCP endpoint", () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it("handles MCP handshake, tool listing, and live tracking of people, chess, minigames, vinyl, and activity", async () => {
    const office = await startOfficeServer({
      port: 0,
      roomName: "HQ Alpha",
      allowPrivateHosts: true,
    });
    cleanups.push(() => office.close());

    const initRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      },
    });
    expect(initRes.status).toBe(200);
    const initJson = initRes.json as {
      result: { protocolVersion: string; serverInfo: { name: string }; capabilities: { tools: object } };
    };
    expect(initJson.result.protocolVersion).toBe("2025-06-18");
    expect(initJson.result.serverInfo.name).toBe("t3-office");
    expect(initJson.result.capabilities.tools).toBeDefined();

    const notifRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notifRes.status).toBe(202);
    expect(notifRes.json).toBeNull();

    const getRes = await fetch(`http://127.0.0.1:${office.port}/mcp`, { method: "GET" });
    expect(getRes.status).toBe(405);

    const listRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    expect(listRes.status).toBe(200);
    const toolNames = (
      listRes.json as { result: { tools: Array<{ name: string }> } }
    ).result.tools.map((t) => t.name);
    expect(toolNames).toEqual([
      "office_overview",
      "office_people",
      "office_games",
      "office_map",
      "office_activity",
    ]);

    const alice = await TestSocket.connect(office.port);
    const bob = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close());
    cleanups.push(() => bob.close());

    alice.send({ type: "join", name: "Alice" });
    const aliceWelcome = await alice.waitFor("welcome");
    bob.send({ type: "join", name: "Bob" });
    const bobWelcome = await bob.waitFor("welcome");

    const hall = aliceWelcome.layout.hallwayRect;
    const baseX = hall.x + 120;
    const baseY = hall.y + 80;

    alice.send({ type: "place_furniture", kind: "chess_table", x: baseX, y: baseY, rotation: 0 });
    const afterChess = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "chess_table"),
    );
    const chessTable = afterChess.furniture.find((f) => f.kind === "chess_table")!;

    alice.send({ type: "place_furniture", kind: "jukebox", x: baseX + 90, y: baseY, rotation: 0 });
    const afterJuke = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "jukebox"),
    );
    const jukebox = afterJuke.furniture.find((f) => f.kind === "jukebox")!;

    alice.send({ type: "place_furniture", kind: "ping_pong", x: baseX + 180, y: baseY, rotation: 0 });
    const afterPingPong = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "ping_pong"),
    );
    const pingPong = afterPingPong.furniture.find((f) => f.kind === "ping_pong")!;

    alice.send({ type: "place_furniture", kind: "sofa", x: baseX + 270, y: baseY, rotation: 0 });
    const afterSofa = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "sofa"),
    );
    const sofa = afterSofa.furniture.find((f) => f.kind === "sofa")!;

    alice.send({ type: "place_furniture", kind: "arcade", x: baseX + 350, y: baseY, rotation: 0 });
    const afterArcade = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "arcade"),
    );
    const arcade = afterArcade.furniture.find((f) => f.kind === "arcade")!;

    alice.send({ type: "place_furniture", kind: "slot_machine", x: baseX + 420, y: baseY, rotation: 0 });
    const afterSlot = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "slot_machine"),
    );
    const slotMachine = afterSlot.furniture.find((f) => f.kind === "slot_machine")!;

    alice.send({
      type: "sit",
      furnitureId: chessTable.id,
      x: chessTable.x,
      y: chessTable.y + 30,
      rotation: 0,
      seatSlot: 0,
    });
    await alice.waitFor("avatar_updated", (m) => m.avatar.id === aliceWelcome.selfId && m.avatar.sittingOnId === chessTable.id);

    alice.send({ type: "interact_furniture", furnitureId: jukebox.id, track: "new_year" });
    await alice.waitFor("furniture_interaction", (m) => m.furnitureId === jukebox.id);

    bob.send({ type: "interact_furniture", furnitureId: slotMachine.id });
    await bob.waitFor("furniture_interaction", (m) => m.furnitureId === slotMachine.id);

    alice.send({
      type: "minigame_event",
      furnitureId: chessTable.id,
      kind: "chess_table",
      payload: {
        type: "match_start",
        matchId: 1,
        hostId: aliceWelcome.selfId,
        slots: [
          { index: 0, kind: "human", id: aliceWelcome.selfId, name: "Alice", ready: true },
          { index: 1, kind: "human", id: bobWelcome.selfId, name: "Bob", ready: true },
        ],
      },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === chessTable.id);

    alice.send({
      type: "minigame_event",
      furnitureId: chessTable.id,
      kind: "chess_table",
      payload: { type: "chess_move", matchId: 1, from: 28, to: 22 },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === chessTable.id);

    bob.send({
      type: "minigame_event",
      furnitureId: chessTable.id,
      kind: "chess_table",
      payload: { type: "chess_move", matchId: 1, from: 9, to: 15 },
    });
    await bob.waitFor("minigame_event", (m) => m.furnitureId === chessTable.id);

    alice.send({
      type: "minigame_event",
      furnitureId: chessTable.id,
      kind: "chess_table",
      payload: { type: "chess_move", matchId: 1, from: 22, to: 15 },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === chessTable.id);

    alice.send({
      type: "minigame_event",
      furnitureId: pingPong.id,
      kind: "ping_pong",
      payload: {
        type: "match_start",
        matchId: 2,
        hostId: aliceWelcome.selfId,
        slots: [
          { index: 0, kind: "human", id: aliceWelcome.selfId, name: "Alice", ready: true },
          { index: 1, kind: "bot", id: "bot-1", name: "Bot", ready: true },
        ],
      },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === pingPong.id);

    alice.send({
      type: "minigame_event",
      furnitureId: pingPong.id,
      kind: "ping_pong",
      payload: { type: "pp_point", matchId: 2, scorerSlot: 0 },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === pingPong.id);

    alice.send({
      type: "minigame_event",
      furnitureId: pingPong.id,
      kind: "ping_pong",
      payload: { type: "pp_return", matchId: 2 },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === pingPong.id);

    alice.send({
      type: "minigame_event",
      furnitureId: pingPong.id,
      kind: "ping_pong",
      payload: { type: "pp_return", matchId: 2 },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === pingPong.id);

    alice.send({
      type: "minigame_event",
      furnitureId: sofa.id,
      kind: "sofa",
      payload: {
        type: "match_start",
        matchId: 3,
        hostId: aliceWelcome.selfId,
        subGame: "duel",
        slots: [
          { index: 0, kind: "human", id: aliceWelcome.selfId, name: "Alice", ready: true },
          { index: 1, kind: "human", id: bobWelcome.selfId, name: "Bob", ready: true },
          { index: 2, kind: "empty", id: "", name: "", ready: false },
        ],
      },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === sofa.id);

    alice.send({
      type: "minigame_event",
      furnitureId: sofa.id,
      kind: "sofa",
      payload: { type: "duel_round", matchId: 3, round: 2, wins: [1, 0, 0] },
    });
    await alice.waitFor("minigame_event", (m) => m.furnitureId === sofa.id);

    bob.send({
      type: "minigame_event",
      furnitureId: arcade.id,
      kind: "arcade",
      payload: { type: "arcade_score", score: 420 },
    });
    await bob.waitFor("minigame_event", (m) => m.furnitureId === arcade.id);

    bob.send({
      type: "report_game_result",
      furnitureId: arcade.id,
      score: 420,
      won: true,
      summary: "420 pts cleared",
    });
    await bob.waitFor("furniture_interaction", (m) => m.furnitureId === arcade.id);

    const gamesRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "office_games", arguments: { activeOnly: false } },
    });
    expect(gamesRes.status).toBe(200);
    const gamesData = (
      gamesRes.json as { result: { structuredContent: { games: Array<Record<string, unknown>> } } }
    ).result.structuredContent;

    const trackedChess = gamesData.games.find((g) => g["furnitureId"] === chessTable.id) as {
      phase: string;
      participants: Array<{ name: string; kind: string }>;
      chess: {
        turn: string;
        moveCount: number;
        whiteCaptures: number;
        blackCaptures: number;
        lastMove: { from: string; to: string };
        recentMoves: string[];
        boardAscii: string;
      };
    };
    expect(trackedChess.phase).toBe("playing");
    expect(trackedChess.participants.map((p) => p.name)).toEqual(["Alice", "Bob"]);
    expect(trackedChess.chess.turn).toBe("black");
    expect(trackedChess.chess.moveCount).toBe(3);
    expect(trackedChess.chess.whiteCaptures).toBe(1);
    expect(trackedChess.chess.lastMove).toEqual({ from: "e3", to: "d4" });
    expect(trackedChess.chess.recentMoves).toEqual(["wP e2->e3", "bP d5->d4", "wP e3xd4"]);
    expect(trackedChess.chess.boardAscii).toContain("4  .. .. .. wP .. ..");

    const trackedPp = gamesData.games.find((g) => g["furnitureId"] === pingPong.id) as {
      pingPong: { scores: [number, number]; rally: number };
    };
    expect(trackedPp.pingPong).toEqual({ scores: [1, 0], rally: 2 });

    const trackedSofa = gamesData.games.find((g) => g["furnitureId"] === sofa.id) as {
      subGame: string;
      duel: { round: number; wins: [number, number, number] };
    };
    expect(trackedSofa.subGame).toBe("duel");
    expect(trackedSofa.duel.round).toBe(2);
    expect(trackedSofa.duel.wins).toEqual([1, 0, 0]);

    const trackedArcade = gamesData.games.find((g) => g["furnitureId"] === arcade.id) as {
      highScore: { score: number; holder: string };
      lastResult: { actorName: string; score: number; won: boolean };
    };
    expect(trackedArcade.highScore).toEqual({ score: 420, holder: "Bob" });
    expect(trackedArcade.lastResult.actorName).toBe("Bob");

    const trackedSlot = gamesData.games.find((g) => g["furnitureId"] === slotMachine.id) as {
      lastSpin: { actorName: string; reels: string[] };
    };
    expect(trackedSlot.lastSpin.actorName).toBe("Bob");
    expect(trackedSlot.lastSpin.reels).toHaveLength(3);

    const peopleRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "office_people", arguments: {} },
    });
    const peopleData = (
      peopleRes.json as {
        result: { structuredContent: { onlineCount: number; people: Array<{ name: string; sittingOn: { kind: string } | null }> } };
      }
    ).result.structuredContent;
    expect(peopleData.onlineCount).toBe(2);
    const aliceInfo = peopleData.people.find((p) => p.name === "Alice")!;
    expect(aliceInfo.sittingOn?.kind).toBe("chess_table");

    const mapRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "office_map", arguments: {} },
    });
    const mapData = (
      mapRes.json as {
        result: {
          structuredContent: {
            roomName: string;
            furniture: Array<{ kind: string; lit?: boolean; trackId?: string }>;
          };
        };
      }
    ).result.structuredContent;
    expect(mapData.roomName).toBe("HQ Alpha");
    const jukeInfo = mapData.furniture.find((f) => f.kind === "jukebox")!;
    expect(jukeInfo.lit).toBe(true);
    expect(jukeInfo.trackId).toBe("new_year");

    const overviewRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "office_overview", arguments: {} },
    });
    const overviewData = (
      overviewRes.json as {
        result: {
          structuredContent: {
            onlineCount: number;
            vinyl: { playing: boolean; trackId?: string };
            gamesSummary: { activeMatches: number; activeGames: unknown[] };
          };
        };
      }
    ).result.structuredContent;
    expect(overviewData.onlineCount).toBe(2);
    expect(overviewData.gamesSummary.activeMatches).toBeGreaterThanOrEqual(3);
    expect(overviewData.vinyl.playing).toBe(true);
    expect(overviewData.vinyl.trackId).toBe("new_year");

    const activityRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "office_activity", arguments: { limit: 20 } },
    });
    const activityData = (
      activityRes.json as { result: { structuredContent: { events: Array<{ kind: string; summary: string }> } } }
    ).result.structuredContent;
    expect(activityData.events.some((e) => e.kind === "chess_move" && e.summary.includes("wP e3xd4"))).toBe(true);
    expect(activityData.events.some((e) => e.kind === "jukebox")).toBe(true);
    expect(activityData.events.some((e) => e.kind === "slot_machine")).toBe(true);
  });

  it("enforces optional bearer token authentication on /mcp", async () => {
    const office = await startOfficeServer({
      port: 0,
      mcpToken: "secret-mcp-token",
    });
    cleanups.push(() => office.close());

    const unauth = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 1,
      method: "ping",
    });
    expect(unauth.status).toBe(401);

    const auth = await callMcp(
      office.port,
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { Authorization: "Bearer secret-mcp-token" },
    );
    expect(auth.status).toBe(200);
    expect((auth.json as { result: object }).result).toEqual({});
  });

  it("supports stealth crouch, chair pickup/throw, 2s stun blocking movement, and chair landing", async () => {
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());

    const alice = await TestSocket.connect(office.port);
    const bob = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close());
    cleanups.push(() => bob.close());

    alice.send({ type: "join", name: "Alice" });
    const aliceWelcome = await alice.waitFor("welcome");
    bob.send({ type: "join", name: "Bob" });
    const bobWelcome = await bob.waitFor("welcome");

    const hall = aliceWelcome.layout.hallwayRect;
    const ax = hall.x + 120;
    const ay = hall.y + 70;
    const bx = hall.x + 210;
    const by = hall.y + 70;

    alice.send({ type: "move", x: ax, y: ay, facing: "right" });
    await alice.waitFor("avatar_updated", (m) => m.avatar.id === aliceWelcome.selfId && m.avatar.x === ax);
    bob.send({ type: "move", x: bx, y: by, facing: "left" });
    await bob.waitFor("avatar_updated", (m) => m.avatar.id === bobWelcome.selfId && m.avatar.x === bx);

    bob.send({ type: "crouch_state", crouching: true });
    const crouched = await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === bobWelcome.selfId && m.avatar.crouching === true,
    );
    expect(crouched.avatar.crouching).toBe(true);

    alice.send({ type: "place_furniture", kind: "armchair", x: ax + 24, y: ay, rotation: 0 });
    const withChair = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "armchair"),
    );
    const chair = withChair.furniture.find((f) => f.kind === "armchair")!;

    alice.send({ type: "pickup_furniture", furnitureId: chair.id });
    const picked = await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === aliceWelcome.selfId && m.avatar.carriedFurnitureKind === "armchair",
    );
    expect(picked.avatar.carriedFurnitureKind).toBe("armchair");

    alice.send({ type: "throw_furniture", targetX: bx, targetY: by });
    const thrown = await alice.waitFor("furniture_thrown");
    expect(thrown.hitAvatarId).toBe(bobWelcome.selfId);
    expect(thrown.stunDurationMs).toBe(2000);

    const stunned = await bob.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === bobWelcome.selfId && m.avatar.stunnedUntil !== null,
    );
    expect(stunned.avatar.stunnedUntil!).toBeGreaterThan(Date.now() + 1000);
    expect(stunned.avatar.crouching).toBe(false);

    bob.send({ type: "move", x: bx + 80, y: by, facing: "right" });
    await new Promise((r) => setTimeout(r, 80));
    expect(office.office.getAvatar(bobWelcome.selfId)?.x).toBe(bx);

    const landed = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "armchair"),
    );
    expect(landed.furniture.some((f) => f.kind === "armchair")).toBe(true);
  });
});
