import type { FurnitureKind, PlacedFurniture } from "@t3-office/protocol";

export type GamePhase = "idle" | "lobby" | "playing" | "ended";

export interface TrackedTableSlot {
  readonly index: number;
  readonly kind: "empty" | "human" | "bot";
  readonly id: string;
  readonly name: string;
  readonly ready: boolean;
}

export interface TrackedChessPiece {
  readonly color: "w" | "b";
  readonly type: "K" | "Q" | "R" | "N" | "P";
}

export interface TrackedChessState {
  readonly board: readonly (TrackedChessPiece | null)[];
  readonly turn: "w" | "b";
  readonly whiteCaptures: number;
  readonly blackCaptures: number;
  readonly lastMove: { readonly from: string; readonly to: string } | null;
  readonly moves: readonly string[];
}

export interface TrackedPingPongState {
  readonly scores: readonly [number, number];
  readonly rally: number;
}

export interface TrackedDuelReaction {
  readonly seatIndex: number;
  readonly ms: number;
  readonly falseStart: boolean;
}

export interface TrackedDuelState {
  readonly round: number;
  readonly wins: readonly [number, number, number];
  readonly lastWinnerSeat: number | null;
  readonly reactions: readonly TrackedDuelReaction[];
}

export interface TrackedMemoryProgress {
  readonly step: number;
  readonly done: boolean;
  readonly fault: boolean;
}

export interface TrackedMemoryState {
  readonly round: number;
  readonly scores: readonly [number, number, number];
  readonly patternLength: number;
  readonly lastWinnerSeat: number | null;
  readonly progress: Readonly<Record<number, TrackedMemoryProgress>>;
}

export interface TrackedLiveScore {
  readonly actorId: string;
  readonly actorName: string;
  readonly score: number;
  readonly wave?: number;
  readonly combo?: number;
  readonly updatedAt: number;
}

export interface TrackedSlotSpin {
  readonly actorName: string;
  readonly reels: readonly string[];
  readonly outcome: string;
  readonly label: string;
  readonly timestamp: number;
}

export interface TrackedGameResult {
  readonly actorName: string;
  readonly score: number;
  readonly won: boolean;
  readonly summary: string;
  readonly timestamp: number;
}

export interface TrackedGameState {
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly phase: GamePhase;
  readonly matchId: number;
  readonly hostActorId: string | null;
  readonly subGame: string | null;
  readonly slots: readonly TrackedTableSlot[];
  readonly chess: TrackedChessState | null;
  readonly pingPong: TrackedPingPongState | null;
  readonly duel: TrackedDuelState | null;
  readonly memory: TrackedMemoryState | null;
  readonly liveScores: Readonly<Record<string, TrackedLiveScore>>;
  readonly lastSpin: TrackedSlotSpin | null;
  readonly lastResult: TrackedGameResult | null;
  readonly highScore: { readonly score: number; readonly holder: string } | null;
  readonly startedAt: number | null;
  readonly updatedAt: number;
}

export interface OfficeActivityEntry {
  readonly id: number;
  readonly timestamp: number;
  readonly kind: string;
  readonly actorName: string | null;
  readonly summary: string;
  readonly furnitureId: string | null;
  readonly zoneId: string | null;
}

export const GAME_FURNITURE_KINDS: ReadonlySet<FurnitureKind> = new Set([
  "chess_table",
  "ping_pong",
  "arcade",
  "synth_station",
  "slot_machine",
  "sofa",
  "meeting_table",
]);

const CHESS_SIZE = 6;
const CHESS_FILES = ["a", "b", "c", "d", "e", "f"] as const;
const MAX_ACTIVITY_ENTRIES = 60;
const MAX_CHESS_MOVE_HISTORY = 120;

export function chessIndexToSquare(idx: number): string {
  if (!Number.isInteger(idx) || idx < 0 || idx >= CHESS_SIZE * CHESS_SIZE) {
    return "?";
  }
  const row = Math.floor(idx / CHESS_SIZE);
  const col = idx % CHESS_SIZE;
  return `${CHESS_FILES[col] ?? "?"}${CHESS_SIZE - row}`;
}

