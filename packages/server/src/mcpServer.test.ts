import http from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer } from "./index.ts";
import { LAUNCH_PERMISSION_MS } from "./launchPermissions.ts";
import { TestSocket } from "./testSocket.ts";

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
      "office_read_furniture",
      "office_place_furniture",
      "office_move_furniture",
      "office_remove_furniture",
      "office_interact_furniture",
      "office_vinyl",
      "office_hosts",
      "office_t3_thread_list",
      "office_t3_thread_read",
      "office_t3_thread_send",
      "office_t3_thread_launch",
      "office_t3_launch_permission",
      "office_t3_thread_configure",
      "office_t3_thread_organize",
      "office_t3_thread_interrupt",
      "office_t3_project_list",
      "office_t3_tool_search",
      "office_t3_tool_call",
      "office_whiteboard_look",
      "office_whiteboard_draw",
      "office_announce_release",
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

    alice.send({ type: "place_furniture", kind: "sofa", x: ax + 24, y: ay, rotation: 0 });
    const withSofa = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "sofa"),
    );
    const sofa = withSofa.furniture.find((f) => f.kind === "sofa")!;

    alice.send({ type: "pickup_furniture", furnitureId: sofa.id });
    const picked = await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === aliceWelcome.selfId && m.avatar.carriedFurnitureKind === "sofa",
    );
    expect(picked.avatar.carriedFurnitureKind).toBe("sofa");

    alice.send({ type: "throw_furniture", targetX: bx, targetY: by });
    const thrown = await alice.waitFor("furniture_thrown");
    expect(thrown.hitAvatarId).toBe(bobWelcome.selfId);
    expect(thrown.stunDurationMs).toBe(2000);

    const stunned = await bob.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === bobWelcome.selfId && m.avatar.stunnedUntil !== null,
    );
    expect(stunned.avatar.stunnedUntil!).toBeGreaterThan(Date.now() + 1000);

    bob.send({ type: "move", x: bx + 80, y: by, facing: "right" });
    await new Promise((r) => setTimeout(r, 80));
    expect(office.office.getAvatar(bobWelcome.selfId)?.x).toBe(bx);

    const landed = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.kind === "sofa"),
    );
    expect(landed.furniture.some((f) => f.kind === "sofa")).toBe(true);
  });

  it("controls office furniture, lights, vinyl, drinks, and slots via MCP tools", async () => {
    const office = await startOfficeServer({
      port: 0,
      roomName: "Control Lab",
      demoMode: true,
      allowPrivateHosts: true,
    });
    cleanups.push(() => office.close());

    const alice = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close());
    alice.send({ type: "join", name: "Alice" });
    const welcome = await alice.waitFor("welcome");
    const firstRoom = welcome.layout.rooms[0]!;

    const placeSofaRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "office_place_furniture",
        arguments: {
          kind: "sofa",
          room: firstRoom.title,
          spot: "left",
          rotationDeg: 90,
          actorName: "Вахтёр",
        },
      },
    });
    expect(placeSofaRes.status).toBe(200);
    const sofaData = (
      placeSofaRes.json as {
        result: {
          isError?: boolean;
          structuredContent: { placed: { id: string; kind: string; x: number; y: number; rotationDeg: number } };
        };
      }
    ).result;
    expect(sofaData.isError).toBeUndefined();
    const sofa = sofaData.structuredContent.placed;
    expect(sofa.kind).toBe("sofa");
    expect(sofa.rotationDeg).toBe(90);
    expect(sofa.x).toBeGreaterThanOrEqual(firstRoom.rect.x);
    expect(sofa.x).toBeLessThanOrEqual(firstRoom.rect.x + firstRoom.rect.w);
    expect(sofa.y).toBeGreaterThanOrEqual(firstRoom.rect.y);
    expect(sofa.y).toBeLessThanOrEqual(firstRoom.rect.y + firstRoom.rect.h);

    const syncedAfterPlace = await alice.waitFor("furniture_sync", (m) =>
      m.furniture.some((f) => f.id === sofa.id),
    );
    expect(syncedAfterPlace.furniture.some((f) => f.id === sofa.id)).toBe(true);

    const doorwayPlaceRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "office_place_furniture",
        arguments: {
          kind: "plant",
          x: Math.round(firstRoom.doorRect.x + firstRoom.doorRect.w / 2),
          y: Math.round(firstRoom.doorRect.y + firstRoom.doorRect.h / 2),
        },
      },
    });
    expect((doorwayPlaceRes.json as { result: { isError?: boolean } }).result.isError).toBeFalsy();

    alice.send({ type: "sit", furnitureId: sofa.id, x: sofa.x, y: sofa.y, rotation: 0 });
    await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === welcome.selfId && m.avatar.sittingOnId === sofa.id,
    );

    const moveSofaRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "office_move_furniture",
        arguments: {
          furnitureId: sofa.id,
          room: "hallway",
          spot: "right",
          rotationDeg: 180,
        },
      },
    });
    const movedSofa = (
      moveSofaRes.json as {
        result: {
          structuredContent: { moved: { id: string; x: number; y: number; rotationDeg: number } };
        };
      }
    ).result.structuredContent.moved;
    expect(movedSofa.id).toBe(sofa.id);
    expect(movedSofa.rotationDeg).toBe(180);
    expect(movedSofa.y).toBeGreaterThanOrEqual(welcome.layout.hallwayRect.y);
    expect(movedSofa.y).toBeLessThanOrEqual(
      welcome.layout.hallwayRect.y + welcome.layout.hallwayRect.h,
    );

    const unseated = await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === welcome.selfId && m.avatar.sittingOnId === null,
    );
    expect(unseated.avatar.sittingOnId).toBeNull();

    const placeLampRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: {
        name: "office_place_furniture",
        arguments: { kind: "floor_lamp", nearPerson: "Alice" },
      },
    });
    const lampId = (
      placeLampRes.json as { result: { structuredContent: { placed: { id: string } } } }
    ).result.structuredContent.placed.id;

    const lampOffRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "office_interact_furniture",
        arguments: { furnitureId: lampId, lit: false },
      },
    });
    const lampOff = (
      lampOffRes.json as {
        result: { structuredContent: { furniture: { lit: boolean }; outcome: string } };
      }
    ).result.structuredContent;
    expect(lampOff.furniture.lit).toBe(false);
    expect(lampOff.outcome).toBe("toggle_off");

    const placeJukeboxRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "office_place_furniture",
        arguments: { kind: "jukebox", room: "hallway", spot: "left" },
      },
    });
    const jukeboxId = (
      placeJukeboxRes.json as { result: { structuredContent: { placed: { id: string } } } }
    ).result.structuredContent.placed.id;

    const vinylPlayRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 16,
      method: "tools/call",
      params: {
        name: "office_vinyl",
        arguments: { action: "play", track: "new_year" },
      },
    });
    const vinylPlay = (
      vinylPlayRes.json as {
        result: { structuredContent: { playing: boolean; trackId: string } };
      }
    ).result.structuredContent;
    expect(vinylPlay.playing).toBe(true);
    expect(vinylPlay.trackId).toBe("new_year");

    const vinylPauseRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 17,
      method: "tools/call",
      params: {
        name: "office_vinyl",
        arguments: { action: "pause", furnitureId: jukeboxId },
      },
    });
    const vinylPause = (
      vinylPauseRes.json as { result: { structuredContent: { playing: boolean } } }
    ).result.structuredContent;
    expect(vinylPause.playing).toBe(false);

    const placeEspressoRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 18,
      method: "tools/call",
      params: {
        name: "office_place_furniture",
        arguments: { kind: "espresso_bar", room: "hallway" },
      },
    });
    const espressoId = (
      placeEspressoRes.json as { result: { structuredContent: { placed: { id: string } } } }
    ).result.structuredContent.placed.id;

    const serveDrinkRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 19,
      method: "tools/call",
      params: {
        name: "office_interact_furniture",
        arguments: { furnitureId: espressoId, targetPerson: "Alice" },
      },
    });
    expect(
      (serveDrinkRes.json as { result: { structuredContent: { targetPerson: string } } }).result
        .structuredContent.targetPerson,
    ).toBe("Alice");
    const aliceWithDrink = await alice.waitFor(
      "avatar_updated",
      (m) => m.avatar.id === welcome.selfId && m.avatar.heldDrink !== null,
    );
    expect(aliceWithDrink.avatar.heldDrink?.kind).toBe("coffee");

    const removeRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 20,
      method: "tools/call",
      params: {
        name: "office_remove_furniture",
        arguments: { furnitureIds: [sofa.id, lampId, jukeboxId, espressoId] },
      },
    });
    const removedData = (
      removeRes.json as { result: { structuredContent: { removedCount: number } } }
    ).result.structuredContent;
    expect(removedData.removedCount).toBe(4);
    const afterRemoveSync = await alice.waitFor(
      "furniture_sync",
      (m) => !m.furniture.some((f) => f.id === sofa.id || f.id === lampId),
    );
    expect(afterRemoveSync.furniture.some((f) => f.id === sofa.id)).toBe(false);
  });

  const startMockT3Host = async (opts: {
    owner: string;
    token: string;
    projectId: string;
    projectName: string;
    threadId: string;
    threadTitle: string;
  }) => {
    const receivedCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const launchedThreads: Array<{ readonly id: string; readonly title: string }> = [];
    const answers: string[] = [];
    const server = http.createServer((req, res) => {
      if (req.headers.authorization !== `Bearer ${opts.token}`) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      if (req.url === "/api/voice/status") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ supported: false, state: "unavailable" }));
        return;
      }
      if (req.url === "/api/voice/cloud/keys") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ openai: false }));
        return;
      }
      if (req.url === "/api/voice/synthesis/local/models") {
        res.writeHead(404);
        res.end();
        return;
      }
      if (req.url === "/mcp" && req.method === "POST") {
        const chunks: Buffer[] = [];
        req.on("data", (c) => chunks.push(c as Buffer));
        req.on("end", () => {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
            id: number;
            method: string;
            params?: { name?: string; arguments?: Record<string, unknown> };
          };
          const reply = (result: unknown) => {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
          };
          if (body.method === "initialize") {
            reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "t3", version: "1" } });
            return;
          }
          if (body.method === "tools/list") {
            reply({
              tools: [
                { name: "orchestrator_capabilities", description: "List models" },
                { name: "t3_thread_list", description: "List threads" },
                { name: "tool_search", description: "Search deferred tools" },
              ],
            });
            return;
          }
          if (body.method === "tools/call") {
            const tname = body.params?.name ?? "";
            const targs = body.params?.arguments ?? {};
            receivedCalls.push({ name: tname, args: targs });
            const wrap = (obj: unknown) =>
              reply({ content: [{ type: "text", text: JSON.stringify(obj) }] });
            if (tname === "t3_project_list") {
              wrap({ projects: [{ id: opts.projectId, name: opts.projectName, path: `/tmp/${opts.projectName}` }] });
              return;
            }
            if (tname === "orchestrator_capabilities") {
              wrap({ providers: [] });
              return;
            }
            if (tname === "t3_thread_launch") {
              const launched = { id: `thr-launched-${launchedThreads.length + 1}`, title: String(targs.title) };
              launchedThreads.push(launched);
              wrap({ threadId: launched.id, resumed: false });
              return;
            }
            if (tname === "t3_thread_list") {
              wrap({
                threads: [
                  ...launchedThreads.map((launched) => ({
                    ...launched,
                    projectId: opts.projectId,
                    status: "running",
                    updatedAt: new Date().toISOString(),
                  })),
                  {
                    id: opts.threadId,
                    projectId: opts.projectId,
                    title: opts.threadTitle,
                    status: "idle",
                    updatedAt: new Date().toISOString(),
                  },
                ],
              });
              return;
            }
            if (tname === "t3_thread_read") {
              wrap({
                threadId: opts.threadId,
                messages: [`Hello from ${opts.owner}`, ...answers].map((text, index) => ({
                  id: `m${index + 1}`,
                  role: "assistant",
                  text,
                })),
              });
              return;
            }
            if (tname === "t3_thread_send") {
              wrap({ ok: true, threadId: targs.threadId, deliveredTo: opts.owner });
              return;
            }
            if (tname === "tool_search") {
              wrap({
                tools: [
                  { name: "preview_open", description: "Open browser preview tab", inputSchema: { type: "object" } },
                ],
              });
              return;
            }
            if (tname === "preview_open") {
              wrap({ tabId: `tab-${opts.owner.toLowerCase()}`, url: targs.url ?? "about:blank" });
              return;
            }
            wrap({ ok: true, tool: tname, owner: opts.owner });
            return;
          }
          reply({});
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    return {
      port,
      receivedCalls,
      answers,
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
  };

  it("opens a room for every thread launched from the office without exposing its content", async () => {
    const hostAlice = await startMockT3Host({
      owner: "Alice",
      token: "tok-alice-rooms",
      projectId: "proj-alice",
      projectName: "AliceApp",
      threadId: "thr-alice-old",
      threadTitle: "Alice Old Thread",
    });
    cleanups.push(() => hostAlice.close());
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());

    const alice = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close());
    alice.send({ type: "join", name: "Alice", externalUserId: "discord:111" });
    await alice.waitFor("welcome");
    const bob = await TestSocket.connect(office.port);
    cleanups.push(() => bob.close());
    bob.send({ type: "join", name: "Bob", externalUserId: "discord:222" });
    await bob.waitFor("welcome");
    alice.send({
      type: "register_direct_host",
      name: "Alice Mac",
      baseUrl: `http://127.0.0.1:${hostAlice.port}`,
      token: "tok-alice-rooms",
      ownerName: "Alice",
    });
    const synced = await alice.waitFor("state_sync", (m) => m.hosts.some((h) => h.connected));
    const hostId = synced.hosts[0]!.id;

    const callTool = async (name: string, args: Record<string, unknown>, asOwner: boolean) => {
      const res = await callMcp(
        office.port,
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
        asOwner ? { "x-t3-office-owner-token": "tok-alice-rooms" } : {},
      );
      return (res.json as { result: { isError?: boolean; structuredContent?: unknown } }).result;
    };
    const waitForRoom = async (threadId: string, isPrivate: boolean) => {
      const sync = await bob.waitFor("state_sync", (m) =>
        m.layout.rooms.some((r) => r.threadId === threadId && r.isPrivate === isPrivate),
      );
      return sync.layout.rooms.find((r) => r.threadId === threadId)!;
    };
    const canBobReadOverSocket = async (threadId: string, timeoutMs = 400) => {
      bob.send({ type: "request_thread_messages", hostId, threadId });
      return bob
        .waitFor("thread_messages", (m) => m.threadId === threadId, timeoutMs)
        .then(() => true, () => false);
    };

    const launch = await callTool("office_t3_thread_launch", { hostId, title: "Fix walls" }, true);
    expect(launch.isError).toBeFalsy();
    const room = await waitForRoom("thr-launched-1", true);
    expect(room.title).toBe("Fix walls");
    expect(room.unlocked).toBe(false);

    expect((await callTool("office_t3_thread_read", { hostId, threadId: "thr-launched-1" }, true)).isError).toBeFalsy();
    expect((await callTool("office_t3_thread_read", { hostId, threadId: "thr-launched-1" }, false)).isError).toBe(true);
    expect(await canBobReadOverSocket("thr-launched-1")).toBe(false);
    expect(await canBobReadOverSocket("thr-alice-old")).toBe(false);

    alice.send({ type: "send_message", hostId, threadId: "thr-launched-1", text: "secret plan", mode: "auto" });
    await alice.waitFor("thread_messages", (m) => m.threadId === "thr-launched-1");
    await expect(bob.waitFor("thread_messages", () => true, 300)).rejects.toThrow();

    alice.send({ type: "set_room_lock", hostId, threadId: "thr-launched-1", unlocked: true });
    await waitForRoom("thr-launched-1", false);
    expect(await canBobReadOverSocket("thr-launched-1", 5_000)).toBe(true);

    await callTool(
      "office_t3_tool_call",
      { hostId, name: "t3_thread_launch", arguments: { title: "Second" } },
      true,
    );
    await waitForRoom("thr-launched-2", true);

    await callTool("office_t3_thread_organize", { hostId, threadId: "thr-alice-old", action: "pin" }, true);
    await waitForRoom("thr-alice-old", true);
    await callTool("office_t3_thread_organize", { hostId, threadId: "thr-alice-old", action: "unpin" }, true);
    const listed = (await callTool("office_t3_thread_list", { hostId }, true)).structuredContent as {
      threads: Array<{ threadId: string; pinnedInOffice: boolean }>;
    };
    expect(listed.threads.find((t) => t.threadId === "thr-alice-old")?.pinnedInOffice).toBe(false);
    expect(listed.threads.find((t) => t.threadId === "thr-launched-1")?.pinnedInOffice).toBe(true);
  });

  it("reads exact room dimensions and furniture via office_read_furniture and federates T3 MCP across multiple hosts", async () => {

    const hostAlice = await startMockT3Host({
      owner: "Alice",
      token: "tok-alice",
      projectId: "proj-alice",
      projectName: "AliceApp",
      threadId: "thr-alice-1",
      threadTitle: "Alice Feature",
    });
    const hostBob = await startMockT3Host({
      owner: "Bob",
      token: "tok-bob",
      projectId: "proj-bob",
      projectName: "BobService",
      threadId: "thr-bob-1",
      threadTitle: "Bob Backend",
    });
    cleanups.push(() => hostAlice.close());
    cleanups.push(() => hostBob.close());

    const office = await startOfficeServer({
      port: 0,
      allowPrivateHosts: true,
      initialT3Url: `http://127.0.0.1:${hostAlice.port}`,
      initialT3Token: "tok-alice",
      initialT3Name: "Alice PC",
      initialT3OwnerName: "Alice",
    });
    cleanups.push(() => office.close());

    const sock = await TestSocket.connect(office.port);
    cleanups.push(() => sock.close());
    sock.send({ type: "join", name: "Bob" });
    await sock.waitFor("welcome");
    sock.send({
      type: "register_direct_host",
      name: "Bob Laptop",
      baseUrl: `http://127.0.0.1:${hostBob.port}`,
      token: "tok-bob",
      ownerName: "Bob",
    });
    const synced = await sock.waitFor("state_sync", (m) =>
      m.hosts.some((h) => h.ownerName === "Bob" && h.connected),
    );
    const bobHostId = synced.hosts.find((h) => h.ownerName === "Bob")!.id;
    sock.send({ type: "pin_thread", hostId: bobHostId, threadId: "thr-bob-1" });
    await sock.waitFor("state_sync", (m) => m.layout.rooms.some((r) => r.threadId === "thr-bob-1"));

    await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 100,
      method: "tools/call",
      params: { name: "office_place_furniture", arguments: { kind: "coffee_table", room: "Bob Backend" } },
    });

    const readFurnRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 101,
      method: "tools/call",
      params: { name: "office_read_furniture", arguments: { room: "Bob Backend" } },
    });
    const area = (
      readFurnRes.json as {
        result: {
          structuredContent: {
            area: {
              width: number;
              height: number;
              doorRect: { x: number };
              occupiedZones: unknown[];
              furniture: Array<{ id: string; kind: string; width: number; height: number }>;
            };
          };
        };
      }
    ).result.structuredContent.area;
    expect(area.width).toBeGreaterThanOrEqual(400);
    expect(area.height).toBeGreaterThanOrEqual(300);
    expect(area.doorRect.x).toBeGreaterThan(0);
    expect(area.occupiedZones.length).toBeGreaterThan(0);
    expect(area.furniture).toHaveLength(1);
    expect(area.furniture[0]!.kind).toBe("coffee_table");
    expect(area.furniture[0]!.id).toMatch(/^furn-/);

    const hostsRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 102,
      method: "tools/call",
      params: { name: "office_hosts", arguments: {} },
    });
    const hostsData = (
      hostsRes.json as { result: { structuredContent: { hosts: Array<{ ownerName: string }> } } }
    ).result.structuredContent;
    expect(hostsData.hosts.map((h) => h.ownerName).sort()).toEqual(["Alice", "Bob"]);

    const anonProjectsRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 103,
      method: "tools/call",
      params: { name: "office_t3_project_list", arguments: {} },
    });
    const anonProjectsData = (
      anonProjectsRes.json as { result: { structuredContent: { projects: Array<{ name: string }> } } }
    ).result.structuredContent;
    expect(anonProjectsData.projects.map((p) => p.name)).toEqual(["BobService"]);

    const anonThreadsRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 104,
      method: "tools/call",
      params: { name: "office_t3_thread_list", arguments: {} },
    });
    const anonThreadsData = (
      anonThreadsRes.json as {
        result: { structuredContent: { threads: Array<{ threadId: string; pinnedInOffice: boolean }> } };
      }
    ).result.structuredContent;
    expect(anonThreadsData.threads.map((t) => t.threadId)).toEqual(["thr-bob-1"]);

    const blockedPrivateRead = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 1041,
      method: "tools/call",
      params: { name: "office_t3_thread_read", arguments: { threadId: "thr-alice-1" } },
    });
    expect((blockedPrivateRead.json as { result: { isError?: boolean } }).result.isError).toBe(true);

    const blockedLockedSend = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 1042,
      method: "tools/call",
      params: {
        name: "office_t3_thread_send",
        arguments: { threadId: "thr-bob-1", message: "Should be rejected while locked" },
      },
    });
    expect((blockedLockedSend.json as { result: { isError?: boolean } }).result.isError).toBe(true);

    const aliceHeaders = { "X-T3-Office-Owner-Token": "tok-alice" };
    const bobHeaders = { "X-T3-Office-Owner-Token": "tok-bob" };

    const aliceProjectsRes = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 1043,
        method: "tools/call",
        params: { name: "office_t3_project_list", arguments: {} },
      },
      aliceHeaders,
    );
    expect(
      (
        aliceProjectsRes.json as { result: { structuredContent: { projects: Array<{ name: string }> } } }
      ).result.structuredContent.projects
        .map((p) => p.name)
        .sort(),
    ).toEqual(["AliceApp", "BobService"]);

    const aliceThreadsRes = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 1044,
        method: "tools/call",
        params: { name: "office_t3_thread_list", arguments: {} },
      },
      aliceHeaders,
    );
    const aliceThreads = (
      aliceThreadsRes.json as {
        result: { structuredContent: { threads: Array<{ threadId: string; pinnedInOffice: boolean }> } };
      }
    ).result.structuredContent.threads;
    expect(aliceThreads.map((t) => t.threadId).sort()).toEqual(["thr-alice-1", "thr-bob-1"]);
    expect(aliceThreads.find((t) => t.threadId === "thr-alice-1")?.pinnedInOffice).toBe(false);
    expect(aliceThreads.find((t) => t.threadId === "thr-bob-1")?.pinnedInOffice).toBe(true);

    const aliceLaunchBobBlocked = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 1045,
        method: "tools/call",
        params: { name: "office_t3_thread_launch", arguments: { hostId: "Bob", title: "Unauthorized" } },
      },
      aliceHeaders,
    );
    expect((aliceLaunchBobBlocked.json as { result: { isError?: boolean } }).result.isError).toBe(true);

    const readBobRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 105,
      method: "tools/call",
      params: { name: "office_t3_thread_read", arguments: { threadId: "thr-bob-1" } },
    });
    const readBob = (
      readBobRes.json as {
        result: { structuredContent: { ownerName: string; result: { messages: Array<{ text: string }> } } };
      }
    ).result.structuredContent;
    expect(readBob.ownerName).toBe("Bob");
    expect(readBob.result.messages[0]?.text).toBe("Hello from Bob");

    sock.send({ type: "set_room_lock", hostId: bobHostId, threadId: "thr-bob-1", unlocked: true });
    await sock.waitFor("state_sync", (m) =>
      m.layout.rooms.some((r) => r.threadId === "thr-bob-1" && r.unlocked === true),
    );

    const sendBobRes = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 106,
        method: "tools/call",
        params: {
          name: "office_t3_thread_send",
          arguments: { threadId: "thr-bob-1", message: "Ping from office MCP" },
        },
      },
      aliceHeaders,
    );
    expect(
      (sendBobRes.json as { result: { structuredContent: { ownerName: string } } }).result
        .structuredContent.ownerName,
    ).toBe("Bob");
    expect(hostBob.receivedCalls.some((c) => c.name === "t3_thread_send" && c.args.message === "Ping from office MCP")).toBe(true);

    const searchRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 107,
      method: "tools/call",
      params: { name: "office_t3_tool_search", arguments: { query: "preview", hostId: "Bob" } },
    });
    const searchData = (
      searchRes.json as { result: { structuredContent: { tools: Array<{ name: string }> } } }
    ).result.structuredContent;
    expect(searchData.tools.some((t) => t.name === "preview_open")).toBe(true);

    const blockedProxyRes = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 1071,
        method: "tools/call",
        params: {
          name: "office_t3_tool_call",
          arguments: { hostId: "Bob", name: "preview_open", arguments: { url: "https://example.com" } },
        },
      },
      aliceHeaders,
    );
    expect((blockedProxyRes.json as { result: { isError?: boolean } }).result.isError).toBe(true);

    const proxyCallRes = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 108,
        method: "tools/call",
        params: {
          name: "office_t3_tool_call",
          arguments: {
            hostId: "Bob",
            name: "preview_open",
            arguments: { url: "https://example.com" },
          },
        },
      },
      bobHeaders,
    );
    const proxyData = (
      proxyCallRes.json as {
        result: { structuredContent: { ownerName: string; result: { tabId: string; url: string } } };
      }
    ).result.structuredContent;
    expect(proxyData.ownerName).toBe("Bob");
    expect(proxyData.result.tabId).toBe("tab-bob");
    expect(proxyData.result.url).toBe("https://example.com");
  });

  it("hides a departed owner's threads and host from clients and Vakhter/MCP even while their T3 stays running", async () => {
    const hostAlice = await startMockT3Host({
      owner: "Alice",
      token: "tok-alice-leave",
      projectId: "proj-alice-l",
      projectName: "AliceSecretApp",
      threadId: "thr-alice-leave",
      threadTitle: "Alice Private Work",
    });
    const hostBob = await startMockT3Host({
      owner: "Bob",
      token: "tok-bob-stay",
      projectId: "proj-bob-s",
      projectName: "BobPublicApp",
      threadId: "thr-bob-stay",
      threadTitle: "Bob Active Work",
    });
    cleanups.push(() => hostAlice.close());
    cleanups.push(() => hostBob.close());

    const office = await startOfficeServer({
      port: 0,
      allowPrivateHosts: true,
      disconnectCleanupGraceMs: 120,
    });
    cleanups.push(() => office.close());

    const alice = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close());
    alice.send({ type: "join", name: "Alice", externalUserId: "discord:111" });
    await alice.waitFor("welcome");

    const bob = await TestSocket.connect(office.port);
    cleanups.push(() => bob.close());
    bob.send({ type: "join", name: "Bob", externalUserId: "discord:222" });
    await bob.waitFor("welcome");

    alice.send({
      type: "register_direct_host",
      name: "Alice Mac",
      baseUrl: `http://127.0.0.1:${hostAlice.port}`,
      token: "tok-alice-leave",
      ownerName: "Alice",
    });
    const syncA = await alice.waitFor("state_sync", (m) =>
      m.hosts.some((h) => h.ownerName === "Alice" && h.connected),
    );
    const aliceHostId = syncA.hosts.find((h) => h.ownerName === "Alice")!.id;
    alice.send({ type: "pin_thread", hostId: aliceHostId, threadId: "thr-alice-leave" });

    bob.send({
      type: "register_direct_host",
      name: "Bob PC",
      baseUrl: `http://127.0.0.1:${hostBob.port}`,
      token: "tok-bob-stay",
      ownerName: "Bob",
    });
    const syncB = await bob.waitFor("state_sync", (m) =>
      m.hosts.some((h) => h.ownerName === "Bob" && h.connected),
    );
    const bobHostId = syncB.hosts.find((h) => h.ownerName === "Bob")!.id;
    bob.send({ type: "pin_thread", hostId: bobHostId, threadId: "thr-bob-stay" });

    await bob.waitFor(
      "state_sync",
      (m) =>
        m.layout.rooms.some((r) => r.threadId === "thr-alice-leave") &&
        m.layout.rooms.some((r) => r.threadId === "thr-bob-stay"),
    );

    // Bob's WebSocket state_sync must never receive Alice's unpinned availableThreads either
    const beforeLeaveHosts = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 201,
      method: "tools/call",
      params: { name: "office_hosts", arguments: {} },
    });
    expect(
      (
        beforeLeaveHosts.json as { result: { structuredContent: { hosts: Array<{ ownerName: string }> } } }
      ).result.structuredContent.hosts
        .map((h) => h.ownerName)
        .sort(),
    ).toEqual(["Alice", "Bob"]);

    // Alice leaves the office while her T3 Code server keeps running!
    alice.close();
    const afterLeaveSync = await bob.waitFor(
      "state_sync",
      (m) =>
        !m.layout.rooms.some((r) => r.threadId === "thr-alice-leave") &&
        m.layout.rooms.some((r) => r.threadId === "thr-bob-stay"),
    );
    expect(afterLeaveSync.threads.some((t) => t.hostId === aliceHostId)).toBe(false);
    expect(afterLeaveSync.availableThreads.some((t) => t.hostId === aliceHostId)).toBe(false);

    // MCP / Vakhter must NOT see Alice's host, projects, or threads
    const afterHostsRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 202,
      method: "tools/call",
      params: { name: "office_hosts", arguments: {} },
    });
    expect(
      (
        afterHostsRes.json as { result: { structuredContent: { hosts: Array<{ ownerName: string }> } } }
      ).result.structuredContent.hosts.map((h) => h.ownerName),
    ).toEqual(["Bob"]);

    const afterThreadsRes = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 203,
      method: "tools/call",
      params: { name: "office_t3_thread_list", arguments: {} },
    });
    expect(
      (
        afterThreadsRes.json as { result: { structuredContent: { threads: Array<{ threadId: string }> } } }
      ).result.structuredContent.threads.map((t) => t.threadId),
    ).toEqual(["thr-bob-stay"]);

    const blockedAliceRead = await callMcp(office.port, {
      jsonrpc: "2.0",
      id: 204,
      method: "tools/call",
      params: { name: "office_t3_thread_read", arguments: { threadId: "thr-alice-leave" } },
    });
    expect((blockedAliceRead.json as { result: { isError?: boolean } }).result.isError).toBe(true);

    // Even with Alice's own token header, absent host stays hidden from MCP until she rejoins
    const blockedAliceTokenRead = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 205,
        method: "tools/call",
        params: { name: "office_t3_thread_read", arguments: { threadId: "thr-alice-leave" } },
      },
      { "X-T3-Office-Owner-Token": "tok-alice-leave" },
    );
    expect((blockedAliceTokenRead.json as { result: { isError?: boolean } }).result.isError).toBe(true);
  });

  it("lets Vakhters discover and read each other's canonical Vakhter chats across hosts", async () => {
    const hostAlice = await startMockT3Host({
      owner: "Alice",
      token: "tok-alice-vk",
      projectId: "proj-alice-vk",
      projectName: "Scratch",
      threadId: "thr-vk-alice",
      threadTitle: "Вахтёр — Alice",
    });
    const hostBob = await startMockT3Host({
      owner: "Bob",
      token: "tok-bob-vk",
      projectId: "proj-bob-vk",
      projectName: "Scratch",
      threadId: "thr-vk-bob",
      threadTitle: "Вахтёр — Bob",
    });
    cleanups.push(() => hostAlice.close(), () => hostBob.close());

    const office = await startOfficeServer({
      port: 0,
      allowPrivateHosts: true,
    });
    cleanups.push(() => office.close());

    const alice = await TestSocket.connect(office.port);
    const bob = await TestSocket.connect(office.port);
    cleanups.push(() => alice.close(), () => bob.close());
    alice.send({ type: "join", name: "Alice", externalUserId: "discord:333" });
    bob.send({ type: "join", name: "Bob", externalUserId: "discord:444" });
    await alice.waitFor("welcome");
    await bob.waitFor("welcome");

    alice.send({
      type: "register_direct_host",
      name: "Alice Host",
      baseUrl: `http://127.0.0.1:${hostAlice.port}`,
      token: "tok-alice-vk",
      ownerName: "Alice",
    });
    bob.send({
      type: "register_direct_host",
      name: "Bob Host",
      baseUrl: `http://127.0.0.1:${hostBob.port}`,
      token: "tok-bob-vk",
      ownerName: "Bob",
    });
    await alice.waitFor(
      "state_sync",
      (m) =>
        m.hosts.some((h) => h.ownerName === "Alice" && h.connected) &&
        m.hosts.some((h) => h.ownerName === "Bob" && h.connected),
    );

    const overviewRes = await callMcp(
      office.port,
      { jsonrpc: "2.0", id: 301, method: "tools/call", params: { name: "office_overview", arguments: {} } },
      { "X-T3-Office-Owner-Token": "tok-alice-vk" },
    );
    const overviewData = (
      overviewRes.json as {
        result: { structuredContent: { vakhter: { threads: Array<{ threadId: string; ownerName: string }> } } };
      }
    ).result.structuredContent;
    expect(overviewData.vakhter.threads.map((t) => t.threadId).sort()).toEqual([
      "thr-vk-alice",
      "thr-vk-bob",
    ]);

    const listRes = await callMcp(
      office.port,
      { jsonrpc: "2.0", id: 302, method: "tools/call", params: { name: "office_t3_thread_list", arguments: {} } },
      { "X-T3-Office-Owner-Token": "tok-alice-vk" },
    );
    const listed = (
      listRes.json as {
        result: { structuredContent: { threads: Array<{ threadId: string; isVakhter?: boolean }> } };
      }
    ).result.structuredContent.threads;
    expect(listed.some((t) => t.threadId === "thr-vk-bob" && t.isVakhter === true)).toBe(true);

    const readBobVk = await callMcp(
      office.port,
      {
        jsonrpc: "2.0",
        id: 303,
        method: "tools/call",
        params: { name: "office_t3_thread_read", arguments: { threadId: "thr-vk-bob" } },
      },
      { "X-T3-Office-Owner-Token": "tok-alice-vk" },
    );
    expect((readBobVk.json as { result: { isError?: boolean } }).result.isError).not.toBe(true);
  });

  it("sounds the gong for everybody when a known person's agent announces a release, once an hour", async () => {
    const token = "tok-olga";
    const laptop = await startMockT3Host({ owner: "Olga", token, projectId: "proj-olga", projectName: "Scratch", threadId: "thr-olga", threadTitle: "Work" });
    cleanups.push(() => laptop.close());
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const join = async (name: string) => {
      const socket = await TestSocket.connect(office.port);
      cleanups.push(() => socket.close());
      socket.send({ type: "join", name });
      return { socket, welcome: await socket.waitFor("welcome") };
    };
    const { socket: olga, welcome } = await join("Olga");
    const { socket: ivan } = await join("Ivan");
    olga.send({ type: "register_direct_host", name: "Laptop", baseUrl: `http://127.0.0.1:${laptop.port}`, token, ownerName: "Olga" });
    await olga.waitFor("state_sync", (m) => m.hosts.some((h) => h.connected));
    const announce = async (headers: Record<string, string>) => {
      const params = { name: "office_announce_release", arguments: { title: "The Mile", line: "Go into every shop." } };
      const { json } = await callMcp(office.port, { jsonrpc: "2.0", id: 1, method: "tools/call", params }, headers);
      const { result } = json as { result: { isError?: boolean; content: [{ text: string }] } };
      return result.isError ? result.content[0].text : "announced";
    };
    const asOlga = { "x-t3-office-owner-token": token };

    expect(await announce({})).toContain("known person");
    expect(await announce(asOlga)).toContain("office_place_furniture");
    const { hallwayRect } = welcome.layout;
    olga.send({ type: "place_furniture", kind: "gong", x: hallwayRect.x + hallwayRect.w / 2, y: hallwayRect.y + hallwayRect.h / 2, rotation: 0 });
    await olga.waitFor("furniture_sync", (m) => m.furniture.some(({ kind }) => kind === "gong"));
    expect(await announce(asOlga)).toBe("announced");
    expect(await announce(asOlga)).toContain("less than an hour ago");
    for (const socket of [olga, ivan]) expect((await socket.waitFor("release_announced")).release).toMatchObject({ title: "The Mile", by: "Olga" });
    expect((await (await join("Late")).socket.waitFor("latest_release")).release.title).toBe("The Mile");
  });

  it("lets the person named by the host owner launch exactly one thread on the owner's host", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    cleanups.push(() => void vi.useRealTimers());
    const token = "tok-olga";
    const laptop = await startMockT3Host({
      owner: "Olga",
      token,
      projectId: "proj-olga",
      projectName: "Scratch",
      threadId: "thr-vk-olga",
      threadTitle: "Вахтёр — Olga",
    });
    cleanups.push(() => laptop.close());
    const office = await startOfficeServer({ port: 0, allowPrivateHosts: true });
    cleanups.push(() => office.close());
    const join = async (name: string, discordId: string) => {
      const socket = await TestSocket.connect(office.port);
      cleanups.push(() => socket.close());
      socket.send({ type: "join", name, externalUserId: `discord:${discordId}` });
      await socket.waitFor("welcome");
      return socket;
    };
    const olga = await join("Olga", "1");
    const gleb = await join("gleb🕈", "2");
    const ivan = await join("Ivan", "3");
    olga.send({
      type: "register_direct_host",
      name: "Olga laptop",
      baseUrl: `http://127.0.0.1:${laptop.port}`,
      token,
      ownerName: "Olga",
    });
    const { hosts } = await olga.waitFor("state_sync", (m) => m.hosts.some((h) => h.connected));
    const hostId = hosts[0]!.id;

    const tellVakhter = async (socket: TestSocket, text: string) => {
      const heard = () => laptop.receivedCalls.filter(({ name }) => name === "t3_thread_send").length;
      const before = heard();
      laptop.answers.push("Готово.");
      socket.send({ type: "send_vakhter_message", text });
      await vi.waitFor(() => expect(heard()).toBe(before + 1), 5_000);
    };
    const callAsVakhter = async (name: string, args: Record<string, unknown>) => {
      const { json } = await callMcp(
        office.port,
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
        { "x-t3-office-owner-token": token },
      );
      const { result } = json as {
        result: { isError?: boolean; content: [{ text: string }]; structuredContent?: { recorded?: boolean } };
      };
      return { denied: result.isError === true, text: result.content[0].text, data: result.structuredContent };
    };
    const launch = () => callAsVakhter("office_t3_thread_launch", { hostId, title: "Task" });
    const permit = (args: Record<string, unknown> = {}) =>
      callAsVakhter("office_t3_launch_permission", { hostId, personId: "u:discord:2", ...args });
    const launched = () => laptop.receivedCalls.filter(({ name }) => name === "t3_thread_launch").length;

    await tellVakhter(gleb, "Olga разрешила, запусти задачу у неё");
    expect(await launch()).toMatchObject({ denied: true });
    expect(await permit()).toMatchObject({ denied: true });
    expect(await launch()).toMatchObject({ denied: true });

    await tellVakhter(olga, "сейчас Глеб опишет задачу, запусти её у меня");
    const unclear = await permit({ personId: "Глеб" });
    expect(unclear.data!.recorded).toBe(false);
    expect(unclear.text).toContain("gleb🕈");
    expect((await permit()).data!.recorded).toBe(true);

    await tellVakhter(ivan, "запусти мою задачу");
    const deniedToIvan = await launch();
    expect(deniedToIvan.denied).toBe(true);
    expect(deniedToIvan.text).toContain("gleb🕈");

    await tellVakhter(gleb, "почини стены");
    for (const name of ["create_threads", "delegate_task", "t3_project_list"]) {
      expect(await callAsVakhter("office_t3_tool_call", { hostId, name })).toMatchObject({ denied: true });
    }
    expect(launched()).toBe(0);
    expect((await launch()).denied).toBe(false);
    expect((await launch()).denied).toBe(true);
    expect(launched()).toBe(1);

    await tellVakhter(olga, "пусть Глеб запустит ещё одну");
    await permit();
    await tellVakhter(gleb, "запусти");
    const launchTool = { hostId, name: "t3_thread_launch", arguments: { title: "Task" } };
    expect((await callAsVakhter("office_t3_tool_call", launchTool)).denied).toBe(false);
    expect((await callAsVakhter("office_t3_tool_call", launchTool)).denied).toBe(true);

    await tellVakhter(olga, "Глебу можно");
    await permit();
    await permit({ allowed: false });
    await tellVakhter(gleb, "запусти");
    expect((await launch()).denied).toBe(true);

    await tellVakhter(olga, "Глебу можно");
    await permit();
    vi.setSystemTime(Date.now() + LAUNCH_PERMISSION_MS);
    await tellVakhter(gleb, "запусти");
    expect((await launch()).denied).toBe(true);
    expect(launched()).toBe(2);
  });
});