export function createInitialChessBoard(): (TrackedChessPiece | null)[] {
  const backRank: readonly ("R" | "N" | "Q" | "K")[] = ["R", "N", "Q", "K", "N", "R"];
  const cells: (TrackedChessPiece | null)[] = Array.from(
    { length: CHESS_SIZE * CHESS_SIZE },
    () => null,
  );
  for (let col = 0; col < CHESS_SIZE; col += 1) {
    const type = backRank[col]!;
    cells[col] = { color: "b", type };
    cells[CHESS_SIZE + col] = { color: "b", type: "P" };
    cells[4 * CHESS_SIZE + col] = { color: "w", type: "P" };
    cells[5 * CHESS_SIZE + col] = { color: "w", type };
  }
  return cells;
}

export function formatChessBoardAscii(board: readonly (TrackedChessPiece | null)[]): string {
  const lines: string[] = ["   a  b  c  d  e  f"];
  for (let row = 0; row < CHESS_SIZE; row += 1) {
    const rank = CHESS_SIZE - row;
    const cells: string[] = [];
    for (let col = 0; col < CHESS_SIZE; col += 1) {
      const piece = board[row * CHESS_SIZE + col] ?? null;
      cells.push(piece ? `${piece.color}${piece.type}` : "..");
    }
    lines.push(`${rank}  ${cells.join(" ")}`);
  }
  return lines.join("\n");
}

function defaultSeatCount(kind: FurnitureKind): number {
  if (kind === "sofa" || kind === "meeting_table") return 3;
  if (kind === "chess_table" || kind === "ping_pong") return 2;
  return 1;
}

function createEmptySlots(count: number): TrackedTableSlot[] {
  return Array.from({ length: count }, (_, index) => ({
    index,
    kind: "empty" as const,
    id: "",
    name: "",
    ready: false,
  }));
}

function readString(obj: Record<string, unknown>, key: string): string | null {
  const value = obj[key];
  return typeof value === "string" ? value : null;
}

function readNumber(obj: Record<string, unknown>, key: string): number | null {
  const value = obj[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readBoolean(obj: Record<string, unknown>, key: string): boolean | null {
  const value = obj[key];
  return typeof value === "boolean" ? value : null;
}

function readRecord(obj: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const value = obj[key];
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readNumberTriple(
  obj: Record<string, unknown>,
  key: string,
): [number, number, number] | null {
  const raw = obj[key];
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const a = typeof raw[0] === "number" && Number.isFinite(raw[0]) ? Math.trunc(raw[0]) : 0;
  const b = typeof raw[1] === "number" && Number.isFinite(raw[1]) ? Math.trunc(raw[1]) : 0;
  const c = typeof raw[2] === "number" && Number.isFinite(raw[2]) ? Math.trunc(raw[2]) : 0;
  return [a, b, c];
}

function parseSlots(raw: unknown, fallbackCount: number): TrackedTableSlot[] | null {
  if (!Array.isArray(raw)) return null;
  const count = Math.max(fallbackCount, raw.length);
  const out = createEmptySlots(count);
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const idx = readNumber(rec, "index") ?? i;
    if (idx < 0 || idx >= out.length) continue;
    const kindRaw = readString(rec, "kind");
    const kind = kindRaw === "human" || kindRaw === "bot" ? kindRaw : "empty";
    out[idx] = {
      index: idx,
      kind,
      id: readString(rec, "id") ?? "",
      name: readString(rec, "name") ?? (kind === "bot" ? "Bot" : ""),
      ready: readBoolean(rec, "ready") ?? false,
    };
  }
  return out;
}

function parseSerializedChessBoard(raw: unknown): (TrackedChessPiece | null)[] | null {
  if (!Array.isArray(raw) || raw.length !== CHESS_SIZE * CHESS_SIZE) return null;
  return raw.map((cell) => {
    if (typeof cell !== "string" || cell.length < 2) return null;
    const color = cell[0];
    const type = cell[1];
    if (
      (color === "w" || color === "b") &&
      (type === "K" || type === "Q" || type === "R" || type === "N" || type === "P")
    ) {
      return { color, type };
    }
    return null;
  });
}

function createInitialChessState(): TrackedChessState {
  return {
    board: createInitialChessBoard(),
    turn: "w",
    whiteCaptures: 0,
    blackCaptures: 0,
    lastMove: null,
    moves: [],
  };
}

export class OfficeActivityTracker {
  readonly #games = new Map<string, TrackedGameState>();
  readonly #activity: OfficeActivityEntry[] = [];
  #nextActivityId = 1;

  recordActivity(params: {
    readonly kind: string;
    readonly actorName?: string | null;
    readonly summary: string;
    readonly furnitureId?: string | null;
    readonly zoneId?: string | null;
    readonly timestamp?: number;
  }): void {
    const entry: OfficeActivityEntry = {
      id: this.#nextActivityId++,
      timestamp: params.timestamp ?? Date.now(),
      kind: params.kind,
      actorName: params.actorName ?? null,
      summary: params.summary,
      furnitureId: params.furnitureId ?? null,
      zoneId: params.zoneId ?? null,
    };
    this.#activity.push(entry);
    if (this.#activity.length > MAX_ACTIVITY_ENTRIES) {
      this.#activity.splice(0, this.#activity.length - MAX_ACTIVITY_ENTRIES);
    }
  }

  getRecentActivity(limit = 25): readonly OfficeActivityEntry[] {
    const safeLimit = Math.max(1, Math.min(MAX_ACTIVITY_ENTRIES, Math.trunc(limit)));
    return this.#activity.slice(-safeLimit).reverse();
  }

  removeFurniture(furnitureId: string): void {
    this.#games.delete(furnitureId);
  }

  #ensureGame(item: PlacedFurniture, now: number): TrackedGameState {
    const existing = this.#games.get(item.id);
    if (existing) return existing;
    const fresh: TrackedGameState = {
      furnitureId: item.id,
      kind: item.kind,
      phase: "idle",
      matchId: 0,
      hostActorId: null,
      subGame: item.kind === "sofa" || item.kind === "meeting_table" ? "duel" : null,
      slots: createEmptySlots(defaultSeatCount(item.kind)),
      chess: item.kind === "chess_table" ? createInitialChessState() : null,
      pingPong: item.kind === "ping_pong" ? { scores: [0, 0], rally: 0 } : null,
      duel: null,
      memory: null,
      liveScores: {},
      lastSpin: null,
      lastResult: null,
      highScore: null,
      startedAt: null,
      updatedAt: now,
    };
    this.#games.set(item.id, fresh);
    return fresh;
  }

  recordSlotSpin(
    item: PlacedFurniture,
    actorName: string,
    reels: readonly string[],
    outcome: string,
    label: string,
    timestamp: number,
  ): void {
    const cur = this.#ensureGame(item, timestamp);
    this.#games.set(item.id, {
      ...cur,
      lastSpin: { actorName, reels: [...reels], outcome, label, timestamp },
      updatedAt: timestamp,
    });
    this.recordActivity({
      kind: "slot_machine",
      actorName,
      summary: `${actorName} spun slots: ${label}`,
      furnitureId: item.id,
      timestamp,
    });
  }

  recordGameResult(
    item: PlacedFurniture,
    actorName: string,
    score: number,
    won: boolean,
    summary: string,
    highScore: { readonly score: number; readonly holder: string } | null,
    timestamp: number,
  ): void {
    const cur = this.#ensureGame(item, timestamp);
    const nextPhase: GamePhase =
      cur.phase === "playing" ? "ended" : cur.phase;
    this.#games.set(item.id, {
      ...cur,
      phase: nextPhase,
      lastResult: { actorName, score, won, summary, timestamp },
      highScore: highScore ?? cur.highScore,
      updatedAt: timestamp,
    });
    this.recordActivity({
      kind: "game_result",
      actorName,
      summary: `${actorName} finished ${item.kind}: ${summary}`,
      furnitureId: item.id,
      timestamp,
    });
  }

  recordMinigameEvent(
    item: PlacedFurniture,
    actorId: string,
    actorName: string,
    payload: Record<string, unknown>,
    timestamp: number,
  ): void {
    const cur = this.#ensureGame(item, timestamp);
    const type = readString(payload, "type");
    if (!type) return;

    const seatCount = defaultSeatCount(item.kind);
    let next: TrackedGameState = { ...cur, updatedAt: timestamp };

    if (type === "party_select") {
      const subGame = readString(payload, "subGame");
      if (subGame) {
        next = { ...next, subGame };
      }
      this.#games.set(item.id, next);
      return;
    }

    if (type === "slot_action") {
      const action = readString(payload, "action");
      const seatIndex = readNumber(payload, "seatIndex");
      const targetActorId = readString(payload, "actorId") ?? actorId;
      const targetActorName = readString(payload, "actorName") ?? actorName;
      const slots = next.slots.map((s) => ({ ...s }));
      if (seatIndex !== null && seatIndex >= 0 && seatIndex < slots.length) {
        if (action === "take") {
          for (let i = 0; i < slots.length; i += 1) {
            if (slots[i]!.kind === "human" && slots[i]!.id === targetActorId) {
              slots[i] = { index: i, kind: "empty", id: "", name: "", ready: false };
            }
          }
          slots[seatIndex] = {
            index: seatIndex,
            kind: "human",
            id: targetActorId,
            name: targetActorName,
            ready: true,
          };
        } else if (action === "leave" || action === "remove_bot" || action === "kick") {
          slots[seatIndex] = { index: seatIndex, kind: "empty", id: "", name: "", ready: false };
        } else if (action === "add_bot") {
          const botName = readString(payload, "botName") ?? `Bot ${seatIndex + 1}`;
          slots[seatIndex] = {
            index: seatIndex,
            kind: "bot",
            id: `bot-${seatIndex}`,
            name: botName,
            ready: true,
          };
        } else if (action === "toggle_ready") {
          const existing = slots[seatIndex]!;
          slots[seatIndex] = { ...existing, ready: !existing.ready };
        }
      }
      const anyFilled = slots.some((s) => s.kind !== "empty");
      next = {
        ...next,
        slots,
        phase: next.phase === "playing" ? "playing" : anyFilled ? "lobby" : "idle",
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "slot_sync") {
      const parsedSlots = parseSlots(payload.slots, seatCount);
      const rawPhase = readString(payload, "phase");
      const phase: GamePhase =
        rawPhase === "playing" || rawPhase === "lobby" || rawPhase === "ended"
          ? rawPhase
          : next.phase;
      const subGame = readString(payload, "subGame") ?? next.subGame;
      const matchId = readNumber(payload, "matchId") ?? next.matchId;
      const hostActorId = readString(payload, "hostActorId") ?? next.hostActorId;
      next = {
        ...next,
        phase,
        matchId,
        hostActorId,
        subGame,
        slots: parsedSlots ?? next.slots,
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "match_lobby") {
      const parsedSlots = parseSlots(payload.slots, seatCount);
      const slots = parsedSlots ?? next.slots;
      const anyFilled = slots.some((s) => s.kind !== "empty");
      next = {
        ...next,
        phase: anyFilled ? "lobby" : "idle",
        slots,
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "match_start") {
      const parsedSlots = parseSlots(payload.slots, seatCount) ?? next.slots;
      const matchId = readNumber(payload, "matchId") ?? next.matchId + 1;
      const hostActorId = readString(payload, "hostActorId") ?? actorId;
      const subGame = readString(payload, "subGame") ?? next.subGame;
      next = {
        ...next,
        phase: "playing",
        matchId,
        hostActorId,
        subGame,
        slots: parsedSlots,
        startedAt: timestamp,
        chess: item.kind === "chess_table" ? createInitialChessState() : next.chess,
        pingPong: item.kind === "ping_pong" ? { scores: [0, 0], rally: 0 } : next.pingPong,
        duel:
          (item.kind === "sofa" || item.kind === "meeting_table") && subGame !== "memory"
            ? { round: 1, wins: [0, 0, 0], lastWinnerSeat: null, reactions: [] }
            : null,
        memory:
          (item.kind === "sofa" || item.kind === "meeting_table") && subGame === "memory"
            ? { round: 1, scores: [0, 0, 0], patternLength: 0, lastWinnerSeat: null, progress: {} }
            : null,
      };
      this.#games.set(item.id, next);
      const playerNames = parsedSlots
        .filter((s) => s.kind !== "empty")
        .map((s) => (s.kind === "bot" ? `${s.name} (bot)` : s.name));
      this.recordActivity({
        kind: "game_start",
        actorName,
        summary: `Match started on ${item.kind}${subGame ? ` (${subGame})` : ""}: ${playerNames.join(" vs ") || actorName}`,
        furnitureId: item.id,
        timestamp,
      });
      return;
    }

    if (type === "spectate_sync") {
      const parsedSlots = parseSlots(payload.slots, seatCount) ?? next.slots;
      const matchId = readNumber(payload, "matchId") ?? next.matchId;
      const hostActorId = readString(payload, "hostActorId") ?? next.hostActorId;
      const subGame = readString(payload, "subGame") ?? next.subGame;
      const stateObj = readRecord(payload, "state");
      let chess = next.chess;
      let pingPong = next.pingPong;
      let duel = next.duel;
      let memory = next.memory;

      if (item.kind === "chess_table" && stateObj) {
        const parsedBoard = parseSerializedChessBoard(stateObj.board);
        const turn = readString(stateObj, "turn") === "b" ? "b" : "w";
        const lastFrom = readNumber(stateObj, "lastFrom") ?? -1;
        const lastTo = readNumber(stateObj, "lastTo") ?? -1;
        const wc = readNumber(stateObj, "whiteCaptures") ?? chess?.whiteCaptures ?? 0;
        const bc = readNumber(stateObj, "blackCaptures") ?? chess?.blackCaptures ?? 0;
        chess = {
          board: parsedBoard ?? chess?.board ?? createInitialChessBoard(),
          turn,
          whiteCaptures: Math.trunc(wc),
          blackCaptures: Math.trunc(bc),
          lastMove:
            lastFrom >= 0 && lastTo >= 0
              ? { from: chessIndexToSquare(Math.trunc(lastFrom)), to: chessIndexToSquare(Math.trunc(lastTo)) }
              : chess?.lastMove ?? null,
          moves: chess?.moves ?? [],
        };
      } else if (item.kind === "ping_pong" && stateObj) {
        const s0 = readNumber(stateObj, "s0") ?? pingPong?.scores[0] ?? 0;
        const s1 = readNumber(stateObj, "s1") ?? pingPong?.scores[1] ?? 0;
        const rally = readNumber(stateObj, "rally") ?? pingPong?.rally ?? 0;
        pingPong = { scores: [Math.trunc(s0), Math.trunc(s1)], rally: Math.trunc(rally) };
      } else if ((item.kind === "sofa" || item.kind === "meeting_table") && stateObj) {
        const wins = readNumberTriple(stateObj, "wins");
        const scores = readNumberTriple(stateObj, "scores");
        const round = readNumber(stateObj, "round") ?? 1;
        if (subGame === "memory" && scores) {
          const pattern = Array.isArray(stateObj.pattern) ? stateObj.pattern.length : 0;
          memory = {
            round: Math.trunc(round),
            scores,
            patternLength: pattern,
            lastWinnerSeat: memory?.lastWinnerSeat ?? null,
            progress: memory?.progress ?? {},
          };
        } else if (wins) {
          duel = {
            round: Math.trunc(round),
            wins,
            lastWinnerSeat: duel?.lastWinnerSeat ?? null,
            reactions: duel?.reactions ?? [],
          };
        }
      }

      next = {
        ...next,
        phase: "playing",
        matchId,
        hostActorId,
        subGame,
        slots: parsedSlots,
        chess,
        pingPong,
        duel,
        memory,
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "chess_move" && item.kind === "chess_table") {
      const from = readNumber(payload, "from");
      const to = readNumber(payload, "to");
      if (from === null || to === null) return;
      const fromIdx = Math.trunc(from);
      const toIdx = Math.trunc(to);
      const curChess = next.chess ?? createInitialChessState();
      const board = curChess.board.slice();
      const moving = board[fromIdx] ?? null;
      const captured = board[toIdx] ?? null;
      let whiteCaptures = curChess.whiteCaptures;
      let blackCaptures = curChess.blackCaptures;
      let promoted = false;
      if (moving) {
        const toRow = Math.floor(toIdx / CHESS_SIZE);
        promoted =
          moving.type === "P" &&
          ((moving.color === "w" && toRow === 0) || (moving.color === "b" && toRow === CHESS_SIZE - 1));
        board[fromIdx] = null;
        board[toIdx] = promoted ? { color: moving.color, type: "Q" } : moving;
        if (captured) {
          if (moving.color === "w") whiteCaptures += 1;
          else blackCaptures += 1;
        }
      }
      const fromSq = chessIndexToSquare(fromIdx);
      const toSq = chessIndexToSquare(toIdx);
      const pieceTag = moving ? `${moving.color}${moving.type}` : "?";
      const moveText = `${pieceTag} ${fromSq}${captured ? "x" : "->"}${toSq}${promoted ? "=Q" : ""}`;
      const moves = [...curChess.moves, moveText].slice(-MAX_CHESS_MOVE_HISTORY);
      const nextTurn = moving ? (moving.color === "w" ? "b" : "w") : curChess.turn === "w" ? "b" : "w";

      next = {
        ...next,
        phase: "playing",
        chess: {
          board,
          turn: nextTurn,
          whiteCaptures,
          blackCaptures,
          lastMove: { from: fromSq, to: toSq },
          moves,
        },
      };
      this.#games.set(item.id, next);
      this.recordActivity({
        kind: "chess_move",
        actorName,
        summary: `Chess (${actorName}): ${moveText}`,
        furnitureId: item.id,
        timestamp,
      });
      return;
    }

    if (type === "pp_point" && item.kind === "ping_pong") {
      const scorerSlot = readNumber(payload, "scorerSlot");
      const curPp = next.pingPong ?? { scores: [0, 0] as const, rally: 0 };
      const s0 = curPp.scores[0] + (scorerSlot === 0 ? 1 : 0);
      const s1 = curPp.scores[1] + (scorerSlot === 1 ? 1 : 0);
      next = {
        ...next,
        phase: "playing",
        pingPong: { scores: [s0, s1], rally: 0 },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "pp_return" && item.kind === "ping_pong") {
      const curPp = next.pingPong ?? { scores: [0, 0] as const, rally: 0 };
      next = {
        ...next,
        phase: "playing",
        pingPong: { scores: curPp.scores, rally: curPp.rally + 1 },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "duel_round") {
      const round = Math.trunc(readNumber(payload, "round") ?? (next.duel?.round ?? 0) + 1);
      const wins = readNumberTriple(payload, "wins") ?? [...(next.duel?.wins ?? [0, 0, 0])];
      next = {
        ...next,
        phase: "playing",
        subGame: "duel",
        duel: { round, wins, lastWinnerSeat: next.duel?.lastWinnerSeat ?? null, reactions: [] },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "duel_react") {
      const seatIndex = Math.trunc(readNumber(payload, "seatIndex") ?? -1);
      const ms = Math.trunc(readNumber(payload, "ms") ?? 0);
      const falseStart = readBoolean(payload, "falseStart") ?? false;
      if (seatIndex >= 0) {
        const curDuel = next.duel ?? { round: 1, wins: [0, 0, 0] as const, lastWinnerSeat: null, reactions: [] };
        const filtered = curDuel.reactions.filter((r) => r.seatIndex !== seatIndex);
        next = {
          ...next,
          phase: "playing",
          subGame: "duel",
          duel: {
            ...curDuel,
            reactions: [...filtered, { seatIndex, ms, falseStart }],
          },
        };
        this.#games.set(item.id, next);
      }
      return;
    }

    if (type === "duel_result") {
      const round = Math.trunc(readNumber(payload, "round") ?? next.duel?.round ?? 1);
      const winnerSeat = readNumber(payload, "winnerSeat");
      const wins = readNumberTriple(payload, "wins") ?? [...(next.duel?.wins ?? [0, 0, 0])];
      next = {
        ...next,
        phase: "playing",
        subGame: "duel",
        duel: {
          round,
          wins,
          lastWinnerSeat: winnerSeat !== null ? Math.trunc(winnerSeat) : null,
          reactions: next.duel?.reactions ?? [],
        },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "memory_round") {
      const round = Math.trunc(readNumber(payload, "round") ?? (next.memory?.round ?? 0) + 1);
      const scores = readNumberTriple(payload, "scores") ?? [...(next.memory?.scores ?? [0, 0, 0])];
      const patternLength = Array.isArray(payload.pattern) ? payload.pattern.length : 0;
      next = {
        ...next,
        phase: "playing",
        subGame: "memory",
        memory: {
          round,
          scores,
          patternLength,
          lastWinnerSeat: next.memory?.lastWinnerSeat ?? null,
          progress: {},
        },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "memory_progress") {
      const seatIndex = Math.trunc(readNumber(payload, "seatIndex") ?? -1);
      if (seatIndex >= 0) {
        const curMem = next.memory ?? {
          round: 1,
          scores: [0, 0, 0] as const,
          patternLength: 0,
          lastWinnerSeat: null,
          progress: {},
        };
        next = {
          ...next,
          phase: "playing",
          subGame: "memory",
          memory: {
            ...curMem,
            progress: {
              ...curMem.progress,
              [seatIndex]: {
                step: Math.trunc(readNumber(payload, "step") ?? 0),
                done: readBoolean(payload, "done") ?? false,
                fault: readBoolean(payload, "fault") ?? false,
              },
            },
          },
        };
        this.#games.set(item.id, next);
      }
      return;
    }

    if (type === "memory_result") {
      const round = Math.trunc(readNumber(payload, "round") ?? next.memory?.round ?? 1);
      const winnerSeat = readNumber(payload, "winnerSeat");
      const scores = readNumberTriple(payload, "scores") ?? [...(next.memory?.scores ?? [0, 0, 0])];
      next = {
        ...next,
        phase: "playing",
        subGame: "memory",
        memory: {
          round,
          scores,
          patternLength: next.memory?.patternLength ?? 0,
          lastWinnerSeat: winnerSeat !== null ? Math.trunc(winnerSeat) : null,
          progress: next.memory?.progress ?? {},
        },
      };
      this.#games.set(item.id, next);
      return;
    }

    if (type === "arcade_score" || type === "synth_score") {
      const score = Math.trunc(readNumber(payload, "score") ?? 0);
      const wave = readNumber(payload, "wave");
      const combo = readNumber(payload, "combo");
      next = {
        ...next,
        phase: "playing",
        liveScores: {
          ...next.liveScores,
          [actorId]: {
            actorId,
            actorName,
            score,
            ...(wave !== null ? { wave: Math.trunc(wave) } : {}),
            ...(combo !== null ? { combo: Math.trunc(combo) } : {}),
            updatedAt: timestamp,
          },
        },
      };
      this.#games.set(item.id, next);
    }
  }

  getGameState(furnitureId: string): TrackedGameState | null {
    return this.#games.get(furnitureId) ?? null;
  }

  listGames(
    furniture: readonly PlacedFurniture[],
    highScores: ReadonlyMap<string, { readonly score: number; readonly holder: string }>,
  ): readonly TrackedGameState[] {
    const out: TrackedGameState[] = [];
    for (const item of furniture) {
      if (!GAME_FURNITURE_KINDS.has(item.kind)) continue;
      const tracked = this.#games.get(item.id);
      const hs = highScores.get(item.id) ?? tracked?.highScore ?? null;
      if (tracked) {
        out.push(hs ? { ...tracked, highScore: hs } : tracked);
      } else {
        out.push({
          furnitureId: item.id,
          kind: item.kind,
          phase: "idle",
          matchId: 0,
          hostActorId: null,
          subGame: item.kind === "sofa" || item.kind === "meeting_table" ? "duel" : null,
          slots: createEmptySlots(defaultSeatCount(item.kind)),
          chess: null,
          pingPong: null,
          duel: null,
          memory: null,
          liveScores: {},
          lastSpin: null,
          lastResult: null,
          highScore: hs,
          startedAt: null,
          updatedAt: 0,
        });
      }
    }
    return out;
  }
}
