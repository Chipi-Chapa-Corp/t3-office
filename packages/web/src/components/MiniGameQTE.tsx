import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { X } from "lucide-react";
import type { FurnitureKind } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";
import "./MiniGameQTE.css";

export interface MiniGameMatchEvent {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly actorId: string;
  readonly actorName: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly timestamp: number;
}

export interface ActiveMiniGame {
  readonly furnitureId: string;
  readonly kind: "ping_pong" | "arcade" | "chess_table" | "synth_station" | "meeting_table" | "sofa";
  readonly playerName: string;
  readonly opponents: readonly string[];
}

export interface MiniGameQTEProps {
  readonly game: ActiveMiniGame;
  readonly soundEngine: OfficeSoundEngine;
  readonly selfId?: string | null;
  readonly seatSlot?: number | null;
  readonly matchEvents?: readonly MiniGameMatchEvent[];
  readonly onSendMatchEvent?: (
    furnitureId: string,
    kind: ActiveMiniGame["kind"],
    payload: Record<string, unknown>,
  ) => void;
  readonly onFinish: (furnitureId: string, score: number, won: boolean, summary: string) => void;
  readonly onClose: () => void;
}

export function isMiniGameFurniture(
  kind: FurnitureKind,
): kind is ActiveMiniGame["kind"] {
  return (
    kind === "ping_pong" ||
    kind === "arcade" ||
    kind === "chess_table" ||
    kind === "synth_station" ||
    kind === "meeting_table" ||
    kind === "sofa"
  );
}

function readString(payload: Readonly<Record<string, unknown>>, key: string): string | null {
  const val = payload[key];
  return typeof val === "string" ? val : null;
}

function readNumber(payload: Readonly<Record<string, unknown>>, key: string): number | null {
  const val = payload[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function readBoolean(payload: Readonly<Record<string, unknown>>, key: string): boolean | null {
  const val = payload[key];
  return typeof val === "boolean" ? val : null;
}

function readNumberArray(payload: Readonly<Record<string, unknown>>, key: string): number[] | null {
  const val = payload[key];
  if (!Array.isArray(val)) return null;
  const out: number[] = [];
  for (const item of val) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

function readNestedNumberArrays(payload: Readonly<Record<string, unknown>>, key: string): number[][] | null {
  const val = payload[key];
  if (!Array.isArray(val)) return null;
  const out: number[][] = [];
  for (const row of val) {
    if (!Array.isArray(row)) return null;
    const inner: number[] = [];
    for (const item of row) {
      if (typeof item !== "number" || !Number.isFinite(item)) return null;
      inner.push(item);
    }
    out.push(inner);
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface LobbyMember {
  readonly id: string;
  readonly name: string;
}

function sortLobbyMembers(map: ReadonlyMap<string, string>, maxPlayers: number): readonly LobbyMember[] {
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, maxPlayers)
    .map(([id, name]) => ({ id, name }));
}

function useLiveLobby(params: {
  readonly furnitureId: string;
  readonly kind: ActiveMiniGame["kind"];
  readonly selfId: string | null | undefined;
  readonly playerName: string;
  readonly matchEvents: readonly MiniGameMatchEvent[] | undefined;
  readonly onSendMatchEvent: MiniGameQTEProps["onSendMatchEvent"];
  readonly maxPlayers: number;
  readonly getActiveSubGame?: () => string | undefined;
  readonly onWelcomeSubGame?: (subGame: string) => void;
}): { readonly myId: string; readonly roster: readonly LobbyMember[] } {
  const {
    furnitureId,
    kind,
    selfId,
    playerName,
    matchEvents,
    onSendMatchEvent,
    maxPlayers,
    getActiveSubGame,
    onWelcomeSubGame,
  } = params;
  const myId = selfId && selfId.length > 0 ? selfId : `local-${playerName}`;

  const membersMapRef = useRef<Map<string, string>>(new Map([[myId, playerName]]));
  const [roster, setRoster] = useState<readonly LobbyMember[]>(() => [{ id: myId, name: playerName }]);
  const lastEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );
  const sendRef = useRef(onSendMatchEvent);
  const getSubGameRef = useRef(getActiveSubGame);
  const onWelcomeSubGameRef = useRef(onWelcomeSubGame);

  sendRef.current = onSendMatchEvent;
  getSubGameRef.current = getActiveSubGame;
  onWelcomeSubGameRef.current = onWelcomeSubGame;

  useEffect(() => {
    const fresh = new Map<string, string>([[myId, playerName]]);
    membersMapRef.current = fresh;
    setRoster(sortLobbyMembers(fresh, maxPlayers));

    sendRef.current?.(furnitureId, kind, {
      type: "lobby_join",
      actorId: myId,
      actorName: playerName,
    });

    return () => {
      sendRef.current?.(furnitureId, kind, {
        type: "lobby_leave",
        actorId: myId,
      });
    };
  }, [furnitureId, kind, maxPlayers, myId, playerName]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    let changed = false;

    for (const ev of matchEvents) {
      if (ev.id <= lastEventIdRef.current) continue;
      lastEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const type = readString(ev.payload, "type");
      if (type !== "lobby_join" && type !== "lobby_welcome" && type !== "lobby_leave") continue;

      const actorId = readString(ev.payload, "actorId") ?? ev.actorId;
      if (!actorId || actorId === myId) continue;

      if (type === "lobby_join") {
        const actorName = readString(ev.payload, "actorName") ?? ev.actorName;
        if (membersMapRef.current.get(actorId) !== actorName) {
          membersMapRef.current.set(actorId, actorName);
          changed = true;
        }
        const sub = getSubGameRef.current?.();
        const welcomePayload: Record<string, unknown> = {
          type: "lobby_welcome",
          actorId: myId,
          actorName: playerName,
        };
        if (sub !== undefined) {
          welcomePayload.activeSubGame = sub;
        }
        sendRef.current?.(furnitureId, kind, welcomePayload);
      } else if (type === "lobby_welcome") {
        const actorName = readString(ev.payload, "actorName") ?? ev.actorName;
        if (membersMapRef.current.get(actorId) !== actorName) {
          membersMapRef.current.set(actorId, actorName);
          changed = true;
        }
        const sub = readString(ev.payload, "activeSubGame");
        if (sub !== null) {
          onWelcomeSubGameRef.current?.(sub);
        }
      } else if (type === "lobby_leave") {
        if (membersMapRef.current.delete(actorId)) {
          changed = true;
        }
      }
    }

    if (changed) {
      setRoster(sortLobbyMembers(membersMapRef.current, maxPlayers));
    }
  }, [furnitureId, kind, matchEvents, maxPlayers, myId, playerName]);

  return { myId, roster };
}

interface FloatingCallout {
  readonly id: number;
  readonly tone: "perfect" | "good" | "miss";
  readonly x: number;
  readonly label: string;
}

function GameShell(props: {
  readonly label: string;
  readonly hud: ReactNode;
  readonly callout: FloatingCallout | null;
  readonly doneSummary: string | null;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const { label, hud, callout, doneSummary, onClose, children } = props;

  return (
    <div className="qte-overlay qte-prop" role="dialog" aria-label={label}>
      <div className="qte-hud">
        <div className="qte-hud-scorebar">{hud}</div>
        <button type="button" className="qte-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className={`qte-hit-surface ${doneSummary ? "is-done" : ""}`}>
        {callout && !doneSummary && (
          <div
            key={`c-${callout.id}`}
            className={`qte-float-callout is-${callout.tone}`}
            style={{ left: `${clamp(callout.x * 100, 14, 86)}%` }}
          >
            {callout.label}
          </div>
        )}
        {children}
        {doneSummary && (
          <div className="qte-done-ribbon" onPointerDown={(e) => e.stopPropagation()}>
            <span className="qte-done-text">{doneSummary}</span>
            <button type="button" className="qte-done-btn" onClick={onClose}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type ChessColor = "w" | "b";
type ChessPieceType = "K" | "Q" | "R" | "N" | "P";

interface ChessPiece {
  readonly color: ChessColor;
  readonly type: ChessPieceType;
}

type ChessBoard = ReadonlyArray<ChessPiece | null>;

interface ChessMove {
  readonly from: number;
  readonly to: number;
}

const CHESS_SIZE = 6;
const CHESS_FILES: readonly string[] = ["a", "b", "c", "d", "e", "f"];
const CHESS_PIECE_VALUE: Record<ChessPieceType, number> = {
  P: 100,
  N: 320,
  R: 500,
  Q: 900,
  K: 20000,
};

const KNIGHT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const ROOK_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const QUEEN_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function createInitialChessBoard(): ChessBoard {
  const backRank: readonly ChessPieceType[] = ["R", "N", "Q", "K", "N", "R"];
  const cells: Array<ChessPiece | null> = Array.from({ length: 36 }, () => null);
  for (let col = 0; col < CHESS_SIZE; col += 1) {
    const type = backRank[col];
    if (type) {
      cells[col] = { color: "b", type };
      cells[CHESS_SIZE + col] = { color: "b", type: "P" };
      cells[4 * CHESS_SIZE + col] = { color: "w", type: "P" };
      cells[5 * CHESS_SIZE + col] = { color: "w", type };
    }
  }
  return cells;
}

function oppositeColor(color: ChessColor): ChessColor {
  return color === "w" ? "b" : "w";
}

function applyChessMove(board: ChessBoard, from: number, to: number): {
  readonly board: ChessBoard;
  readonly captured: ChessPiece | null;
  readonly promoted: boolean;
} {
  const piece = board[from] ?? null;
  const captured = board[to] ?? null;
  const next = board.slice();
  if (!piece) {
    return { board: next, captured: null, promoted: false };
  }
  const toRow = Math.floor(to / CHESS_SIZE);
  const promoted =
    piece.type === "P" && ((piece.color === "w" && toRow === 0) || (piece.color === "b" && toRow === CHESS_SIZE - 1));
  next[from] = null;
  next[to] = promoted ? { color: piece.color, type: "Q" } : piece;
  return { board: next, captured, promoted };
}

function generatePseudoMovesFrom(board: ChessBoard, from: number): ChessMove[] {
  const piece = board[from];
  if (!piece) return [];
  const row = Math.floor(from / CHESS_SIZE);
  const col = from % CHESS_SIZE;
  const moves: ChessMove[] = [];

  if (piece.type === "P") {
    const dir = piece.color === "w" ? -1 : 1;
    const nextRow = row + dir;
    if (nextRow >= 0 && nextRow < CHESS_SIZE) {
      const forward = nextRow * CHESS_SIZE + col;
      if (!board[forward]) {
        moves.push({ from, to: forward });
      }
      for (const dc of [-1, 1]) {
        const nextCol = col + dc;
        if (nextCol >= 0 && nextCol < CHESS_SIZE) {
          const targetIdx = nextRow * CHESS_SIZE + nextCol;
          const target = board[targetIdx];
          if (target && target.color !== piece.color) {
            moves.push({ from, to: targetIdx });
          }
        }
      }
    }
    return moves;
  }

  if (piece.type === "N") {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
        const idx = nr * CHESS_SIZE + nc;
        const target = board[idx];
        if (!target || target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
      }
    }
    return moves;
  }

  if (piece.type === "K") {
    for (const [dr, dc] of QUEEN_DIRS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
        const idx = nr * CHESS_SIZE + nc;
        const target = board[idx];
        if (!target || target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
      }
    }
    return moves;
  }

  const dirs = piece.type === "R" ? ROOK_DIRS : QUEEN_DIRS;
  for (const [dr, dc] of dirs) {
    let nr = row + dr;
    let nc = col + dc;
    while (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
      const idx = nr * CHESS_SIZE + nc;
      const target = board[idx];
      if (!target) {
        moves.push({ from, to: idx });
      } else {
        if (target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return moves;
}

function findKingSquare(board: ChessBoard, color: ChessColor): number {
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (p && p.color === color && p.type === "K") return i;
  }
  return -1;
}

function isKingInCheck(board: ChessBoard, color: ChessColor): boolean {
  const kingSq = findKingSquare(board, color);
  if (kingSq < 0) return true;
  const attacker = oppositeColor(color);
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p || p.color !== attacker) continue;
    const moves = generatePseudoMovesFrom(board, i);
    for (const mv of moves) {
      if (mv.to === kingSq) return true;
    }
  }
  return false;
}

function generateLegalMoves(board: ChessBoard, color: ChessColor): ChessMove[] {
  const legal: ChessMove[] = [];
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p || p.color !== color) continue;
    const pseudo = generatePseudoMovesFrom(board, i);
    for (const mv of pseudo) {
      const res = applyChessMove(board, mv.from, mv.to);
      if (!isKingInCheck(res.board, color)) {
        legal.push(mv);
      }
    }
  }
  return legal;
}

function evaluateBoardForBlack(board: ChessBoard): number {
  let score = 0;
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p) continue;
    const row = Math.floor(i / CHESS_SIZE);
    const col = i % CHESS_SIZE;
    const centerDist = Math.abs(row - 2.5) + Math.abs(col - 2.5);
    const posBonus = (5 - centerDist) * (p.type === "K" ? 4 : 12);
    const advanceBonus = p.type === "P" ? (p.color === "b" ? row * 24 : (5 - row) * 24) : 0;
    const val = CHESS_PIECE_VALUE[p.type] + posBonus + advanceBonus;
    score += p.color === "b" ? val : -val;
  }
  return score;
}

function pickBotChessMove(board: ChessBoard): ChessMove | null {
  const blackMoves = generateLegalMoves(board, "b");
  if (blackMoves.length === 0) return null;

  const scored: Array<{ readonly mv: ChessMove; readonly score: number }> = [];

  for (const mv of blackMoves) {
    const afterBlack = applyChessMove(board, mv.from, mv.to).board;
    if (findKingSquare(afterBlack, "w") < 0) {
      return mv;
    }
    const whiteReplies = generateLegalMoves(afterBlack, "w");
    let moveScore: number;
    if (whiteReplies.length === 0) {
      moveScore = isKingInCheck(afterBlack, "w") ? 100000 : 0;
    } else {
      let worstForBlack = Infinity;
      for (const reply of whiteReplies) {
        const afterWhite = applyChessMove(afterBlack, reply.from, reply.to).board;
        const evalVal = evaluateBoardForBlack(afterWhite);
        if (evalVal < worstForBlack) {
          worstForBlack = evalVal;
        }
      }
      const noise = (Math.random() - 0.5) * 50;
      moveScore = worstForBlack + (isKingInCheck(afterBlack, "w") ? 35 : 0) + noise;
    }
    scored.push({ mv, score: moveScore });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top) return blackMoves[0] ?? null;

  if (top.score >= 90000 || scored.length === 1) {
    return top.mv;
  }

  const plausible = scored.filter((item) => item.score >= top.score - 360);
  if (plausible.length >= 2 && Math.random() < 0.22) {
    const pickIdx = plausible.length >= 3 && Math.random() < 0.38 ? 2 : 1;
    return plausible[pickIdx]?.mv ?? top.mv;
  }

  return top.mv;
}

function ChessPieceSvg(props: { readonly piece: ChessPiece }) {
  const { color, type } = props.piece;
  const fill = color === "w" ? "#fbf5e6" : "#241b16";
  const stroke = color === "w" ? "#3b2718" : "#e5cba0";
  const accent = color === "w" ? "#d6bf96" : "#4a382c";

  return (
    <svg className={`qte-chess-piece-svg is-${color}`} viewBox="0 0 44 48" fill="none" aria-hidden="true">
      {type === "P" && (
        <>
          <circle cx="22" cy="14" r="6.5" fill={fill} stroke={stroke} strokeWidth="2.2" />
          <path
            d="M16 22C16 25 14 31 11 36H33C30 31 28 25 28 22H16Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="36" width="26" height="5.5" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "R" && (
        <>
          <path
            d="M11 10H16V14H20V10H24V14H28V10H33V19L29 22V35H15V22L11 19V10Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "N" && (
        <>
          <path
            d="M14 36L16 27C13 26.5 11 27.5 9.5 25L12 18L16 14L15 9L20 11C24.5 9.5 31 12.5 32.5 19.5C33.5 25 31.5 31 29 36H14Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="16.5" r="1.6" fill={stroke} />
          <rect x="9" y="36" width="26" height="5.5" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "Q" && (
        <>
          <path
            d="M8 14L14 25L18 11L22 23L26 11L30 25L36 14L32 35H12L8 14Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="18" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="26" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="36" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "K" && (
        <>
          <path d="M22 5V13M18.5 8.5H25.5" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M12 18C12 14.5 16 13 22 13C28 13 32 14.5 32 18L29.5 35H14.5L12 18Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function BlitzChessGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, seatSlot, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const myColor: ChessColor = isPvp && seatSlot === 1 ? "b" : "w";
  const rivalLabel = isPvp ? game.opponents.join(" & ") : "Office Bot";

  const [board, setBoard] = useState<ChessBoard>(() => createInitialChessBoard());
  const [turn, setTurn] = useState<ChessColor>("w");
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const [capturedByMe, setCapturedByMe] = useState(0);
  const [capturedByRival, setCapturedByRival] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"good" | "perfect" | "miss">("good");

  const boardRef = useRef<ChessBoard>(board);
  const turnRef = useRef<ChessColor>(turn);
  const capturedRef = useRef({ me: 0, rival: 0 });
  const finishedRef = useRef(false);
  const botTimerRef = useRef<number | null>(null);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  useEffect(() => {
    turnRef.current = turn;
  }, [turn]);

  useEffect(() => {
    const initial = createInitialChessBoard();
    boardRef.current = initial;
    turnRef.current = "w";
    capturedRef.current = { me: 0, rival: 0 };
    finishedRef.current = false;
    setBoard(initial);
    setTurn("w");
    setSelectedSq(null);
    setLastMove(null);
    setCapturedByMe(0);
    setCapturedByRival(0);
    setDoneSummary(null);
    setCallout(null);
  }, [game.furnitureId]);

  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
      }
    };
  }, []);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss", x: number) => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const concludeMatch = useCallback(
    (won: boolean, score: number, summary: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, score, won, summary);
    },
    [game.furnitureId, onFinish, soundEngine],
  );

  const commitMove = useCallback(
    (from: number, to: number, broadcast: boolean) => {
      if (finishedRef.current) return;
      const currentBoard = boardRef.current;
      const movingPiece = currentBoard[from];
      if (!movingPiece) return;

      const applied = applyChessMove(currentBoard, from, to);
      const nextTurn = oppositeColor(movingPiece.color);
      boardRef.current = applied.board;
      turnRef.current = nextTurn;
      setBoard(applied.board);
      setTurn(nextTurn);
      setSelectedSq(null);
      setLastMove({ from, to });
      soundEngine.playChessMove();

      if (applied.captured) {
        if (movingPiece.color === myColor) {
          capturedRef.current.me += 1;
          setCapturedByMe(capturedRef.current.me);
        } else {
          capturedRef.current.rival += 1;
          setCapturedByRival(capturedRef.current.rival);
        }
      }

      if (broadcast && isPvp) {
        onSendMatchEvent?.(game.furnitureId, "chess_table", {
          type: "chess_move",
          from,
          to,
          actorId: selfId ?? "",
        });
      }

      const colFrac = ((to % CHESS_SIZE) + 0.5) / CHESS_SIZE;
      const displayX = myColor === "b" ? 1 - colFrac : colFrac;

      if (applied.captured && applied.captured.type === "K") {
        const won = movingPiece.color === myColor;
        const score = won ? 12 + capturedRef.current.me * 2 : Math.max(1, capturedRef.current.me);
        concludeMatch(
          won,
          score,
          won ? `${game.playerName} captured the King!` : `${rivalLabel} captured your King`,
        );
        return;
      }

      const nextLegal = generateLegalMoves(applied.board, nextTurn);
      const nextInCheck = isKingInCheck(applied.board, nextTurn);

      if (nextLegal.length === 0) {
        if (nextInCheck) {
          const won = movingPiece.color === myColor;
          const score = won ? 15 + capturedRef.current.me * 2 : Math.max(2, capturedRef.current.me);
          pushCallout("Checkmate!", won ? "perfect" : "miss", displayX);
          concludeMatch(
            won,
            score,
            won ? `${game.playerName} checkmates ${rivalLabel}!` : `${rivalLabel} checkmates ${game.playerName}`,
          );
          return;
        }
        const won = capturedRef.current.me >= capturedRef.current.rival;
        concludeMatch(
          won,
          6 + capturedRef.current.me,
          `Stalemate · ${game.playerName} vs ${rivalLabel}`,
        );
        return;
      }

      if (applied.promoted) {
        pushCallout("Queen!", "perfect", displayX);
      } else if (nextInCheck) {
        pushCallout("Check!", movingPiece.color === myColor ? "perfect" : "miss", displayX);
      } else if (applied.captured) {
        pushCallout("Capture", movingPiece.color === myColor ? "good" : "miss", displayX);
      }
    },
    [
      concludeMatch,
      game.furnitureId,
      game.playerName,
      isPvp,
      myColor,
      onSendMatchEvent,
      pushCallout,
      rivalLabel,
      selfId,
      soundEngine,
    ],
  );

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "chess_table") continue;
      if (selfId && ev.actorId === selfId) continue;
      const type = readString(ev.payload, "type");
      if (type !== "chess_move") continue;
      const from = readNumber(ev.payload, "from");
      const to = readNumber(ev.payload, "to");
      if (from === null || to === null) continue;
      const fi = Math.trunc(from);
      const ti = Math.trunc(to);
      if (fi < 0 || fi >= 36 || ti < 0 || ti >= 36) continue;
      const piece = boardRef.current[fi];
      if (!piece || piece.color !== turnRef.current) continue;
      commitMove(fi, ti, false);
    }
  }, [commitMove, game.furnitureId, matchEvents, selfId]);

  useEffect(() => {
    if (isPvp || finishedRef.current || turn !== "b") return;
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
    }
    const thinkDelay = Math.round(340 + Math.random() * 260);
    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      if (finishedRef.current || turnRef.current !== "b") return;
      const botMove = pickBotChessMove(boardRef.current);
      if (botMove) {
        commitMove(botMove.from, botMove.to, false);
      }
    }, thinkDelay);
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [commitMove, isPvp, turn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const legalMovesForSelected = useMemo(() => {
    if (selectedSq === null || turn !== myColor || doneSummary) return new Set<number>();
    const allLegal = generateLegalMoves(board, myColor);
    const dests = new Set<number>();
    for (const mv of allLegal) {
      if (mv.from === selectedSq) {
        dests.add(mv.to);
      }
    }
    return dests;
  }, [board, doneSummary, myColor, selectedSq, turn]);

  const checkedKingSq = useMemo(() => {
    return isKingInCheck(board, turn) ? findKingSquare(board, turn) : -1;
  }, [board, turn]);

  const handleSquareClick = (sq: number) => {
    if (doneSummary || turn !== myColor) return;
    soundEngine.unlock();
    if (selectedSq !== null && legalMovesForSelected.has(sq)) {
      commitMove(selectedSq, sq, true);
      return;
    }
    const piece = board[sq];
    if (piece && piece.color === myColor) {
      setSelectedSq(selectedSq === sq ? null : sq);
      return;
    }
    setSelectedSq(null);
  };

  const flipped = myColor === "b";
  const displaySquares = useMemo(() => {
    const indices: number[] = [];
    for (let r = 0; r < CHESS_SIZE; r += 1) {
      for (let c = 0; c < CHESS_SIZE; c += 1) {
        const boardRow = flipped ? CHESS_SIZE - 1 - r : r;
        const boardCol = flipped ? CHESS_SIZE - 1 - c : c;
        indices.push(boardRow * CHESS_SIZE + boardCol);
      }
    }
    return indices;
  }, [flipped]);

  const fileLabels = flipped ? [...CHESS_FILES].reverse() : CHESS_FILES;
  const whiteName = myColor === "w" ? game.playerName : rivalLabel;
  const blackName = myColor === "b" ? game.playerName : rivalLabel;
  const whiteCaptures = myColor === "w" ? capturedByMe : capturedByRival;
  const blackCaptures = myColor === "b" ? capturedByMe : capturedByRival;
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Blitz Chess"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          <span className={`qte-chess-turn-dot is-white ${turn === "w" ? "is-active" : ""}`} />
          <span className={`qte-hud-name ${myColor !== "w" ? "is-rival" : ""}`}>{whiteName}</span>
          <span className="qte-hud-score">
            {whiteCaptures} – {blackCaptures}
          </span>
          <span className={`qte-hud-name ${myColor !== "b" ? "is-rival" : ""}`}>{blackName}</span>
          <span className={`qte-chess-turn-dot is-black ${turn === "b" ? "is-active" : ""}`} />
        </>
      }
    >
      <div className="qte-scene qte-chess-scene">
        <div className={`qte-chess-slab qte-chess-board-slab ${impactClass}`}>
          <div className="qte-chess-edge" aria-hidden="true" />
          <div className="qte-chess-inlay qte-chess-board-inlay">
            <div className="qte-chess-6x6">
              {displaySquares.map((sq) => {
                const r = Math.floor(sq / CHESS_SIZE);
                const c = sq % CHESS_SIZE;
                const isLight = (r + c) % 2 === 0;
                const piece = board[sq] ?? null;
                const isSelected = selectedSq === sq;
                const isLegalTarget = legalMovesForSelected.has(sq);
                const isLast = lastMove !== null && (lastMove.from === sq || lastMove.to === sq);
                const isChecked = checkedKingSq === sq;
                const canSelect = !doneSummary && turn === myColor && piece !== null && piece.color === myColor;

                return (
                  <button
                    key={sq}
                    type="button"
                    className={`qte-chess-cell ${isLight ? "is-light" : "is-dark"} ${
                      isSelected ? "is-selected" : ""
                    } ${isLegalTarget ? "is-legal" : ""} ${
                      isLegalTarget && piece ? "is-capture" : ""
                    } ${isLast ? "is-last-move" : ""} ${isChecked ? "is-check" : ""} ${
                      canSelect || isLegalTarget ? "is-clickable" : ""
                    }`}
                    onClick={() => handleSquareClick(sq)}
                    aria-label={`${CHESS_FILES[c] ?? "a"}${CHESS_SIZE - r}`}
                  >
                    {piece && <ChessPieceSvg piece={piece} />}
                    {isLegalTarget && !piece && <span className="qte-chess-legal-dot" />}
                    {isLegalTarget && piece && <span className="qte-chess-capture-ring" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="qte-chess-files qte-chess-files-6" aria-hidden="true">
            {fileLabels.map((file) => (
              <span key={file}>{file}</span>
            ))}
          </div>
        </div>
        <div className="qte-floor-shadow qte-chess-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

function PingPongPaddleSvg(props: { readonly tone: "player" | "rival" }) {
  const isPlayer = props.tone === "player";
  const gradId = isPlayer ? "qtePaddleRed" : "qtePaddleNavy";
  return (
    <svg className="qte-pp-paddle-svg" viewBox="0 0 64 84" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor={isPlayer ? "#ef5a4e" : "#4f86c6"} />
          <stop offset="68%" stopColor={isPlayer ? "#be3229" : "#274e82"} />
          <stop offset="100%" stopColor={isPlayer ? "#851d17" : "#162d4f"} />
        </radialGradient>
        <linearGradient id="qtePaddleHandleWood" x1="25" y1="50" x2="39" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e5c79e" />
          <stop offset="52%" stopColor="#c59966" />
          <stop offset="100%" stopColor="#8d6237" />
        </linearGradient>
      </defs>
      <ellipse
        cx="32"
        cy="30"
        rx="24"
        ry="25"
        fill={`url(#${gradId})`}
        stroke="#f5ece3"
        strokeWidth="2.4"
      />
      <path
        d="M24.5 52.5H39.5L37.4 77.6C37.2 79.8 35.4 81.5 33.2 81.5H30.8C28.6 81.5 26.8 79.8 26.6 77.6L24.5 52.5Z"
        fill="url(#qtePaddleHandleWood)"
        stroke="#5d3e1f"
        strokeWidth="1.8"
      />
      <rect x="29.5" y="54" width="5" height="24" rx="2.5" fill="rgba(255,255,255,0.22)" />
    </svg>
  );
}

const PP_TARGET_POINTS = 5;
const PP_PADDLE_HALF = 0.13;

function PingPongGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const { myId, roster } = useLiveLobby({
    furnitureId: game.furnitureId,
    kind: "ping_pong",
    selfId,
    playerName: game.playerName,
    matchEvents,
    onSendMatchEvent,
    maxPlayers: 2,
  });

  const isPvp = roster.length >= 2;
  const foundSlot = roster.findIndex((m) => m.id === myId);
  const mySlot = isPvp ? (foundSlot >= 0 ? foundSlot : 0) : 0;
  const rivalSlot = mySlot === 0 ? 1 : 0;
  const rivalLabel = isPvp ? (roster[rivalSlot]?.name ?? "Rival") : "Office Bot";
  const matchKey = isPvp ? roster.map((m) => m.id).join("|") : "solo";

  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [trackingActive, setTrackingActive] = useState(true);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [swingTick, setSwingTick] = useState(0);
  const [farSwingTick, setFarSwingTick] = useState(0);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const playfieldRef = useRef<HTMLDivElement | null>(null);
  const ballWrapRef = useRef<HTMLDivElement | null>(null);
  const ballInnerRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const nearPaddleRef = useRef<HTMLDivElement | null>(null);
  const farPaddleRef = useRef<HTMLDivElement | null>(null);

  const sizeRef = useRef({ w: 720, h: 248 });
  const keysRef = useRef({ left: false, right: false });
  const trackingRef = useRef(true);
  const finishedRef = useRef(false);
  const calloutSeqRef = useRef(0);
  const lastPaddleBroadcastRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const physRef = useRef({
    ballX: 0.5,
    ballY: 0.25,
    vx: 0.26,
    vy: 0.72,
    spin: 0,
    speed: 0.78,
    playerX: 0.5,
    rivalX: 0.5,
    remoteRivalTargetX: 0.5,
    botReactAt: 0,
    botAimX: 0.5,
    botJitter: 0,
    smashUntil: 0,
    ballCharged: false,
    pauseUntil: 0,
    waitingRemoteSince: 0,
    rallyCount: 0,
    myScore: 0,
    rivalScore: 0,
  });

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss", x: number) => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const conclude = useCallback(
    (myPts: number, rivalPts: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const won = myPts > rivalPts;
      const summary = won
        ? `${game.playerName} beats ${rivalLabel} (${myPts}–${rivalPts})`
        : `${rivalLabel} won (${rivalPts}–${myPts})`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, myPts, won, summary);
    },
    [game.furnitureId, game.playerName, onFinish, rivalLabel, soundEngine],
  );

  const resetServe = useCallback((serveToMe: boolean) => {
    const p = physRef.current;
    p.ballX = 0.5;
    p.ballY = serveToMe ? 0.16 : 0.84;
    p.speed = 0.78;
    p.spin = 0;
    p.ballCharged = false;
    p.vx = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.2);
    p.vy = serveToMe ? 0.74 : -0.74;
    p.rallyCount = 0;
    p.botReactAt = 0;
    p.botAimX = 0.5;
    p.botJitter = 0;
    p.waitingRemoteSince = 0;
    p.pauseUntil = performance.now() + 620;
  }, []);

  const assignBotReaction = useCallback((now: number, isSmash: boolean) => {
    const p = physRef.current;
    const delayMs = 122 + Math.random() * 44 + (isSmash ? 24 : 0);
    p.botReactAt = now + delayMs;
    const speedStress = Math.max(0, p.speed - 0.78) * 0.14;
    const smashStress = isSmash ? 0.105 : 0.022;
    const fatigueStress = Math.min(0.11, p.rallyCount * 0.0085);
    const mag = speedStress + smashStress + fatigueStress;
    const sign = Math.random() < 0.5 ? -1 : 1;
    const extraMisread = isSmash && Math.abs(p.vx) > 0.72 && Math.random() < 0.34 ? 0.09 : 0;
    p.botJitter = sign * (mag * (0.55 + Math.random() * 0.75) + extraMisread);
  }, []);

  const applyPoint = useCallback(
    (scorerSlot: number, broadcast: boolean) => {
      if (finishedRef.current) return;
      const p = physRef.current;
      const iScored = scorerSlot === mySlot;
      if (iScored) {
        p.myScore += 1;
        setPlayerScore(p.myScore);
        soundEngine.playQteHit(p.myScore + 2);
        pushCallout(`${game.playerName} +1`, "perfect", p.ballX);
      } else {
        p.rivalScore += 1;
        setRivalScore(p.rivalScore);
        soundEngine.playQteMiss();
        pushCallout(`${rivalLabel} +1`, "miss", p.ballX);
      }

      if (broadcast && isPvp) {
        onSendMatchEvent?.(game.furnitureId, "ping_pong", {
          type: "pp_point",
          scorerSlot,
        });
      }

      if (p.myScore >= PP_TARGET_POINTS || p.rivalScore >= PP_TARGET_POINTS) {
        conclude(p.myScore, p.rivalScore);
        return;
      }

      const nextServerSlot = (p.myScore + p.rivalScore) % 2;
      if (isPvp) {
        if (nextServerSlot === mySlot) {
          resetServe(true);
        } else {
          p.ballX = 0.5;
          p.ballY = 0.1;
          p.vx = 0;
          p.vy = 0;
          p.spin = 0;
          p.ballCharged = false;
          p.waitingRemoteSince = performance.now();
          p.pauseUntil = performance.now() + 550;
        }
      } else {
        resetServe(true);
      }
    },
    [
      conclude,
      game.furnitureId,
      game.playerName,
      isPvp,
      mySlot,
      onSendMatchEvent,
      pushCallout,
      resetServe,
      rivalLabel,
      soundEngine,
    ],
  );

  const triggerSmash = useCallback(() => {
    if (finishedRef.current) return;
    soundEngine.unlock();
    const now = performance.now();
    const p = physRef.current;
    p.smashUntil = now + 220;
    setSwingTick((n) => n + 1);

    if (
      p.waitingRemoteSince === 0 &&
      now >= p.pauseUntil &&
      p.vy > 0 &&
      p.ballY >= 0.72 &&
      p.ballY <= 1.03 &&
      Math.abs(p.ballX - p.playerX) <= PP_PADDLE_HALF + 0.065
    ) {
      const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
      p.rallyCount += 1;
      p.speed = Math.min(1.56, p.speed + 0.15);
      p.vx = clamp(offset * 1.18 + (Math.random() - 0.5) * 0.08, -1.32, 1.32);
      p.spin = clamp(offset * 0.65, -0.7, 0.7);
      p.ballCharged = true;
      p.vy = -p.speed;
      p.ballY = Math.min(p.ballY, 0.9);
      assignBotReaction(now, true);
      soundEngine.playPingPongRally();
      pushCallout("Power Smash!", "perfect", p.ballX);
      if (isPvp) {
        onSendMatchEvent?.(game.furnitureId, "ping_pong", {
          type: "pp_return",
          x: p.ballX,
          vx: p.vx,
          spin: p.spin,
          speed: p.speed,
          isSmash: true,
        });
      }
    }
  }, [assignBotReaction, game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine]);

  useEffect(() => {
    finishedRef.current = false;
    trackingRef.current = true;
    setTrackingActive(true);
    physRef.current = {
      ballX: 0.5,
      ballY: isPvp && mySlot === 1 ? 0.1 : 0.2,
      vx: 0.24,
      vy: isPvp && mySlot === 1 ? 0 : 0.76,
      spin: 0,
      speed: 0.78,
      playerX: 0.5,
      rivalX: 0.5,
      remoteRivalTargetX: 0.5,
      botReactAt: 0,
      botAimX: 0.5,
      botJitter: 0,
      smashUntil: 0,
      ballCharged: false,
      pauseUntil: performance.now() + 500,
      waitingRemoteSince: isPvp && mySlot === 1 ? performance.now() : 0,
      rallyCount: 0,
      myScore: 0,
      rivalScore: 0,
    };
    setPlayerScore(0);
    setRivalScore(0);
    setDoneSummary(null);
    if (isPvp) {
      pushCallout(`Live vs ${rivalLabel}`, "perfect", 0.5);
    } else {
      setCallout(null);
    }
  }, [game.furnitureId, isPvp, matchKey, mySlot, pushCallout, rivalLabel]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "ping_pong") continue;
      if (ev.actorId === myId) continue;

      const type = readString(ev.payload, "type");
      if (type === "pp_paddle") {
        const rx = readNumber(ev.payload, "x");
        if (rx !== null) {
          physRef.current.remoteRivalTargetX = clamp(1 - rx, 0.06, 0.94);
        }
      } else if (type === "pp_return") {
        const x = readNumber(ev.payload, "x");
        const vx = readNumber(ev.payload, "vx");
        const speed = readNumber(ev.payload, "speed");
        const spin = readNumber(ev.payload, "spin") ?? 0;
        const isSmash = readBoolean(ev.payload, "isSmash") ?? false;
        if (x === null || vx === null || speed === null) continue;
        const p = physRef.current;
        p.ballX = clamp(1 - x, 0.06, 0.94);
        p.ballY = 0.08;
        p.rivalX = p.ballX;
        p.remoteRivalTargetX = p.ballX;
        p.vx = clamp(-vx, -1.35, 1.35);
        p.spin = clamp(-spin, -0.7, 0.7);
        p.speed = clamp(speed, 0.72, 1.58);
        p.vy = p.speed;
        p.ballCharged = isSmash;
        p.waitingRemoteSince = 0;
        p.pauseUntil = 0;
        setFarSwingTick((n) => n + 1);
        soundEngine.playPingPongRally();
      } else if (type === "pp_point") {
        const scorerSlot = readNumber(ev.payload, "scorerSlot");
        if (scorerSlot !== null) {
          applyPoint(Math.trunc(scorerSlot), false);
        }
      }
    }
  }, [applyPoint, game.furnitureId, matchEvents, myId, soundEngine]);

  useEffect(() => {
    if (doneSummary && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        void 0;
      }
    }
  }, [doneSummary]);

  useEffect(() => {
    const releasePointerLock = () => {
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          void 0;
        }
      }
    };

    const requestLock = () => {
      const target = playfieldRef.current;
      if (!target || typeof target.requestPointerLock !== "function") return;
      if (document.pointerLockElement === target) return;
      try {
        const res = target.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<void>).catch === "function") {
          (res as Promise<void>).catch(() => undefined);
        }
      } catch {
        void 0;
      }
    };

    const updatePaddleFromClientX = (clientX: number) => {
      const el = playfieldRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const normX = (clientX - rect.left) / rect.width;
      physRef.current.playerX = clamp(normX, 0.06, 0.94);
    };

    const onWindowPointerMove = (e: globalThis.PointerEvent) => {
      if (finishedRef.current || !trackingRef.current) return;
      if (document.pointerLockElement) {
        const el = playfieldRef.current;
        const width = Math.max(420, el?.getBoundingClientRect().width ?? 640);
        physRef.current.playerX = clamp(physRef.current.playerX + e.movementX / width, 0.06, 0.94);
      } else {
        updatePaddleFromClientX(e.clientX);
      }
    };

    const swallowWhileCaptured = (e: Event) => {
      if (finishedRef.current || !trackingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onWindowPointerDown = (e: globalThis.PointerEvent) => {
      if (finishedRef.current) return;
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        if (trackingRef.current) {
          trackingRef.current = false;
          setTrackingActive(false);
          releasePointerLock();
        }
        return;
      }
      if (trackingRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (e.button === 0) {
          requestLock();
          if (!document.pointerLockElement) {
            updatePaddleFromClientX(e.clientX);
          }
          triggerSmash();
        }
        return;
      }
      const target = e.target;
      if (target instanceof Element && target.closest("button, a, input, textarea")) {
        return;
      }
      if (e.button === 0 && target instanceof Element && target.closest(".qte-pp-scene")) {
        e.preventDefault();
        e.stopPropagation();
        trackingRef.current = true;
        setTrackingActive(true);
        updatePaddleFromClientX(e.clientX);
        requestLock();
        triggerSmash();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (finishedRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
        releasePointerLock();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        releasePointerLock();
        onClose();
        return;
      }
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = true;
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = true;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          releasePointerLock();
          onClose();
        } else {
          triggerSmash();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = false;
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = false;
      }
    };

    let wasPointerLocked = false;
    const onPointerLockChange = () => {
      const locked = Boolean(document.pointerLockElement);
      if (wasPointerLocked && !locked && trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
      }
      wasPointerLocked = locked;
    };

    window.addEventListener("pointermove", onWindowPointerMove, true);
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("mousedown", swallowWhileCaptured, true);
    window.addEventListener("mouseup", swallowWhileCaptured, true);
    window.addEventListener("click", swallowWhileCaptured, true);
    window.addEventListener("dblclick", swallowWhileCaptured, true);
    window.addEventListener("dragstart", swallowWhileCaptured, true);
    window.addEventListener("selectstart", swallowWhileCaptured, true);
    window.addEventListener("wheel", swallowWhileCaptured, { capture: true, passive: false });
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      releasePointerLock();
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("pointermove", onWindowPointerMove, true);
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("mousedown", swallowWhileCaptured, true);
      window.removeEventListener("mouseup", swallowWhileCaptured, true);
      window.removeEventListener("click", swallowWhileCaptured, true);
      window.removeEventListener("dblclick", swallowWhileCaptured, true);
      window.removeEventListener("dragstart", swallowWhileCaptured, true);
      window.removeEventListener("selectstart", swallowWhileCaptured, true);
      window.removeEventListener("wheel", swallowWhileCaptured, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [onClose, triggerSmash]);

  useEffect(() => {
    const el = playfieldRef.current;
    if (el) {
      sizeRef.current = { w: el.clientWidth, h: el.clientHeight };
    }
    const observer =
      el && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              sizeRef.current = {
                w: entry.contentRect.width,
                h: entry.contentRect.height,
              };
            }
          })
        : null;
    if (observer && el) observer.observe(el);

    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const p = physRef.current;

      if (!finishedRef.current) {
        const moveDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (moveDir !== 0) {
          p.playerX = clamp(p.playerX + moveDir * 1.18 * dt, 0.06, 0.94);
        }

        if (isPvp && now - lastPaddleBroadcastRef.current >= 65) {
          lastPaddleBroadcastRef.current = now;
          onSendMatchEvent?.(game.furnitureId, "ping_pong", {
            type: "pp_paddle",
            x: Number(p.playerX.toFixed(3)),
          });
        }

        if (p.waitingRemoteSince > 0) {
          p.rivalX += (p.remoteRivalTargetX - p.rivalX) * Math.min(1, dt * 11);
          if (now - p.waitingRemoteSince > 5200) {
            p.waitingRemoteSince = 0;
            p.ballY = 0.08;
            p.vx = (Math.random() - 0.5) * 0.68;
            p.vy = Math.max(0.8, p.speed);
            p.spin = 0;
            soundEngine.playPingPongRally();
          }
        } else if (now >= p.pauseUntil) {
          p.vx = clamp(p.vx + p.spin * dt * 0.65, -1.42, 1.42);
          p.ballX += p.vx * dt;
          p.ballY += p.vy * dt;

          if (p.ballX <= 0.04) {
            p.ballX = 0.04;
            p.vx = Math.abs(p.vx);
            p.spin *= -0.5;
            if (!isPvp && p.vy < 0) {
              assignBotReaction(now, p.ballCharged);
            }
          } else if (p.ballX >= 0.96) {
            p.ballX = 0.96;
            p.vx = -Math.abs(p.vx);
            p.spin *= -0.5;
            if (!isPvp && p.vy < 0) {
              assignBotReaction(now, p.ballCharged);
            }
          }

          if (!isPvp) {
            if (p.vy < 0) {
              if (now >= p.botReactAt) {
                p.botAimX = clamp(p.ballX + p.botJitter, 0.09, 0.91);
              }
            } else {
              p.botAimX = 0.5 + p.botJitter * 0.25;
            }
            const fatigue = Math.min(0.18, p.rallyCount * 0.015);
            const botMaxSpeed = clamp(0.55 - fatigue, 0.34, 0.56);
            const effectiveSpeed = now < p.botReactAt && p.vy < 0 ? botMaxSpeed * 0.2 : botMaxSpeed;
            const diff = p.botAimX - p.rivalX;
            const step = clamp(diff, -effectiveSpeed * dt, effectiveSpeed * dt);
            p.rivalX = clamp(p.rivalX + step, 0.1, 0.9);
          } else {
            p.rivalX += (p.remoteRivalTargetX - p.rivalX) * Math.min(1, dt * 11);
          }

          if (p.vy > 0 && p.ballY >= 0.91 && p.ballY <= 1.03) {
            const dist = Math.abs(p.ballX - p.playerX);
            if (dist <= PP_PADDLE_HALF) {
              const isSmash = now <= p.smashUntil;
              const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
              p.rallyCount += 1;
              p.speed = Math.min(1.54, p.speed + (isSmash ? 0.14 : 0.065));
              p.vx = clamp(offset * (isSmash ? 1.18 : 0.92), -1.32, 1.32);
              p.spin = isSmash ? clamp(offset * 0.65, -0.7, 0.7) : offset * 0.16;
              p.ballCharged = isSmash;
              p.vy = -p.speed;
              p.ballY = 0.9;
              assignBotReaction(now, isSmash);
              setSwingTick((n) => n + 1);
              soundEngine.playPingPongRally();
              pushCallout(isSmash ? "Power Smash!" : "Return", isSmash ? "perfect" : "good", p.ballX);
              if (isPvp) {
                onSendMatchEvent?.(game.furnitureId, "ping_pong", {
                  type: "pp_return",
                  x: p.ballX,
                  vx: p.vx,
                  spin: p.spin,
                  speed: p.speed,
                  isSmash,
                });
              }
            }
          }

          if (p.vy > 0 && p.ballY > 1.05) {
            applyPoint(rivalSlot, true);
          } else if (p.vy < 0 && p.ballY <= 0.09) {
            if (isPvp) {
              p.ballY = 0.08;
              p.vx = 0;
              p.vy = 0;
              p.spin = 0;
              p.waitingRemoteSince = now;
            } else if (p.ballY >= 0.025) {
              const botDist = Math.abs(p.ballX - p.rivalX);
              if (botDist <= PP_PADDLE_HALF) {
                const offset = clamp((p.ballX - p.rivalX) / PP_PADDLE_HALF, -1, 1);
                p.rallyCount += 1;
                p.speed = Math.min(1.38, p.speed + 0.05);
                p.vx = clamp(offset * 0.84 + (Math.random() - 0.5) * 0.28, -1.08, 1.08);
                p.spin = 0;
                p.ballCharged = false;
                p.vy = p.speed;
                p.ballY = 0.095;
                setFarSwingTick((n) => n + 1);
                soundEngine.playPingPongRally();
              }
            } else if (p.ballY < -0.025) {
              applyPoint(mySlot, false);
            }
          }
        }
      }

      if (sizeRef.current.w <= 0 && playfieldRef.current) {
        sizeRef.current = {
          w: playfieldRef.current.clientWidth,
          h: playfieldRef.current.clientHeight,
        };
      }

      const { w, h } = sizeRef.current;
      const bx = p.ballX * w;
      const by = p.ballY * h;
      const bounceArc = Math.abs(Math.sin(((p.ballY - 0.25) / 0.5) * Math.PI));
      const arcZ = 10 + bounceArc * 52;
      const depthScale = 0.78 + p.ballY * 0.34;

      if (ballWrapRef.current) {
        ballWrapRef.current.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
      }
      if (ballInnerRef.current) {
        ballInnerRef.current.style.transform = `translate3d(0, 0, ${arcZ.toFixed(1)}px) rotateX(-28deg) scale(${(
          depthScale *
          (0.92 + bounceArc * 0.2)
        ).toFixed(3)})`;
        ballInnerRef.current.classList.toggle("is-charged", p.ballCharged);
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translate3d(${(bounceArc * 8).toFixed(1)}px, ${(
          bounceArc * 8
        ).toFixed(1)}px, 1px) scale(${(depthScale * (1.12 - bounceArc * 0.42)).toFixed(3)})`;
        shadowRef.current.style.opacity = (0.58 - bounceArc * 0.32).toFixed(3);
      }
      if (nearPaddleRef.current) {
        const px = p.playerX * w;
        const tilt = (p.playerX - 0.5) * 20;
        nearPaddleRef.current.style.transform = `translate3d(${px.toFixed(1)}px, 0, 26px) rotateX(-28deg) rotateZ(${tilt.toFixed(1)}deg)`;
      }
      if (farPaddleRef.current) {
        const rx = p.rivalX * w;
        const tilt = (p.rivalX - 0.5) * 14;
        farPaddleRef.current.style.transform = `translate3d(${rx.toFixed(1)}px, 0, 14px) rotateX(-28deg) rotateZ(${tilt.toFixed(1)}deg) scale(0.76)`;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [
    applyPoint,
    assignBotReaction,
    game.furnitureId,
    isPvp,
    mySlot,
    onSendMatchEvent,
    pushCallout,
    rivalSlot,
    soundEngine,
  ]);

  const pips = [0, 1, 2, 3, 4];
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Ping Pong"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-name">{game.playerName}</span>
          <span className="qte-pips" aria-hidden="true">
            {pips.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < playerScore ? "is-player" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-score">
            {playerScore} – {rivalScore}
          </span>
          <span className="qte-pips" aria-hidden="true">
            {pips.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < rivalScore ? "is-rival" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-name is-rival">{rivalLabel}</span>
          <span className="qte-hud-pill is-capture">
            {trackingActive ? "RMB to free cursor" : "Click table to capture"}
          </span>
        </>
      }
    >
      {trackingActive && doneSummary === null && (
        <div className="qte-capture-shield" aria-hidden="true" />
      )}
      <div className={`qte-scene qte-pp-scene ${trackingActive ? "is-tracking" : ""}`}>
        <div className={`qte-pp-table qte-pp-rally-table ${impactClass}`}>
          <div className="qte-pp-apron" aria-hidden="true" />
          <div className="qte-pp-deck-clip" aria-hidden="true">
            <div className="qte-pp-sheen" />
            <div className="qte-pp-border" />
            <div className="qte-pp-centerline-v" />
            <div className="qte-pp-net-shadow-h" />
          </div>
          <div className="qte-pp-playfield" ref={playfieldRef}>
            <div className="qte-pp-net-assembly-h" aria-hidden="true">
              <span className="qte-pp-post-h is-left" />
              <div className="qte-pp-net-wall-h">
                <span className="qte-pp-net-tape-h" />
              </div>
              <span className="qte-pp-post-h is-right" />
            </div>
            <div className="qte-pp-far-paddle" ref={farPaddleRef} aria-hidden="true">
              <div
                key={`fsw-${farSwingTick}`}
                className={`qte-pp-paddle-body ${farSwingTick > 0 ? "is-swinging" : ""}`}
              >
                <PingPongPaddleSvg tone="rival" />
              </div>
            </div>
            <div className="qte-pp-ball-wrap" ref={ballWrapRef}>
              <div className="qte-pp-shadow-2d" ref={shadowRef} />
              <div className="qte-pp-ball-2d" ref={ballInnerRef} />
            </div>
            <div className="qte-pp-near-paddle" ref={nearPaddleRef} aria-hidden="true">
              <div
                key={`sw-${swingTick}`}
                className={`qte-pp-paddle-body ${swingTick > 0 ? "is-swinging" : ""}`}
              >
                <PingPongPaddleSvg tone="player" />
              </div>
            </div>
          </div>
        </div>
        <div className="qte-floor-shadow qte-pp-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

interface SynthNote {
  readonly id: number;
  readonly lane: number;
  y: number;
  hit: boolean;
  missed: boolean;
}

interface SynthSpark {
  readonly lane: number;
  readonly color: string;
  age: number;
}

const SYNTH_LANES: ReadonlyArray<{
  readonly key: string;
  readonly code: string;
  readonly color: string;
  readonly glow: string;
}> = [
  { key: "A", code: "KeyA", color: "#f6c96c", glow: "rgba(246, 201, 108, 0.55)" },
  { key: "S", code: "KeyS", color: "#5eead4", glow: "rgba(94, 234, 212, 0.55)" },
  { key: "D", code: "KeyD", color: "#fb7185", glow: "rgba(251, 113, 133, 0.55)" },
  { key: "F", code: "KeyF", color: "#a78bfa", glow: "rgba(167, 139, 250, 0.55)" },
];

const SYNTH_KNOB_ANGLES: readonly number[] = [-38, 18, -14, 46];
const SYNTH_PATTERNS: ReadonlyArray<readonly number[]> = [
  [0, 1, 2, 3, 2, 1, 0, 2],
  [0, 2, 1, 3, 0, 3, 2, 1],
  [3, 2, 1, 0, 1, 2, 3, 1],
  [0, 1, 0, 2, 1, 3, 2, 3],
];
const SYNTH_STRIKE_Y = 0.85;
const SYNTH_LIFE_SLOTS: readonly number[] = [0, 1, 2];

function SynthJamGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : null;

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [activeLanes, setActiveLanes] = useState<readonly boolean[]>([false, false, false, false]);
  const [oledFlash, setOledFlash] = useState(false);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const rivalScoreRef = useRef(0);
  const laneTimersRef = useRef<Array<number | null>>([null, null, null, null]);
  const oledTimerRef = useRef<number | null>(null);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const simRef = useRef({
    notes: [] as SynthNote[],
    sparks: [] as SynthSpark[],
    nextId: 1,
    spawnTimer: 0.35,
    patternIdx: 0,
    stepIdx: 0,
    notesSpawned: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: 3,
  });

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss", x: number) => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const conclude = useCallback(
    (finalScore: number, bestCombo: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const won = isPvp ? finalScore >= rivalScoreRef.current : finalScore >= 24;
      const summary = `${game.playerName} · ${finalScore} pts (${bestCombo}x)`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, finalScore, won, summary);
    },
    [game.furnitureId, game.playerName, isPvp, onFinish, soundEngine],
  );

  useEffect(() => {
    finishedRef.current = false;
    simRef.current = {
      notes: [],
      sparks: [],
      nextId: 1,
      spawnTimer: 0.3,
      patternIdx: Math.floor(Math.random() * SYNTH_PATTERNS.length),
      stepIdx: 0,
      notesSpawned: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      lives: 3,
    };
    setScore(0);
    setRivalScore(0);
    setCombo(0);
    setLives(3);
    setDoneSummary(null);
    setCallout(null);
  }, [game.furnitureId]);

  useEffect(() => {
    return () => {
      for (const timer of laneTimersRef.current) {
        if (timer !== null) window.clearTimeout(timer);
      }
      if (oledTimerRef.current !== null) {
        window.clearTimeout(oledTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "synth_station") continue;
      if (selfId && ev.actorId === selfId) continue;
      if (readString(ev.payload, "type") === "synth_score") {
        const nextRival = readNumber(ev.payload, "score");
        if (nextRival !== null) {
          rivalScoreRef.current = Math.trunc(nextRival);
          setRivalScore(rivalScoreRef.current);
        }
      }
    }
  }, [game.furnitureId, matchEvents, selfId]);

  const flashLane = useCallback((lane: number) => {
    setActiveLanes((prev) => prev.map((v, idx) => (idx === lane ? true : v)));
    const existing = laneTimersRef.current[lane];
    if (existing !== null && existing !== undefined) {
      window.clearTimeout(existing);
    }
    laneTimersRef.current[lane] = window.setTimeout(() => {
      setActiveLanes((prev) => prev.map((v, idx) => (idx === lane ? false : v)));
      laneTimersRef.current[lane] = null;
    }, 135);

    setOledFlash(true);
    if (oledTimerRef.current !== null) {
      window.clearTimeout(oledTimerRef.current);
    }
    oledTimerRef.current = window.setTimeout(() => {
      setOledFlash(false);
      oledTimerRef.current = null;
    }, 145);
  }, []);

  const hitLane = useCallback(
    (lane: number) => {
      if (finishedRef.current || lane < 0 || lane > 3) return;
      soundEngine.unlock();
      flashLane(lane);

      const s = simRef.current;
      let bestNote: SynthNote | null = null;
      let bestDist = Infinity;
      for (const note of s.notes) {
        if (note.lane !== lane || note.hit || note.missed) continue;
        const dist = Math.abs(note.y - SYNTH_STRIKE_Y);
        if (dist < bestDist) {
          bestDist = dist;
          bestNote = note;
        }
      }

      const laneX = (lane + 0.5) / 4;
      const laneMeta = SYNTH_LANES[lane];

      if (bestNote && bestDist <= 0.145) {
        bestNote.hit = true;
        const perfect = bestDist <= 0.072;
        s.combo += 1;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        const mult = s.combo >= 16 ? 4 : s.combo >= 9 ? 3 : s.combo >= 4 ? 2 : 1;
        s.score += (perfect ? 2 : 1) * mult;
        setScore(s.score);
        setCombo(s.combo);
        soundEngine.playSynthChord(lane);
        if (laneMeta) {
          s.sparks.push({ lane, color: laneMeta.color, age: 0 });
        }
        pushCallout(perfect ? `Perfect · ${mult}x` : `${mult}x`, perfect ? "perfect" : "good", laneX);
        if (isPvp) {
          onSendMatchEvent?.(game.furnitureId, "synth_station", {
            type: "synth_score",
            score: s.score,
            combo: s.combo,
          });
        }
      } else {
        s.combo = 0;
        setCombo(0);
        soundEngine.playQteMiss();
        pushCallout("Early", "miss", laneX);
      }
    },
    [flashLane, game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.repeat) return;
      if (finishedRef.current && e.code === "Space") {
        e.preventDefault();
        onClose();
        return;
      }
      const laneIdx = SYNTH_LANES.findIndex((item) => item.code === e.code);
      if (laneIdx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        hitLane(laneIdx);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [hitLane, onClose]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = simRef.current;

      if (!finishedRef.current) {
        const wave = Math.floor(s.notesSpawned / 12);
        const speed = Math.min(0.95, 0.48 + wave * 0.065);
        const beatInterval = Math.max(0.28, 0.62 - wave * 0.055);

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const pattern = SYNTH_PATTERNS[s.patternIdx % SYNTH_PATTERNS.length] ?? [0, 1, 2, 3];
          const lane = pattern[s.stepIdx % pattern.length] ?? 0;
          s.notes.push({
            id: s.nextId,
            lane,
            y: -0.08,
            hit: false,
            missed: false,
          });
          s.nextId += 1;
          s.stepIdx += 1;
          s.notesSpawned += 1;
          if (s.stepIdx >= pattern.length) {
            s.stepIdx = 0;
            s.patternIdx = (s.patternIdx + 1) % SYNTH_PATTERNS.length;
          }
          s.spawnTimer = beatInterval;
        }

        for (const note of s.notes) {
          if (!note.hit) {
            note.y += speed * dt;
            if (!note.missed && note.y > 1.02) {
              note.missed = true;
              s.combo = 0;
              s.lives -= 1;
              setCombo(0);
              setLives(s.lives);
              soundEngine.playQteMiss();
              pushCallout("Miss", "miss", (note.lane + 0.5) / 4);
              if (s.lives <= 0) {
                conclude(s.score, s.bestCombo);
              }
            }
          }
        }
        s.notes = s.notes.filter((n) => !n.hit && n.y <= 1.12);
      }

      for (const spark of s.sparks) {
        spark.age += dt;
      }
      s.sparks = s.sparks.filter((sp) => sp.age < 0.28);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const laneW = w / 4;
            const strikeY = h * SYNTH_STRIKE_Y;

            for (let i = 0; i < 4; i += 1) {
              const laneMeta = SYNTH_LANES[i];
              if (!laneMeta) continue;
              const x0 = i * laneW;
              ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.08)";
              ctx.fillRect(x0, 0, laneW, h);

              if (i > 0) {
                ctx.strokeStyle = "rgba(255,255,255,0.08)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x0, 0);
                ctx.lineTo(x0, h);
                ctx.stroke();
              }

              ctx.fillStyle = laneMeta.glow;
              ctx.globalAlpha = 0.22;
              ctx.fillRect(x0 + 8, strikeY - 6, laneW - 16, 12);
              ctx.globalAlpha = 1;
            }

            ctx.strokeStyle = "rgba(255, 248, 225, 0.72)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(6, strikeY);
            ctx.lineTo(w - 6, strikeY);
            ctx.stroke();

            for (const note of s.notes) {
              const laneMeta = SYNTH_LANES[note.lane];
              if (!laneMeta) continue;
              const nx = note.lane * laneW + 12;
              const nw = laneW - 24;
              const nh = 22;
              const ny = note.y * h - nh / 2;
              const nearStrike = Math.abs(note.y - SYNTH_STRIKE_Y) <= 0.12;

              ctx.save();
              ctx.shadowColor = laneMeta.color;
              ctx.shadowBlur = nearStrike ? 20 : 10;
              ctx.fillStyle = laneMeta.color;
              ctx.beginPath();
              ctx.roundRect(nx, ny, nw, nh, 7);
              ctx.fill();

              ctx.fillStyle = "rgba(255,255,255,0.52)";
              ctx.beginPath();
              ctx.roundRect(nx + 4, ny + 3, nw - 8, 5, 3);
              ctx.fill();
              ctx.restore();
            }

            for (const spark of s.sparks) {
              const t = spark.age / 0.28;
              const cx = (spark.lane + 0.5) * laneW;
              ctx.save();
              ctx.globalAlpha = 1 - t;
              ctx.strokeStyle = spark.color;
              ctx.lineWidth = 3 * (1 - t * 0.5);
              ctx.beginPath();
              ctx.arc(cx, strikeY, 12 + t * 34, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [conclude, pushCallout, soundEngine]);

  const mult = combo >= 16 ? 4 : combo >= 9 ? 3 : combo >= 4 ? 2 : 1;
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Synth Jam"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-score">{score}</span>
          {combo > 1 && <span className="qte-hud-streak">{mult}x</span>}
          {rivalLabel && (
            <span className="qte-hud-name is-rival">
              {rivalLabel} {rivalScore}
            </span>
          )}
          <span className="qte-pips" aria-label={`${lives} notes left`}>
            {SYNTH_LIFE_SLOTS.map((slot) => (
              <span key={slot} className={`qte-pip ${slot < lives ? "is-life" : ""}`} />
            ))}
          </span>
        </>
      }
    >
      <div className="qte-scene qte-synth-scene">
        <div className={`qte-synth-deck qte-synth-rhythm-deck ${impactClass}`}>
          <div className="qte-synth-cheek is-left" aria-hidden="true" />
          <div className="qte-synth-cheek is-right" aria-hidden="true" />
          <div className="qte-synth-front-lip" aria-hidden="true" />
          <div className="qte-synth-panel" aria-hidden="true">
            <div className="qte-synth-knobs">
              {SYNTH_KNOB_ANGLES.map((angle, idx) => (
                <span key={idx} className="qte-synth-knob">
                  <span
                    className="qte-synth-knob-tick"
                    style={{ transform: `rotate(${angle}deg)` }}
                  />
                </span>
              ))}
            </div>
            <div className={`qte-synth-oled ${oledFlash ? "is-active" : ""}`}>
              <span className="qte-synth-wave" />
            </div>
          </div>

          <div
            className="qte-synth-highway"
            onPointerDown={(e) => {
              if (doneSummary) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const lane = Math.min(3, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 4)));
              hitLane(lane);
            }}
          >
            <canvas ref={canvasRef} className="qte-synth-canvas" />
          </div>

          <div className="qte-synth-lane-keys">
            {SYNTH_LANES.map((laneMeta, idx) => {
              const pressed = activeLanes[idx] === true;
              return (
                <button
                  key={laneMeta.key}
                  type="button"
                  className={`qte-synth-cluster is-lane-${idx} ${pressed ? "is-depressed" : ""}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    hitLane(idx);
                  }}
                >
                  <span className="qte-synth-cluster-whites" aria-hidden="true">
                    <span className="qte-synth-wkey-mini" />
                    <span className="qte-synth-wkey-mini" />
                    <span className="qte-synth-wkey-mini" />
                  </span>
                  <span className="qte-synth-cluster-blacks" aria-hidden="true">
                    <span className="qte-synth-bkey-mini is-a" />
                    <span className="qte-synth-bkey-mini is-b" />
                  </span>
                  <span className="qte-synth-keycap">{laneMeta.key}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="qte-floor-shadow qte-synth-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

interface InvaderEntity {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  readonly maxHp: number;
  readonly kind: "scout" | "striker" | "cruiser";
  phase: number;
  fireTimer: number;
}

interface LaserBolt {
  x: number;
  y: number;
  readonly piercing: boolean;
  readonly hitIds: Set<number>;
  hitAny: boolean;
}

interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly kind: "bolt" | "spread" | "orb";
  age: number;
}

interface PhosphorBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  life: number;
}

const ARCADE_LIFE_SLOTS: readonly number[] = [0, 1, 2];
const ARCADE_RAIL_SLOTS: readonly number[] = [0, 1, 2];
const ARCADE_FIRE_COOLDOWN_MS = 260;
const ARCADE_HEAT_PER_SHOT = 22;
const ARCADE_OVERHEAT_MS = 1150;

function createInvaderWave(wave: number, startId: number): { readonly items: InvaderEntity[]; readonly nextId: number } {
  const items: InvaderEntity[] = [];
  let id = startId;
  const cols = Math.min(7, 4 + wave);
  const rows = Math.min(3, 2 + Math.floor((wave - 1) / 2));
  const baseSpeed = 0.044 + (wave - 1) * 0.012;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const kind: InvaderEntity["kind"] =
        r === 0 && wave >= 2 ? "cruiser" : r === 0 || (c + r) % 3 === 0 ? "striker" : "scout";
      const maxHp = kind === "cruiser" ? 2 : 1;
      const spacing = 0.78 / Math.max(1, cols - 1);
      const x = cols === 1 ? 0.5 : 0.11 + c * spacing;
      const y = -0.05 - r * 0.14;
      const baseFire = kind === "cruiser" ? 2.4 : kind === "striker" ? 2.1 : 1.9;
      items.push({
        id,
        x,
        y,
        vx: (kind === "striker" ? 0.17 : 0.085) * (c % 2 === 0 ? 1 : -1),
        vy: baseSpeed * (kind === "striker" ? 1.15 : 0.94),
        hp: maxHp,
        maxHp,
        kind,
        phase: c * 0.8 + r * 1.1,
        fireTimer: Math.max(0.7, baseFire - wave * 0.14) + Math.random() * 2.4,
      });
      id += 1;
    }
  }
  return { items, nextId: id };
}

function ArcadeShooterGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : null;

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [railCharge, setRailCharge] = useState(0);
  const [overheated, setOverheated] = useState(false);
  const [trackingActive, setTrackingActive] = useState(true);
  const [isFiring, setIsFiring] = useState(false);
  const [stickTilt, setStickTilt] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const crtRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heatFillRef = useRef<HTMLSpanElement | null>(null);
  const finishedRef = useRef(false);
  const trackingRef = useRef(true);
  const overheatedRef = useRef(false);
  const rivalScoreRef = useRef(0);
  const keysRef = useRef({ left: false, right: false, fire: false });
  const fireFlashTimerRef = useRef<number | null>(null);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const simRef = useRef({
    shipX: 0.5,
    invaders: createInvaderWave(1, 1).items,
    nextId: 50,
    bolts: [] as LaserBolt[],
    enemyShots: [] as EnemyProjectile[],
    bursts: [] as PhosphorBurst[],
    wave: 1,
    score: 0,
    combo: 0,
    lives: 3,
    heat: 0,
    overheatUntil: 0,
    accurateStreak: 0,
    invulnUntil: 0,
    lastShotAt: 0,
    shieldFlash: 0,
    waveBannerUntil: performance.now() + 1000,
  });

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss", x: number) => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const conclude = useCallback(
    (finalScore: number, reachedWave: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const won = isPvp ? finalScore >= rivalScoreRef.current : finalScore >= 120 || reachedWave >= 3;
      const summary = `${game.playerName} · ${finalScore} pts (Wave ${reachedWave})`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, finalScore, won, summary);
    },
    [game.furnitureId, game.playerName, isPvp, onFinish, soundEngine],
  );

  useEffect(() => {
    const first = createInvaderWave(1, 1);
    finishedRef.current = false;
    trackingRef.current = true;
    overheatedRef.current = false;
    setTrackingActive(true);
    setOverheated(false);
    simRef.current = {
      shipX: 0.5,
      invaders: first.items,
      nextId: first.nextId,
      bolts: [],
      enemyShots: [],
      bursts: [],
      wave: 1,
      score: 0,
      combo: 0,
      lives: 3,
      heat: 0,
      overheatUntil: 0,
      accurateStreak: 0,
      invulnUntil: 0,
      lastShotAt: 0,
      shieldFlash: 0,
      waveBannerUntil: performance.now() + 900,
    };
    setScore(0);
    setRivalScore(0);
    setWave(1);
    setCombo(0);
    setLives(3);
    setRailCharge(0);
    setDoneSummary(null);
    setCallout(null);
  }, [game.furnitureId]);

  useEffect(() => {
    return () => {
      if (fireFlashTimerRef.current !== null) {
        window.clearTimeout(fireFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "arcade") continue;
      if (selfId && ev.actorId === selfId) continue;
      if (readString(ev.payload, "type") === "arcade_score") {
        const nextRival = readNumber(ev.payload, "score");
        if (nextRival !== null) {
          rivalScoreRef.current = Math.trunc(nextRival);
          setRivalScore(rivalScoreRef.current);
        }
      }
    }
  }, [game.furnitureId, matchEvents, selfId]);

  const fireLaser = useCallback(() => {
    if (finishedRef.current) return;
    const now = performance.now();
    const s = simRef.current;
    if (now < s.overheatUntil) return;
    if (now - s.lastShotAt < ARCADE_FIRE_COOLDOWN_MS) return;

    s.lastShotAt = now;
    soundEngine.unlock();

    const isRail = s.accurateStreak >= 3;
    if (isRail) {
      s.accurateStreak = 0;
      setRailCharge(0);
      s.heat = Math.min(100, s.heat + 14);
      soundEngine.playSynthChord(3);
      pushCallout("RAIL SHOT!", "perfect", s.shipX);
    } else {
      s.heat = Math.min(100, s.heat + ARCADE_HEAT_PER_SHOT);
      soundEngine.playKeyClick(0.9, "space");
    }

    s.bolts.push({
      x: s.shipX,
      y: 0.84,
      piercing: isRail,
      hitIds: new Set<number>(),
      hitAny: false,
    });

    if (s.heat >= 100) {
      s.overheatUntil = now + ARCADE_OVERHEAT_MS;
      overheatedRef.current = true;
      setOverheated(true);
      soundEngine.playEspressoSteam();
      pushCallout("OVERHEAT!", "miss", s.shipX);
    }

    setIsFiring(true);
    if (fireFlashTimerRef.current !== null) {
      window.clearTimeout(fireFlashTimerRef.current);
    }
    fireFlashTimerRef.current = window.setTimeout(() => {
      setIsFiring(false);
      fireFlashTimerRef.current = null;
    }, 110);
  }, [pushCallout, soundEngine]);

  useEffect(() => {
    if (doneSummary && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        void 0;
      }
    }
  }, [doneSummary]);

  useEffect(() => {
    const releasePointerLock = () => {
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          void 0;
        }
      }
    };

    const requestLock = () => {
      const target = crtRef.current;
      if (!target || typeof target.requestPointerLock !== "function") return;
      if (document.pointerLockElement === target) return;
      try {
        const res = target.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<void>).catch === "function") {
          (res as Promise<void>).catch(() => undefined);
        }
      } catch {
        void 0;
      }
    };

    const updateShipFromClientX = (clientX: number) => {
      const el = crtRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nextX = clamp((clientX - rect.left) / rect.width, 0.06, 0.94);
      const delta = nextX - simRef.current.shipX;
      if (Math.abs(delta) > 0.004) {
        setStickTilt(delta > 0 ? 1 : -1);
      }
      simRef.current.shipX = nextX;
    };

    const onWindowPointerMove = (e: globalThis.PointerEvent) => {
      if (finishedRef.current || !trackingRef.current) return;
      if (document.pointerLockElement) {
        const el = crtRef.current;
        const width = Math.max(420, el?.getBoundingClientRect().width ?? 640);
        const delta = e.movementX / width;
        if (Math.abs(delta) > 0.003) {
          setStickTilt(delta > 0 ? 1 : -1);
        }
        simRef.current.shipX = clamp(simRef.current.shipX + delta, 0.06, 0.94);
      } else {
        updateShipFromClientX(e.clientX);
      }
    };

    const swallowWhileCaptured = (e: Event) => {
      if (finishedRef.current || !trackingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onWindowPointerDown = (e: globalThis.PointerEvent) => {
      if (finishedRef.current) return;
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        keysRef.current.fire = false;
        if (trackingRef.current) {
          trackingRef.current = false;
          setTrackingActive(false);
          releasePointerLock();
        }
        return;
      }
      if (trackingRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (e.button === 0) {
          requestLock();
          if (!document.pointerLockElement) {
            updateShipFromClientX(e.clientX);
          }
          keysRef.current.fire = true;
          fireLaser();
        }
        return;
      }
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest("button, a, input, textarea") &&
        !target.closest(".qte-arcade-fire-btn")
      ) {
        return;
      }
      if (e.button === 0 && target instanceof Element && target.closest(".qte-arcade-scene")) {
        e.preventDefault();
        e.stopPropagation();
        trackingRef.current = true;
        setTrackingActive(true);
        if (!target.closest(".qte-arcade-fire-btn")) {
          updateShipFromClientX(e.clientX);
        }
        requestLock();
        keysRef.current.fire = true;
        fireLaser();
      }
    };

    const onWindowPointerUp = (e: globalThis.PointerEvent) => {
      if (e.button === 0) {
        keysRef.current.fire = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (finishedRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      keysRef.current.fire = false;
      if (trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
        releasePointerLock();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        releasePointerLock();
        onClose();
        return;
      }
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = true;
        setStickTilt(-1);
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = true;
        setStickTilt(1);
      }
      if (e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          releasePointerLock();
          onClose();
        } else {
          keysRef.current.fire = true;
          fireLaser();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = false;
        setStickTilt(keysRef.current.right ? 1 : 0);
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = false;
        setStickTilt(keysRef.current.left ? -1 : 0);
      }
      if (e.code === "Space") {
        keysRef.current.fire = false;
      }
    };

    let wasPointerLocked = false;
    const onPointerLockChange = () => {
      const locked = Boolean(document.pointerLockElement);
      if (wasPointerLocked && !locked && trackingRef.current) {
        keysRef.current.fire = false;
        trackingRef.current = false;
        setTrackingActive(false);
      }
      wasPointerLocked = locked;
    };

    window.addEventListener("pointermove", onWindowPointerMove, true);
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("pointerup", onWindowPointerUp, true);
    window.addEventListener("mousedown", swallowWhileCaptured, true);
    window.addEventListener("mouseup", swallowWhileCaptured, true);
    window.addEventListener("click", swallowWhileCaptured, true);
    window.addEventListener("dblclick", swallowWhileCaptured, true);
    window.addEventListener("dragstart", swallowWhileCaptured, true);
    window.addEventListener("selectstart", swallowWhileCaptured, true);
    window.addEventListener("wheel", swallowWhileCaptured, { capture: true, passive: false });
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      releasePointerLock();
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("pointermove", onWindowPointerMove, true);
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("pointerup", onWindowPointerUp, true);
      window.removeEventListener("mousedown", swallowWhileCaptured, true);
      window.removeEventListener("mouseup", swallowWhileCaptured, true);
      window.removeEventListener("click", swallowWhileCaptured, true);
      window.removeEventListener("dblclick", swallowWhileCaptured, true);
      window.removeEventListener("dragstart", swallowWhileCaptured, true);
      window.removeEventListener("selectstart", swallowWhileCaptured, true);
      window.removeEventListener("wheel", swallowWhileCaptured, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [fireLaser, onClose]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = simRef.current;

      if (!finishedRef.current) {
        const moveDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (moveDir !== 0) {
          s.shipX = clamp(s.shipX + moveDir * 0.94 * dt, 0.06, 0.94);
        }

        if (now < s.overheatUntil) {
          const remainFrac = (s.overheatUntil - now) / ARCADE_OVERHEAT_MS;
          s.heat = clamp(remainFrac * 100, 0, 100);
        } else {
          if (overheatedRef.current) {
            overheatedRef.current = false;
            setOverheated(false);
          }
          if (now - s.lastShotAt > 140) {
            s.heat = Math.max(0, s.heat - 34 * dt);
          }
        }

        if (keysRef.current.fire) {
          fireLaser();
        }

        for (let bi = s.bolts.length - 1; bi >= 0; bi -= 1) {
          const bolt = s.bolts[bi];
          if (!bolt) continue;
          bolt.y -= (bolt.piercing ? 2.25 : 1.68) * dt;
          if (bolt.y < -0.06) {
            if (!bolt.piercing && !bolt.hitAny && s.accurateStreak > 0) {
              s.accurateStreak = 0;
              setRailCharge(0);
            }
            s.bolts.splice(bi, 1);
          }
        }

        const maxEnemyShots = Math.min(12, 4 + s.wave * 2);

        for (const inv of s.invaders) {
          inv.phase += dt * 3.2;
          inv.x += (inv.vx + Math.sin(inv.phase) * 0.055) * dt;
          if (inv.x <= 0.06) {
            inv.x = 0.06;
            inv.vx = Math.abs(inv.vx);
          } else if (inv.x >= 0.94) {
            inv.x = 0.94;
            inv.vx = -Math.abs(inv.vx);
          }
          inv.y += inv.vy * dt;

          if (inv.y > 0.04 && inv.y < 0.72) {
            inv.fireTimer -= dt;
            if (inv.fireTimer <= 0 && s.enemyShots.length < maxEnemyShots) {
              if (inv.kind === "scout") {
                const dx = s.shipX - inv.x;
                const dy = Math.max(0.18, 0.88 - inv.y);
                const aimVx = clamp((dx / dy) * 0.32, -0.22, 0.22);
                s.enemyShots.push({
                  x: inv.x,
                  y: inv.y + 0.03,
                  vx: aimVx,
                  vy: 0.44 + Math.min(0.16, s.wave * 0.025),
                  kind: "bolt",
                  age: 0,
                });
                inv.fireTimer = Math.max(1.35, 2.7 - s.wave * 0.16) + Math.random() * 1.4;
              } else if (inv.kind === "striker") {
                const vy = 0.46 + Math.min(0.16, s.wave * 0.024);
                s.enemyShots.push(
                  { x: inv.x - 0.015, y: inv.y + 0.03, vx: -0.17, vy, kind: "spread", age: 0 },
                  { x: inv.x + 0.015, y: inv.y + 0.03, vx: 0.17, vy, kind: "spread", age: 0 },
                );
                inv.fireTimer = Math.max(1.5, 3.0 - s.wave * 0.16) + Math.random() * 1.5;
              } else {
                const dx = s.shipX - inv.x;
                const dy = Math.max(0.2, 0.88 - inv.y);
                const aimVx = clamp((dx / dy) * 0.22, -0.14, 0.14);
                s.enemyShots.push({
                  x: inv.x,
                  y: inv.y + 0.04,
                  vx: aimVx,
                  vy: 0.36 + Math.min(0.14, s.wave * 0.02),
                  kind: "orb",
                  age: 0,
                });
                inv.fireTimer = Math.max(1.75, 3.3 - s.wave * 0.16) + Math.random() * 1.4;
              }
            }
          }
        }

        for (let ei = s.enemyShots.length - 1; ei >= 0; ei -= 1) {
          const shot = s.enemyShots[ei];
          if (!shot) continue;
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          shot.age += dt;
          if (shot.y > 1.06 || shot.x < -0.05 || shot.x > 1.05) {
            s.enemyShots.splice(ei, 1);
            continue;
          }
          const hitW = shot.kind === "orb" ? 0.027 : 0.02;
          const hitH = shot.kind === "orb" ? 0.038 : 0.03;
          if (
            now >= s.invulnUntil &&
            Math.abs(shot.x - s.shipX) <= hitW &&
            Math.abs(shot.y - 0.88) <= hitH
          ) {
            s.enemyShots.splice(ei, 1);
            s.lives -= 1;
            s.combo = 0;
            s.accurateStreak = 0;
            s.invulnUntil = now + 1350;
            s.shieldFlash = 0.48;
            setLives(s.lives);
            setCombo(0);
            setRailCharge(0);
            soundEngine.playQteMiss();
            pushCallout("Shield Hit!", "miss", s.shipX);
            for (let k = 0; k < 14; k += 1) {
              const ang = (Math.PI * 2 * k) / 14;
              const spd = 0.22 + Math.random() * 0.34;
              s.bursts.push({
                x: s.shipX,
                y: 0.88,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                color: "#fb7185",
                age: 0,
                life: 0.36,
              });
            }
            if (s.lives <= 0) {
              conclude(s.score, s.wave);
            }
          }
        }

        for (let bi = s.bolts.length - 1; bi >= 0; bi -= 1) {
          const bolt = s.bolts[bi];
          if (!bolt) continue;
          let removeBolt = false;
          for (let ii = s.invaders.length - 1; ii >= 0; ii -= 1) {
            const inv = s.invaders[ii];
            if (!inv || bolt.hitIds.has(inv.id)) continue;
            const hitX = bolt.piercing ? 0.054 : 0.044;
            if (Math.abs(bolt.x - inv.x) <= hitX && Math.abs(bolt.y - inv.y) <= 0.068) {
              bolt.hitIds.add(inv.id);
              bolt.hitAny = true;
              inv.hp -= bolt.piercing ? 2 : 1;

              if (!bolt.piercing) {
                const nextStreak = Math.min(3, s.accurateStreak + 1);
                if (nextStreak !== s.accurateStreak) {
                  s.accurateStreak = nextStreak;
                  setRailCharge(nextStreak);
                  if (nextStreak === 3) {
                    pushCallout("Rail Ready!", "perfect", s.shipX);
                  }
                }
                removeBolt = true;
              }

              const color = bolt.piercing
                ? "#38bdf8"
                : inv.kind === "cruiser"
                  ? "#f472b6"
                  : inv.kind === "striker"
                    ? "#fbbf24"
                    : "#7ff5d4";
              const burstCount = inv.hp <= 0 ? 12 : 5;
              for (let k = 0; k < burstCount; k += 1) {
                const ang = (Math.PI * 2 * k) / burstCount + Math.random() * 0.4;
                const spd = 0.18 + Math.random() * 0.35;
                s.bursts.push({
                  x: inv.x,
                  y: inv.y,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  color,
                  age: 0,
                  life: 0.32 + Math.random() * 0.18,
                });
              }

              if (inv.hp <= 0) {
                s.invaders.splice(ii, 1);
                s.combo += 1;
                const pts =
                  (inv.kind === "cruiser" ? 30 : inv.kind === "striker" ? 20 : 10) +
                  Math.min(20, s.combo * 2) +
                  (bolt.piercing ? 10 : 0);
                s.score += pts;
                setScore(s.score);
                setCombo(s.combo);
                soundEngine.playQteHit(s.combo);
                if (s.combo % 5 === 0) {
                  pushCallout(`${s.combo}x Combo`, "perfect", inv.x);
                }
                if (isPvp) {
                  onSendMatchEvent?.(game.furnitureId, "arcade", {
                    type: "arcade_score",
                    score: s.score,
                    wave: s.wave,
                  });
                }
              } else {
                soundEngine.playSlotTick(2);
              }

              if (removeBolt) break;
            }
          }
          if (removeBolt) {
            s.bolts.splice(bi, 1);
          }
        }

        for (let ii = s.invaders.length - 1; ii >= 0; ii -= 1) {
          const inv = s.invaders[ii];
          if (!inv) continue;
          if (inv.y >= 0.87) {
            s.invaders.splice(ii, 1);
            s.lives -= 1;
            s.combo = 0;
            s.accurateStreak = 0;
            s.shieldFlash = 0.35;
            setLives(s.lives);
            setCombo(0);
            setRailCharge(0);
            soundEngine.playQteMiss();
            pushCallout("Breach!", "miss", inv.x);
            if (s.lives <= 0) {
              conclude(s.score, s.wave);
            }
          }
        }

        if (s.invaders.length === 0 && !finishedRef.current) {
          s.wave += 1;
          setWave(s.wave);
          soundEngine.playArcadeCoin();
          const next = createInvaderWave(s.wave, s.nextId);
          s.invaders = next.items;
          s.nextId = next.nextId;
          s.enemyShots = [];
          s.waveBannerUntil = now + 1000;
          pushCallout(`Wave ${s.wave}`, "perfect", 0.5);
        }
      }

      if (heatFillRef.current) {
        heatFillRef.current.style.width = `${clamp(s.heat, 0, 100).toFixed(1)}%`;
        heatFillRef.current.dataset.level =
          now < s.overheatUntil ? "overheat" : s.heat >= 70 ? "hot" : s.heat >= 40 ? "warm" : "cool";
      }

      s.shieldFlash = Math.max(0, s.shieldFlash - dt);
      for (const p of s.bursts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.age += dt;
      }
      s.bursts = s.bursts.filter((p) => p.age < p.life);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const shieldY = h * 0.88;
            ctx.strokeStyle =
              s.shieldFlash > 0
                ? `rgba(248, 113, 113, ${0.5 + s.shieldFlash})`
                : "rgba(127, 245, 212, 0.34)";
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(16, shieldY);
            ctx.lineTo(w - 16, shieldY);
            ctx.stroke();
            ctx.setLineDash([]);

            for (const bolt of s.bolts) {
              const bx = bolt.x * w;
              const by = bolt.y * h;
              ctx.save();
              if (bolt.piercing) {
                ctx.shadowColor = "#38bdf8";
                ctx.shadowBlur = 22;
                ctx.fillStyle = "rgba(56, 189, 248, 0.38)";
                ctx.fillRect(bx - 6, by - 36, 12, 46);
                ctx.fillStyle = "#e0f2fe";
                ctx.fillRect(bx - 2.5, by - 34, 5, 42);
              } else {
                ctx.shadowColor = "#7ff5d4";
                ctx.shadowBlur = 12;
                ctx.fillStyle = "#eafff8";
                ctx.fillRect(bx - 2, by - 12, 4, 16);
              }
              ctx.restore();
            }

            for (const shot of s.enemyShots) {
              const ex = shot.x * w;
              const ey = shot.y * h;
              ctx.save();
              if (shot.kind === "orb") {
                const pulse = 6.5 + Math.sin(shot.age * 18) * 1.4;
                ctx.shadowColor = "#f43f5e";
                ctx.shadowBlur = 16;
                ctx.fillStyle = "#fb7185";
                ctx.beginPath();
                ctx.arc(ex, ey, pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#fff1f2";
                ctx.beginPath();
                ctx.arc(ex, ey, pulse * 0.45, 0, Math.PI * 2);
                ctx.fill();
              } else if (shot.kind === "spread") {
                ctx.shadowColor = "#fb923c";
                ctx.shadowBlur = 11;
                ctx.fillStyle = "#fdba74";
                ctx.beginPath();
                ctx.moveTo(ex, ey + 7);
                ctx.lineTo(ex + 4, ey - 4);
                ctx.lineTo(ex - 4, ey - 4);
                ctx.closePath();
                ctx.fill();
              } else {
                ctx.shadowColor = "#fbbf24";
                ctx.shadowBlur = 10;
                ctx.fillStyle = "#fde68a";
                ctx.fillRect(ex - 2, ey - 7, 4, 13);
              }
              ctx.restore();
            }

            for (const inv of s.invaders) {
              const ix = inv.x * w;
              const iy = inv.y * h;
              const color =
                inv.kind === "cruiser" ? "#f472b6" : inv.kind === "striker" ? "#fbbf24" : "#7ff5d4";
              const wing = Math.sin(inv.phase * 2.2) * 3;
              ctx.save();
              ctx.shadowColor = color;
              ctx.shadowBlur = 12;
              ctx.fillStyle = color;

              if (inv.kind === "cruiser") {
                ctx.beginPath();
                ctx.moveTo(ix, iy - 13);
                ctx.lineTo(ix + 18, iy - 2);
                ctx.lineTo(ix + 13, iy + 11);
                ctx.lineTo(ix - 13, iy + 11);
                ctx.lineTo(ix - 18, iy - 2);
                ctx.closePath();
                ctx.fill();
                if (inv.hp === 2) {
                  ctx.strokeStyle = "#ffffff";
                  ctx.lineWidth = 1.6;
                  ctx.stroke();
                }
              } else if (inv.kind === "striker") {
                ctx.beginPath();
                ctx.moveTo(ix, iy + 12);
                ctx.lineTo(ix + 14, iy - 8 + wing);
                ctx.lineTo(ix + 4, iy - 4);
                ctx.lineTo(ix, iy - 12);
                ctx.lineTo(ix - 4, iy - 4);
                ctx.lineTo(ix - 14, iy - 8 + wing);
                ctx.closePath();
                ctx.fill();
              } else {
                ctx.fillRect(ix - 12, iy - 6, 24, 11);
                ctx.fillRect(ix - 7, iy - 11, 14, 5);
                ctx.fillRect(ix - 15, iy - 1 + wing, 4, 7);
                ctx.fillRect(ix + 11, iy - 1 + wing, 4, 7);
              }

              ctx.fillStyle = "#081418";
              ctx.fillRect(ix - 6, iy - 3, 3.5, 3.5);
              ctx.fillRect(ix + 2.5, iy - 3, 3.5, 3.5);
              ctx.restore();
            }

            for (const burst of s.bursts) {
              const alpha = Math.max(0, 1 - burst.age / burst.life);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = burst.color;
              ctx.shadowColor = burst.color;
              ctx.shadowBlur = 8;
              ctx.fillRect(burst.x * w - 2.5, burst.y * h - 2.5, 5, 5);
              ctx.restore();
            }

            const sx = s.shipX * w;
            const sy = shieldY;
            const invuln = now < s.invulnUntil;
            const blinkHide = invuln && Math.floor(now / 70) % 2 === 0;
            if (!blinkHide) {
              ctx.save();
              const railArmed = s.accurateStreak >= 3;
              ctx.shadowColor = railArmed ? "#38bdf8" : "#7ff5d4";
              ctx.shadowBlur = railArmed ? 20 : 14;
              ctx.fillStyle = railArmed ? "#e0f2fe" : "#eafff8";
              ctx.beginPath();
              ctx.moveTo(sx, sy - 16);
              ctx.lineTo(sx + 15, sy + 7);
              ctx.lineTo(sx + 5, sy + 3);
              ctx.lineTo(sx, sy + 9);
              ctx.lineTo(sx - 5, sy + 3);
              ctx.lineTo(sx - 15, sy + 7);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = railArmed ? "#38bdf8" : "#22d3ee";
              ctx.beginPath();
              ctx.arc(sx, sy - 2, 3.2, 0, Math.PI * 2);
              ctx.fill();
              if (invuln) {
                ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(sx, sy - 2, 18, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
            }

            if (now < s.waveBannerUntil) {
              const alpha = Math.min(1, (s.waveBannerUntil - now) / 400);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = "#eafff8";
              ctx.font = "700 22px system-ui, sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(`WAVE ${s.wave}`, w / 2, h * 0.48);
              ctx.restore();
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [conclude, fireLaser, game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine]);

  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Arcade Defender"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-score">{score}</span>
          <span className="qte-hud-streak">W{wave}</span>
          {combo > 1 && <span className="qte-hud-name">{combo}x</span>}
          {rivalLabel && (
            <span className="qte-hud-name is-rival">
              {rivalLabel} {rivalScore}
            </span>
          )}
          <span className="qte-pips" aria-label={`${lives} shields left`}>
            {ARCADE_LIFE_SLOTS.map((slot) => (
              <span key={slot} className={`qte-pip ${slot < lives ? "is-life" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-pill is-capture">
            {trackingActive ? "RMB to free cursor" : "Click screen to capture"}
          </span>
        </>
      }
    >
      {trackingActive && doneSummary === null && (
        <div className="qte-capture-shield" aria-hidden="true" />
      )}
      <div className="qte-scene qte-arcade-scene">
        <div className={`qte-arcade-cabinet ${impactClass}`}>
          <div className="qte-arcade-bezel">
            <div
              ref={crtRef}
              className={`qte-arcade-crt qte-arcade-crt-shooter ${isFiring ? "is-flash" : ""} ${
                overheated ? "is-overheated" : ""
              } ${railCharge >= 3 ? "is-rail-ready" : ""}`}
            >
              <div className="qte-arcade-grid" aria-hidden="true" />
              <canvas ref={canvasRef} className="qte-arcade-canvas" />
              <div className="qte-arcade-scanlines" aria-hidden="true" />
              <div className="qte-arcade-glass" aria-hidden="true" />
            </div>
          </div>
          <div className="qte-arcade-console">
            <div className="qte-arcade-stick" aria-hidden="true">
              <span className="qte-arcade-stick-base" />
              <span
                className="qte-arcade-stick-ball"
                style={{ transform: `translateX(${stickTilt * 6}px)` }}
              />
            </div>
            <div className="qte-arcade-telemetry" aria-label="Weapon heat and rail charge">
              <div className={`qte-arcade-heat-track ${overheated ? "is-overheated" : ""}`}>
                <span ref={heatFillRef} className="qte-arcade-heat-fill" />
              </div>
              <div className="qte-arcade-rail-pips" aria-hidden="true">
                {ARCADE_RAIL_SLOTS.map((slot) => (
                  <span
                    key={slot}
                    className={`qte-arcade-rail-pip ${slot < railCharge ? "is-charged" : ""} ${
                      railCharge >= 3 ? "is-full" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              type="button"
              className={`qte-arcade-fire-btn ${isFiring ? "is-depressed" : ""} ${
                overheated ? "is-overheated" : ""
              } ${railCharge >= 3 ? "is-rail" : ""}`}
              onPointerDown={(e) => {
                e.preventDefault();
                fireLaser();
              }}
              tabIndex={-1}
              aria-label="Fire"
            />
          </div>
        </div>
        <div className="qte-floor-shadow qte-arcade-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

type PartySubGame = "duel" | "dice" | "bomb" | "memory";

function isPartySubGame(val: string): val is PartySubGame {
  return val === "duel" || val === "dice" || val === "bomb" || val === "memory";
}

const PARTY_SUBGAMES: ReadonlyArray<{ readonly id: PartySubGame; readonly label: string }> = [
  { id: "duel", label: "Quick Draw" },
  { id: "dice", label: "Liar's Dice" },
  { id: "bomb", label: "Fuse Pass" },
  { id: "memory", label: "Pattern Race" },
];

const PARTY_BOT_POOL: ReadonlyArray<{ readonly id: string; readonly name: string }> = [
  { id: "bot-kai", name: "Bot Kai" },
  { id: "bot-nova", name: "Bot Nova" },
];

interface PartySeat {
  readonly index: 0 | 1 | 2;
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly isSelf: boolean;
}

type PartySeatsTuple = readonly [PartySeat, PartySeat, PartySeat];

function buildPartySeats(roster: readonly LobbyMember[], myId: string): PartySeatsTuple {
  const entries: Array<{ readonly id: string; readonly name: string; readonly isBot: boolean }> = [];
  for (const m of roster.slice(0, 3)) {
    entries.push({ id: m.id, name: m.name, isBot: false });
  }
  let botIdx = 0;
  while (entries.length < 3) {
    const bot = PARTY_BOT_POOL[botIdx] ?? { id: `bot-${botIdx}`, name: `Bot ${botIdx + 1}` };
    entries.push({ id: bot.id, name: bot.name, isBot: true });
    botIdx += 1;
  }
  const s0 = entries[0]!;
  const s1 = entries[1]!;
  const s2 = entries[2]!;
  return [
    { index: 0, id: s0.id, name: s0.name, isBot: s0.isBot, isSelf: s0.id === myId },
    { index: 1, id: s1.id, name: s1.name, isBot: s1.isBot, isSelf: s1.id === myId },
    { index: 2, id: s2.id, name: s2.name, isBot: s2.isBot, isSelf: s2.id === myId },
  ];
}

interface PartyBoardProps {
  readonly furnitureId: string;
  readonly kind: "meeting_table" | "sofa";
  readonly seats: PartySeatsTuple;
  readonly mySeat: 0 | 1 | 2;
  readonly isHost: boolean;
  readonly sessionKey: string;
  readonly soundEngine: OfficeSoundEngine;
  readonly matchEvents: readonly MiniGameMatchEvent[] | undefined;
  readonly onSendMatchEvent: MiniGameQTEProps["onSendMatchEvent"];
  readonly onFinish: MiniGameQTEProps["onFinish"];
  readonly onClose: () => void;
  readonly subGameSelector: ReactNode;
}

type DuelPhase = "intro" | "waiting" | "draw" | "round_over";

interface DuelReaction {
  readonly seatIndex: 0 | 1 | 2;
  readonly name: string;
  readonly ms: number;
  readonly falseStart: boolean;
}

const DUEL_TARGET_WINS = 3;

function PartyDuelBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    seats,
    mySeat,
    isHost,
    sessionKey,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSelector,
  } = props;

  const [phase, setPhase] = useState<DuelPhase>("intro");
  const [wins, setWins] = useState<readonly [number, number, number]>([0, 0, 0]);
  const [roundResults, setRoundResults] = useState<readonly DuelReaction[]>([]);
  const [roundBanner, setRoundBanner] = useState("GET READY");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const finishedRef = useRef(false);
  const phaseRef = useRef<DuelPhase>("intro");
  const roundRef = useRef(1);
  const drawAtRef = useRef(0);
  const bestMsRef = useRef(9999);
  const myReactedRoundRef = useRef(0);
  const reactionsMapRef = useRef<Map<number, DuelReaction>>(new Map());
  const winsRef = useRef<[number, number, number]>([0, 0, 0]);
  const timersRef = useRef<number[]>([]);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss") => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x: 0.5 });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const conclude = useCallback(
    (finalWins: readonly [number, number, number], winnerSeat: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      const won = winnerSeat === mySeat;
      const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
      const bestText = bestMsRef.current < 9000 ? ` · ${bestMsRef.current}ms` : "";
      const summary = `${winnerName} wins Quick Draw (${finalWins[winnerSeat] ?? 3})${bestText}`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      const myPts = finalWins[mySeat] ?? 0;
      onFinish(
        furnitureId,
        myPts * 10 + (bestMsRef.current < 9000 ? Math.max(0, 500 - bestMsRef.current) : 0),
        won,
        summary,
      );
    },
    [clearTimers, furnitureId, mySeat, onFinish, soundEngine],
  );

  const startRoundRef = useRef<(nextRound: number, forcedDelayMs?: number) => void>(() => {});

  const applyRoundResult = useCallback(
    (winnerSeat: number, nextWins: readonly [number, number, number], broadcast: boolean) => {
      if (finishedRef.current || phaseRef.current === "round_over") return;
      clearTimers();
      phaseRef.current = "round_over";
      setPhase("round_over");
      winsRef.current = [nextWins[0], nextWins[1], nextWins[2]];
      setWins([nextWins[0], nextWins[1], nextWins[2]]);

      if (broadcast && isHost) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "duel_result",
          round: roundRef.current,
          winnerSeat,
          wins: [nextWins[0], nextWins[1], nextWins[2]],
        });
      }

      const list = Array.from(reactionsMapRef.current.values());
      list.sort((a, b) => {
        if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
        return a.ms - b.ms;
      });
      setRoundResults(list);

      if (winnerSeat < 0 || winnerSeat > 2) {
        setRoundBanner("NO DRAW");
        pushCallout("Tie", "miss");
      } else {
        const winnerRes = reactionsMapRef.current.get(winnerSeat);
        const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
        const msText = winnerRes && !winnerRes.falseStart ? `${winnerRes.ms}ms` : "WIN";
        if (winnerSeat === mySeat) {
          setRoundBanner(`${msText} · YOU WIN`);
          pushCallout(`${msText}!`, "perfect");
          soundEngine.playQteHit((nextWins[mySeat] ?? 1) + 3);
        } else {
          setRoundBanner(`${winnerName} · ${msText}`);
          pushCallout(`${winnerName} +1`, "miss");
          soundEngine.playQteMiss();
        }
      }

      const matchWinner = nextWins.findIndex((w) => w >= DUEL_TARGET_WINS);
      if (matchWinner >= 0) {
        schedule(() => conclude(nextWins, matchWinner), 950);
        return;
      }

      const nextRound = roundRef.current + 1;
      schedule(() => {
        if (isHost) {
          startRoundRef.current(nextRound);
        } else {
          roundRef.current = nextRound;
          phaseRef.current = "intro";
          setPhase("intro");
          setRoundBanner("WAIT...");
        }
      }, 1450);
    },
    [clearTimers, conclude, furnitureId, isHost, kind, mySeat, onSendMatchEvent, pushCallout, schedule, soundEngine],
  );

  const resolveRoundAsHost = useCallback(() => {
    if (!isHost || finishedRef.current || phaseRef.current === "round_over") return;
    const list = Array.from(reactionsMapRef.current.values());
    list.sort((a, b) => {
      if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
      return a.ms - b.ms;
    });
    const winner = list[0];
    const nextWins: [number, number, number] = [winsRef.current[0], winsRef.current[1], winsRef.current[2]];
    let winnerSeat = -1;
    if (winner && !winner.falseStart) {
      winnerSeat = winner.seatIndex;
      nextWins[winner.seatIndex] += 1;
    }
    applyRoundResult(winnerSeat, nextWins, true);
  }, [applyRoundResult, isHost]);

  const recordReaction = useCallback(
    (reaction: DuelReaction) => {
      const targetRound = roundRef.current;
      if (reactionsMapRef.current.has(reaction.seatIndex)) return;
      reactionsMapRef.current.set(reaction.seatIndex, reaction);
      const list = Array.from(reactionsMapRef.current.values());
      list.sort((a, b) => {
        if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
        return a.ms - b.ms;
      });
      setRoundResults(list);

      if (isHost) {
        if (list.length >= 3) {
          resolveRoundAsHost();
        } else if (!reaction.falseStart) {
          schedule(() => {
            if (roundRef.current === targetRound && phaseRef.current !== "round_over") {
              resolveRoundAsHost();
            }
          }, 1250);
        }
      }
    },
    [isHost, resolveRoundAsHost, schedule],
  );

  const startRound = useCallback(
    (nextRound: number, forcedDelayMs?: number) => {
      if (finishedRef.current) return;
      clearTimers();
      roundRef.current = nextRound;
      reactionsMapRef.current = new Map();
      setRoundResults([]);
      myReactedRoundRef.current = 0;
      phaseRef.current = "waiting";
      setPhase("waiting");
      setRoundBanner("WAIT...");

      const fireDelay = forcedDelayMs ?? Math.round(1450 + Math.random() * 2150);

      if (isHost && forcedDelayMs === undefined) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "duel_round",
          round: nextRound,
          fireAtOffsetMs: fireDelay,
          wins: [winsRef.current[0], winsRef.current[1], winsRef.current[2]],
        });

        for (const seat of seatsRef.current) {
          if (!seat.isBot) continue;
          if (fireDelay > 1700 && Math.random() < 0.12) {
            const earlyOffset = Math.max(450, Math.round(fireDelay - (240 + Math.random() * 440)));
            schedule(() => {
              if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "waiting") return;
              onSendMatchEvent?.(furnitureId, kind, {
                type: "duel_react",
                round: nextRound,
                seatIndex: seat.index,
                ms: 9999,
                falseStart: true,
              });
              recordReaction({
                seatIndex: seat.index,
                name: seat.name,
                ms: 9999,
                falseStart: true,
              });
            }, earlyOffset);
          }
        }
      }

      schedule(() => {
        if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "waiting") {
          return;
        }
        drawAtRef.current = performance.now();
        phaseRef.current = "draw";
        setPhase("draw");
        setRoundBanner("DRAW!");
        soundEngine.playArcadeCoin();

        if (isHost) {
          for (const seat of seatsRef.current) {
            if (!seat.isBot) continue;
            if (reactionsMapRef.current.has(seat.index)) continue;
            const slipUp = Math.random() < 0.14;
            const botMs = slipUp
              ? Math.round(510 + Math.random() * 75)
              : Math.round(210 + Math.random() * 280);
            schedule(() => {
              if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "draw") return;
              onSendMatchEvent?.(furnitureId, kind, {
                type: "duel_react",
                round: nextRound,
                seatIndex: seat.index,
                ms: botMs,
                falseStart: false,
              });
              recordReaction({
                seatIndex: seat.index,
                name: seat.name,
                ms: botMs,
                falseStart: false,
              });
            }, botMs);
          }

          schedule(() => {
            if (roundRef.current === nextRound && phaseRef.current === "draw") {
              resolveRoundAsHost();
            }
          }, 2400);
        }
      }, fireDelay);
    },
    [clearTimers, furnitureId, isHost, kind, onSendMatchEvent, recordReaction, resolveRoundAsHost, schedule, soundEngine],
  );

  startRoundRef.current = startRound;

  useEffect(() => {
    finishedRef.current = false;
    winsRef.current = [0, 0, 0];
    bestMsRef.current = 9999;
    setWins([0, 0, 0]);
    setDoneSummary(null);
    setCallout(null);
    roundRef.current = 1;
    phaseRef.current = "intro";
    setPhase("intro");
    setRoundBanner("GET READY");

    if (isHost) {
      schedule(() => {
        if (phaseRef.current === "intro" && roundRef.current === 1) {
          startRound(1);
        }
      }, 520);
    }

    return () => {
      clearTimers();
    };
  }, [clearTimers, furnitureId, isHost, schedule, sessionKey, startRound]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const type = readString(ev.payload, "type");
      if (type === "duel_round" && !isHost) {
        const evRound = readNumber(ev.payload, "round");
        const offsetMs = readNumber(ev.payload, "fireAtOffsetMs");
        const evWins = readNumberArray(ev.payload, "wins");
        if (evWins && evWins.length === 3) {
          winsRef.current = [evWins[0] ?? 0, evWins[1] ?? 0, evWins[2] ?? 0];
          setWins([winsRef.current[0], winsRef.current[1], winsRef.current[2]]);
        }
        if (evRound !== null && offsetMs !== null) {
          startRound(Math.trunc(evRound), clamp(Math.trunc(offsetMs), 600, 4200));
        }
      } else if (type === "duel_react") {
        const evRound = readNumber(ev.payload, "round");
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const ms = readNumber(ev.payload, "ms");
        const falseStart = readBoolean(ev.payload, "falseStart");
        if (evRound === null || seatIndex === null || ms === null || falseStart === null) continue;
        if (Math.trunc(evRound) !== roundRef.current) continue;
        const si = Math.trunc(seatIndex);
        if (si !== 0 && si !== 1 && si !== 2) continue;
        if (si === mySeat) continue;
        recordReaction({
          seatIndex: si,
          name: seatsRef.current[si].name,
          ms: Math.trunc(ms),
          falseStart,
        });
      } else if (type === "duel_result" && !isHost) {
        const winnerSeat = readNumber(ev.payload, "winnerSeat");
        const evWins = readNumberArray(ev.payload, "wins");
        if (winnerSeat !== null && evWins && evWins.length === 3) {
          applyRoundResult(
            Math.trunc(winnerSeat),
            [evWins[0] ?? 0, evWins[1] ?? 0, evWins[2] ?? 0],
            false,
          );
        }
      }
    }
  }, [applyRoundResult, furnitureId, isHost, kind, matchEvents, mySeat, recordReaction, startRound]);

  const handleDrawClick = useCallback(() => {
    if (finishedRef.current) return;
    const currentPhase = phaseRef.current;
    const currentRound = roundRef.current;
    if (currentPhase !== "waiting" && currentPhase !== "draw") return;
    if (myReactedRoundRef.current === currentRound) return;

    soundEngine.unlock();
    myReactedRoundRef.current = currentRound;

    if (currentPhase === "waiting") {
      soundEngine.playQteMiss();
      setRoundBanner("FALSE START!");
      pushCallout("False Start!", "miss");
      onSendMatchEvent?.(furnitureId, kind, {
        type: "duel_react",
        round: currentRound,
        seatIndex: mySeat,
        ms: 9999,
        falseStart: true,
      });
      recordReaction({
        seatIndex: mySeat,
        name: seatsRef.current[mySeat].name,
        ms: 9999,
        falseStart: true,
      });
      return;
    }

    const ms = Math.max(1, Math.round(performance.now() - drawAtRef.current));
    bestMsRef.current = Math.min(bestMsRef.current, ms);
    soundEngine.playQteHit(4);
    setRoundBanner(`${ms}ms`);
    onSendMatchEvent?.(furnitureId, kind, {
      type: "duel_react",
      round: currentRound,
      seatIndex: mySeat,
      ms,
      falseStart: false,
    });
    recordReaction({
      seatIndex: mySeat,
      name: seatsRef.current[mySeat].name,
      ms,
      falseStart: false,
    });
  }, [furnitureId, kind, mySeat, onSendMatchEvent, pushCallout, recordReaction, soundEngine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          onClose();
        } else {
          handleDrawClick();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [handleDrawClick, onClose]);

  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";
  const pips = [0, 1, 2];

  return (
    <GameShell
      label="Quick Draw 3P"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          {seats.map((seat) => (
            <span
              key={seat.id}
              className={`qte-party-hud-seat ${seat.isSelf ? "is-self" : ""}`}
            >
              <span className={`qte-hud-name ${seat.isSelf ? "" : "is-rival"}`}>{seat.name}</span>
              <span className="qte-hud-score">{wins[seat.index]}</span>
            </span>
          ))}
        </>
      }
    >
      {subGameSelector}
      <div
        className="qte-scene qte-duel-scene"
        onPointerDown={(e) => {
          if (doneSummary) return;
          e.preventDefault();
          handleDrawClick();
        }}
      >
        <div className={`qte-duel-table qte-duel-showdown ${impactClass} is-phase-${phase}`}>
          <div className="qte-duel-apron" aria-hidden="true" />
          <div className="qte-duel-wood-sheen" aria-hidden="true" />
          <div className="qte-party-seat-strip">
            {seats.map((seat) => {
              const res = roundResults.find((r) => r.seatIndex === seat.index);
              return (
                <div
                  key={seat.id}
                  className={`qte-party-seat-badge ${seat.isSelf ? "is-self" : ""} ${
                    res?.falseStart ? "is-fault" : ""
                  }`}
                >
                  <span className="qte-party-seat-name">{seat.name}</span>
                  <span className="qte-pips" aria-hidden="true">
                    {pips.map((pip) => (
                      <span
                        key={pip}
                        className={`qte-pip ${
                          pip < wins[seat.index] ? (seat.isSelf ? "is-player" : "is-rival") : ""
                        }`}
                      />
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="qte-duel-brass-stage">
            <div className={`qte-duel-medallion is-phase-${phase}`}>
              <span className="qte-duel-flare" aria-hidden="true" />
              <span className="qte-duel-ring-inner">
                <span className="qte-duel-signal">{roundBanner}</span>
              </span>
            </div>
            {roundResults.length > 0 && (
              <div className="qte-duel-chips">
                {roundResults.map((res, idx) => (
                  <span
                    key={res.seatIndex}
                    className={`qte-duel-chip ${idx === 0 && !res.falseStart ? "is-winner" : ""} ${
                      res.falseStart ? "is-fault" : ""
                    }`}
                  >
                    {res.name} · {res.falseStart ? "FAULT" : `${res.ms}ms`}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="qte-floor-shadow qte-duel-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

const DIE_PIP_COORDS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[16, 16]],
  2: [
    [9, 9],
    [23, 23],
  ],
  3: [
    [9, 9],
    [16, 16],
    [23, 23],
  ],
  4: [
    [9, 9],
    [23, 9],
    [9, 23],
    [23, 23],
  ],
  5: [
    [9, 9],
    [23, 9],
    [16, 16],
    [9, 23],
    [23, 23],
  ],
  6: [
    [9, 8],
    [23, 8],
    [9, 16],
    [23, 16],
    [9, 24],
    [23, 24],
  ],
};

function DieFaceSvg(props: { readonly face: number; readonly highlight?: boolean; readonly compact?: boolean }) {
  const { face, highlight = false, compact = false } = props;
  const pips = DIE_PIP_COORDS[clamp(Math.trunc(face), 1, 6)] ?? DIE_PIP_COORDS[1]!;
  return (
    <svg
      className={`qte-die-svg ${highlight ? "is-match" : ""} ${compact ? "is-compact" : ""}`}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="7"
        fill={highlight ? "#fef08a" : "#fbf5e6"}
        stroke={highlight ? "#d97706" : "#8c6b43"}
        strokeWidth="2"
      />
      {pips.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={face === 1 ? 3.5 : 2.6}
          fill={face === 1 ? "#b91c1c" : "#1f150e"}
        />
      ))}
    </svg>
  );
}

interface DiceBid {
  readonly qty: number;
  readonly face: number;
  readonly seat: 0 | 1 | 2;
}

interface DiceGameState {
  readonly round: number;
  readonly hands: readonly [readonly number[], readonly number[], readonly number[]];
  readonly turnSeat: 0 | 1 | 2;
  readonly bid: DiceBid | null;
  readonly phase: "bidding" | "reveal";
  readonly revealText: string | null;
  readonly loserSeat: number | null;
  readonly winnerSeat: number | null;
}

function rollDiceList(count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(1 + Math.floor(Math.random() * 6));
  }
  return out;
}

function nextAliveSeat(counts: readonly [number, number, number], from: 0 | 1 | 2): 0 | 1 | 2 {
  for (let step = 1; step <= 3; step += 1) {
    const idx = ((from + step) % 3) as 0 | 1 | 2;
    if (counts[idx] > 0) return idx;
  }
  return from;
}

function isLegalDiceRaise(bid: DiceBid | null, qty: number, face: number, totalDice: number): boolean {
  if (qty < 1 || qty > totalDice || face < 1 || face > 6) return false;
  if (!bid) return true;
  return qty > bid.qty || (qty === bid.qty && face > bid.face);
}

function computeMinRaise(bid: DiceBid | null, totalDice: number): { readonly qty: number; readonly face: number } {
  if (!bid) return { qty: 1, face: 4 };
  if (bid.face < 6) return { qty: bid.qty, face: bid.face + 1 };
  return { qty: Math.min(totalDice, bid.qty + 1), face: 1 };
}

function chooseBotDiceMove(
  state: DiceGameState,
  botSeat: 0 | 1 | 2,
): { readonly action: "bid"; readonly qty: number; readonly face: number } | { readonly action: "liar" } {
  const ownHand = state.hands[botSeat];
  const totalDice = state.hands[0].length + state.hands[1].length + state.hands[2].length;
  const bid = state.bid;
  const minRaise = computeMinRaise(bid, totalDice);
  const canRaise = isLegalDiceRaise(bid, minRaise.qty, minRaise.face, totalDice);

  if (bid) {
    if (!canRaise) return { action: "liar" };
    const ownMatches = ownHand.filter((d) => d === bid.face).length;
    const unknownDice = totalDice - ownHand.length;
    const expected = ownMatches + unknownDice / 6;

    if (bid.qty <= expected + 0.45 && Math.random() < 0.18) {
      return { action: "liar" };
    }
    if (bid.qty > expected + 1.05) {
      if (Math.random() < 0.16) {
        return { action: "bid", qty: minRaise.qty, face: minRaise.face };
      }
      return { action: "liar" };
    }
    if (bid.qty > expected + 0.65 && Math.random() < 0.42) {
      return { action: "liar" };
    }
  }

  if (Math.random() < 0.2) {
    const bluffFace = 1 + Math.floor(Math.random() * 6);
    const baseQty = bid ? (bluffFace > bid.face ? bid.qty : bid.qty + 1) : 1 + Math.floor(Math.random() * 2);
    const extraJump = Math.random() < 0.35 ? 1 : 0;
    const bluffQty = clamp(baseQty + extraJump, 1, totalDice);
    if (isLegalDiceRaise(bid, bluffQty, bluffFace, totalDice)) {
      return { action: "bid", qty: bluffQty, face: bluffFace };
    }
  }

  let bestFace = 1 + Math.floor(Math.random() * 6);
  let bestCount = -1;
  for (let f = 1; f <= 6; f += 1) {
    const cnt = ownHand.filter((d) => d === f).length;
    if (cnt > bestCount || (cnt === bestCount && Math.random() < 0.4)) {
      bestCount = cnt;
      bestFace = f;
    }
  }

  const desiredQty = bid
    ? bestFace > bid.face
      ? bid.qty
      : bid.qty + 1
    : Math.max(1, bestCount);

  if (isLegalDiceRaise(bid, desiredQty, bestFace, totalDice)) {
    return { action: "bid", qty: desiredQty, face: bestFace };
  }
  return canRaise ? { action: "bid", qty: minRaise.qty, face: minRaise.face } : { action: "liar" };
}

function PartyDiceBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    seats,
    mySeat,
    isHost,
    sessionKey,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSelector,
  } = props;

  const [state, setState] = useState<DiceGameState>(() => ({
    round: 1,
    hands: [rollDiceList(3), rollDiceList(3), rollDiceList(3)],
    turnSeat: 0,
    bid: null,
    phase: "bidding",
    revealText: null,
    loserSeat: null,
    winnerSeat: null,
  }));
  const [draftQty, setDraftQty] = useState(1);
  const [draftFace, setDraftFace] = useState(4);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const stateRef = useRef(state);
  stateRef.current = state;
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss") => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x: 0.5 });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const broadcastState = useCallback(
    (next: DiceGameState) => {
      onSendMatchEvent?.(furnitureId, kind, {
        type: "dice_state",
        round: next.round,
        hands: [Array.from(next.hands[0]), Array.from(next.hands[1]), Array.from(next.hands[2])],
        turnSeat: next.turnSeat,
        bidQty: next.bid ? next.bid.qty : 0,
        bidFace: next.bid ? next.bid.face : 0,
        bidSeat: next.bid ? next.bid.seat : -1,
        phase: next.phase,
        revealText: next.revealText ?? "",
        loserSeat: next.loserSeat ?? -1,
        winnerSeat: next.winnerSeat ?? -1,
      });
    },
    [furnitureId, kind, onSendMatchEvent],
  );

  const conclude = useCallback(
    (winnerSeat: number, myDiceLeft: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      const won = winnerSeat === mySeat;
      const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
      const summary = `${winnerName} wins Liar's Dice!`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(furnitureId, won ? 45 + myDiceLeft * 10 : Math.max(5, myDiceLeft * 5), won, summary);
    },
    [clearTimers, furnitureId, mySeat, onFinish, soundEngine],
  );

  const applyHostAction = useCallback(
    (seatIndex: 0 | 1 | 2, action: "bid" | "liar", qty: number, face: number) => {
      if (!isHost || finishedRef.current) return;
      const cur = stateRef.current;
      if (cur.phase !== "bidding" || cur.turnSeat !== seatIndex) return;

      const counts: [number, number, number] = [cur.hands[0].length, cur.hands[1].length, cur.hands[2].length];
      const totalDice = counts[0] + counts[1] + counts[2];

      if (action === "bid") {
        if (!isLegalDiceRaise(cur.bid, qty, face, totalDice)) return;
        const nextTurn = nextAliveSeat(counts, seatIndex);
        const next: DiceGameState = {
          ...cur,
          bid: { qty, face, seat: seatIndex },
          turnSeat: nextTurn,
        };
        stateRef.current = next;
        setState(next);
        soundEngine.playChessMove();
        pushCallout(`${seatsRef.current[seatIndex].name}: ${qty}×${face}`, "good");
        broadcastState(next);
        return;
      }

      if (!cur.bid) return;
      const allDice = [...cur.hands[0], ...cur.hands[1], ...cur.hands[2]];
      const actualCount = allDice.filter((d) => d === cur.bid!.face).length;
      const bidHeld = actualCount >= cur.bid.qty;
      const loserSeat: 0 | 1 | 2 = bidHeld ? seatIndex : cur.bid.seat;
      const loserName = seatsRef.current[loserSeat].name;
      const revealText = `${actualCount} × [${cur.bid.face}] on table · ${loserName} −1`;

      const nextCounts: [number, number, number] = [counts[0], counts[1], counts[2]];
      nextCounts[loserSeat] = Math.max(0, nextCounts[loserSeat] - 1);
      const aliveSeats = ([0, 1, 2] as const).filter((idx) => nextCounts[idx] > 0);
      const matchWinner = aliveSeats.length === 1 ? aliveSeats[0]! : null;

      const revealState: DiceGameState = {
        ...cur,
        phase: "reveal",
        revealText,
        loserSeat,
        winnerSeat: matchWinner,
      };
      stateRef.current = revealState;
      setState(revealState);
      if (loserSeat === mySeat) {
        soundEngine.playQteMiss();
        pushCallout("Caught! −1 die", "miss");
      } else {
        soundEngine.playQteHit(4);
        pushCallout(`${loserName} −1 die!`, "perfect");
      }
      broadcastState(revealState);

      if (matchWinner !== null) {
        schedule(() => conclude(matchWinner, nextCounts[mySeat]), 2200);
        return;
      }

      schedule(() => {
        if (finishedRef.current) return;
        const starter: 0 | 1 | 2 =
          nextCounts[loserSeat] > 0 ? loserSeat : nextAliveSeat(nextCounts, loserSeat);
        const nextRoundState: DiceGameState = {
          round: cur.round + 1,
          hands: [rollDiceList(nextCounts[0]), rollDiceList(nextCounts[1]), rollDiceList(nextCounts[2])],
          turnSeat: starter,
          bid: null,
          phase: "bidding",
          revealText: null,
          loserSeat: null,
          winnerSeat: null,
        };
        stateRef.current = nextRoundState;
        setState(nextRoundState);
        soundEngine.playSlotSpinStart();
        broadcastState(nextRoundState);
      }, 2600);
    },
    [broadcastState, conclude, isHost, mySeat, pushCallout, schedule, soundEngine],
  );

  useEffect(() => {
    clearTimers();
    finishedRef.current = false;
    setDoneSummary(null);
    setCallout(null);
    if (isHost) {
      const initial: DiceGameState = {
        round: 1,
        hands: [rollDiceList(3), rollDiceList(3), rollDiceList(3)],
        turnSeat: 0,
        bid: null,
        phase: "bidding",
        revealText: null,
        loserSeat: null,
        winnerSeat: null,
      };
      stateRef.current = initial;
      setState(initial);
      schedule(() => broadcastState(initial), 160);
    }
    return () => clearTimers();
  }, [broadcastState, clearTimers, furnitureId, isHost, schedule, sessionKey]);

  useEffect(() => {
    const totalDice = state.hands[0].length + state.hands[1].length + state.hands[2].length;
    const min = computeMinRaise(state.bid, Math.max(1, totalDice));
    setDraftQty(min.qty);
    setDraftFace(min.face);
  }, [state.bid, state.hands, state.round]);

  useEffect(() => {
    if (!isHost || finishedRef.current || state.phase !== "bidding") return;
    const activeSeat = seats[state.turnSeat];
    if (!activeSeat.isBot) return;

    const thinkMs = Math.round(850 + Math.random() * 650);
    const id = schedule(() => {
      if (finishedRef.current) return;
      const cur = stateRef.current;
      if (cur.phase !== "bidding" || cur.turnSeat !== activeSeat.index) return;
      const move = chooseBotDiceMove(cur, activeSeat.index);
      if (move.action === "liar") {
        applyHostAction(activeSeat.index, "liar", 0, 0);
      } else {
        applyHostAction(activeSeat.index, "bid", move.qty, move.face);
      }
    }, thinkMs);

    return () => {
      window.clearTimeout(id);
      timersRef.current = timersRef.current.filter((t) => t !== id);
    };
  }, [applyHostAction, isHost, schedule, seats, state.bid, state.phase, state.round, state.turnSeat]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const type = readString(ev.payload, "type");
      if (type === "dice_state" && !isHost) {
        const round = readNumber(ev.payload, "round");
        const hands = readNestedNumberArrays(ev.payload, "hands");
        const turnSeat = readNumber(ev.payload, "turnSeat");
        const bidQty = readNumber(ev.payload, "bidQty") ?? 0;
        const bidFace = readNumber(ev.payload, "bidFace") ?? 0;
        const bidSeat = readNumber(ev.payload, "bidSeat") ?? -1;
        const phaseRaw = readString(ev.payload, "phase");
        const revealText = readString(ev.payload, "revealText");
        const loserSeat = readNumber(ev.payload, "loserSeat") ?? -1;
        const winnerSeat = readNumber(ev.payload, "winnerSeat") ?? -1;

        if (round === null || !hands || hands.length !== 3 || turnSeat === null) continue;
        const ts = Math.trunc(turnSeat);
        if (ts !== 0 && ts !== 1 && ts !== 2) continue;
        const bs = Math.trunc(bidSeat);
        const bid: DiceBid | null =
          bidQty > 0 && bidFace >= 1 && bidFace <= 6 && (bs === 0 || bs === 1 || bs === 2)
            ? { qty: Math.trunc(bidQty), face: Math.trunc(bidFace), seat: bs }
            : null;
        const next: DiceGameState = {
          round: Math.trunc(round),
          hands: [hands[0] ?? [], hands[1] ?? [], hands[2] ?? []],
          turnSeat: ts,
          bid,
          phase: phaseRaw === "reveal" ? "reveal" : "bidding",
          revealText: revealText && revealText.length > 0 ? revealText : null,
          loserSeat: loserSeat >= 0 ? Math.trunc(loserSeat) : null,
          winnerSeat: winnerSeat >= 0 ? Math.trunc(winnerSeat) : null,
        };
        stateRef.current = next;
        setState(next);
        if (next.phase === "reveal") {
          if (next.loserSeat === mySeat) {
            soundEngine.playQteMiss();
          } else {
            soundEngine.playQteHit(4);
          }
          if (next.winnerSeat !== null) {
            const myCount = Math.max(0, next.hands[mySeat].length - (next.loserSeat === mySeat ? 1 : 0));
            schedule(() => conclude(next.winnerSeat!, myCount), 2200);
          }
        } else {
          soundEngine.playChessMove();
        }
      } else if (type === "dice_action" && isHost) {
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const action = readString(ev.payload, "action");
        const qty = readNumber(ev.payload, "qty") ?? 0;
        const face = readNumber(ev.payload, "face") ?? 0;
        if (seatIndex === null || (action !== "bid" && action !== "liar")) continue;
        const si = Math.trunc(seatIndex);
        if (si !== 0 && si !== 1 && si !== 2) continue;
        applyHostAction(si, action, Math.trunc(qty), Math.trunc(face));
      }
    }
  }, [applyHostAction, conclude, furnitureId, isHost, kind, matchEvents, mySeat, schedule, soundEngine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const totalDice = state.hands[0].length + state.hands[1].length + state.hands[2].length;
  const isMyTurn = !doneSummary && state.phase === "bidding" && state.turnSeat === mySeat && state.hands[mySeat].length > 0;
  const canBidDraft = isMyTurn && isLegalDiceRaise(state.bid, draftQty, draftFace, totalDice);

  const submitBid = () => {
    if (!canBidDraft) return;
    soundEngine.unlock();
    if (isHost) {
      applyHostAction(mySeat, "bid", draftQty, draftFace);
    } else {
      onSendMatchEvent?.(furnitureId, kind, {
        type: "dice_action",
        round: state.round,
        seatIndex: mySeat,
        action: "bid",
        qty: draftQty,
        face: draftFace,
      });
    }
  };

  const submitLiar = () => {
    if (!isMyTurn || !state.bid) return;
    soundEngine.unlock();
    if (isHost) {
      applyHostAction(mySeat, "liar", 0, 0);
    } else {
      onSendMatchEvent?.(furnitureId, kind, {
        type: "dice_action",
        round: state.round,
        seatIndex: mySeat,
        action: "liar",
        qty: 0,
        face: 0,
      });
    }
  };

  const rivalSeats: readonly [PartySeat, PartySeat] = [
    seats[((mySeat + 1) % 3) as 0 | 1 | 2],
    seats[((mySeat + 2) % 3) as 0 | 1 | 2],
  ];
  const myHand = state.hands[mySeat];
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Liar's Dice 3P"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          {seats.map((seat) => (
            <span
              key={seat.id}
              className={`qte-party-hud-seat ${seat.isSelf ? "is-self" : ""} ${
                state.turnSeat === seat.index && state.phase === "bidding" ? "is-turn" : ""
              }`}
            >
              <span className={`qte-hud-name ${seat.isSelf ? "" : "is-rival"}`}>{seat.name}</span>
              <span className="qte-hud-score">{state.hands[seat.index].length}</span>
            </span>
          ))}
        </>
      }
    >
      {subGameSelector}
      <div className="qte-scene qte-party-scene">
        <div className={`qte-duel-table qte-party-table qte-dice-table ${impactClass}`}>
          <div className="qte-duel-apron" aria-hidden="true" />
          <div className="qte-duel-wood-sheen" aria-hidden="true" />

          <div className="qte-dice-rivals">
            {rivalSeats.map((rival) => {
              const hand = state.hands[rival.index];
              const active = state.turnSeat === rival.index && state.phase === "bidding";
              const lost = state.phase === "reveal" && state.loserSeat === rival.index;
              return (
                <div
                  key={rival.id}
                  className={`qte-dice-station ${active ? "is-turn" : ""} ${lost ? "is-loser" : ""} ${
                    hand.length === 0 ? "is-out" : ""
                  }`}
                >
                  <span className="qte-party-seat-name">
                    {rival.name} · {hand.length}
                  </span>
                  <div className="qte-dice-cup-zone">
                    <div className={`qte-dice-cup ${state.phase === "reveal" ? "is-lifted" : ""}`} aria-hidden="true">
                      <span className="qte-dice-cup-rim" />
                    </div>
                    <div className={`qte-dice-hand ${state.phase === "reveal" ? "is-visible" : ""}`}>
                      {hand.map((val, idx) => (
                        <DieFaceSvg
                          key={idx}
                          face={val}
                          highlight={state.phase === "reveal" && state.bid?.face === val}
                          compact
                        />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="qte-dice-center-plaque">
            {state.phase === "reveal" && state.revealText ? (
              <span className="qte-dice-verdict">{state.revealText}</span>
            ) : state.bid ? (
              <div className="qte-dice-bid-display">
                <span className="qte-dice-bid-owner">{seats[state.bid.seat].name}</span>
                <span className="qte-dice-bid-qty">{state.bid.qty} ×</span>
                <DieFaceSvg face={state.bid.face} highlight />
              </div>
            ) : (
              <span className="qte-dice-bid-open">{seats[state.turnSeat].name} opens</span>
            )}
          </div>

          <div className="qte-dice-self-dock">
            <div className="qte-dice-self-hand">
              {myHand.map((val, idx) => (
                <DieFaceSvg
                  key={idx}
                  face={val}
                  highlight={state.phase === "reveal" && state.bid?.face === val}
                />
              ))}
              {myHand.length === 0 && <span className="qte-dice-out-label">Out</span>}
            </div>

            {isMyTurn && (
              <div className="qte-dice-controls">
                <div className="qte-dice-stepper">
                  <button
                    type="button"
                    className="qte-table-btn is-mini"
                    onClick={() => setDraftQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="qte-dice-qty-val">{draftQty}</span>
                  <button
                    type="button"
                    className="qte-table-btn is-mini"
                    onClick={() => setDraftQty((q) => Math.min(totalDice, q + 1))}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <div className="qte-dice-faces">
                  {[1, 2, 3, 4, 5, 6].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`qte-dice-face-btn ${draftFace === f ? "is-selected" : ""}`}
                      onClick={() => setDraftFace(f)}
                      aria-label={`Face ${f}`}
                    >
                      <DieFaceSvg face={f} compact highlight={draftFace === f} />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="qte-table-btn is-primary"
                  disabled={!canBidDraft}
                  onClick={submitBid}
                >
                  Bid
                </button>
                <button
                  type="button"
                  className="qte-table-btn is-danger"
                  disabled={!state.bid}
                  onClick={submitLiar}
                >
                  Liar!
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="qte-floor-shadow qte-duel-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

interface BombGameState {
  readonly round: number;
  readonly holderSeat: 0 | 1 | 2;
  readonly hearts: readonly [number, number, number];
  readonly urgency: 0 | 1 | 2 | 3;
  readonly phase: "ticking" | "boom";
  readonly boomSeat: number | null;
  readonly winnerSeat: number | null;
  readonly trimmedThisHold: boolean;
}

function getNeighborSeat(
  hearts: readonly [number, number, number],
  from: 0 | 1 | 2,
  dir: -1 | 1,
): 0 | 1 | 2 {
  const first = (((from + dir) % 3) + 3) % 3 as 0 | 1 | 2;
  if (hearts[first] > 0) return first;
  const second = (((from + dir * 2) % 3) + 3) % 3 as 0 | 1 | 2;
  if (hearts[second] > 0) return second;
  return from;
}

function PartyBombBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    seats,
    mySeat,
    isHost,
    sessionKey,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSelector,
  } = props;

  const [state, setState] = useState<BombGameState>({
    round: 1,
    holderSeat: 0,
    hearts: [2, 2, 2],
    urgency: 0,
    phase: "ticking",
    boomSeat: null,
    winnerSeat: null,
    trimmedThisHold: false,
  });
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const stateRef = useRef(state);
  stateRef.current = state;
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const finishedRef = useRef(false);
  const fuseTotalRef = useRef(8000);
  const fuseRemainRef = useRef(8000);
  const catchLockUntilRef = useRef(0);
  const botActionTimerRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (botActionTimerRef.current !== null) {
      window.clearTimeout(botActionTimerRef.current);
      botActionTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss") => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x: 0.5 });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const broadcastState = useCallback(
    (next: BombGameState) => {
      onSendMatchEvent?.(furnitureId, kind, {
        type: "bomb_state",
        round: next.round,
        holderSeat: next.holderSeat,
        hearts: [next.hearts[0], next.hearts[1], next.hearts[2]],
        urgency: next.urgency,
        phase: next.phase,
        boomSeat: next.boomSeat ?? -1,
        winnerSeat: next.winnerSeat ?? -1,
        trimmedThisHold: next.trimmedThisHold,
      });
    },
    [furnitureId, kind, onSendMatchEvent],
  );

  const conclude = useCallback(
    (winnerSeat: number, hearts: readonly [number, number, number]) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      const won = winnerSeat === mySeat;
      const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
      const summary = `${winnerName} survived Fuse Pass!`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(furnitureId, won ? 45 + hearts[mySeat] * 10 : 10, won, summary);
    },
    [clearTimers, furnitureId, mySeat, onFinish, soundEngine],
  );

  const triggerBoomAsHost = useCallback(() => {
    if (!isHost || finishedRef.current) return;
    const cur = stateRef.current;
    if (cur.phase !== "ticking") return;
    if (botActionTimerRef.current !== null) {
      window.clearTimeout(botActionTimerRef.current);
      botActionTimerRef.current = null;
    }

    const victim = cur.holderSeat;
    const nextHearts: [number, number, number] = [cur.hearts[0], cur.hearts[1], cur.hearts[2]];
    nextHearts[victim] = Math.max(0, nextHearts[victim] - 1);
    const alive = ([0, 1, 2] as const).filter((i) => nextHearts[i] > 0);
    const winnerSeat = alive.length === 1 ? alive[0]! : null;

    const boomState: BombGameState = {
      ...cur,
      hearts: nextHearts,
      urgency: 3,
      phase: "boom",
      boomSeat: victim,
      winnerSeat,
    };
    stateRef.current = boomState;
    setState(boomState);
    soundEngine.playErrorSparkSound(0.95);
    pushCallout(`BOOM · ${seatsRef.current[victim].name}!`, victim === mySeat ? "miss" : "perfect");
    broadcastState(boomState);

    if (winnerSeat !== null) {
      schedule(() => conclude(winnerSeat, nextHearts), 1850);
      return;
    }

    schedule(() => {
      if (finishedRef.current) return;
      const starter: 0 | 1 | 2 =
        nextHearts[victim] > 0 ? victim : getNeighborSeat(nextHearts, victim, 1);
      const nextFuse = 5400 + Math.random() * 5200;
      fuseTotalRef.current = nextFuse;
      fuseRemainRef.current = nextFuse;
      catchLockUntilRef.current = performance.now() + 300;
      const nextRound: BombGameState = {
        round: cur.round + 1,
        holderSeat: starter,
        hearts: nextHearts,
        urgency: 0,
        phase: "ticking",
        boomSeat: null,
        winnerSeat: null,
        trimmedThisHold: false,
      };
      stateRef.current = nextRound;
      setState(nextRound);
      soundEngine.playArcadeCoin();
      broadcastState(nextRound);
    }, 1900);
  }, [broadcastState, conclude, isHost, mySeat, pushCallout, schedule, soundEngine]);

  const applyHostAction = useCallback(
    (seatIndex: 0 | 1 | 2, action: "pass_left" | "pass_right" | "trim") => {
      if (!isHost || finishedRef.current) return;
      const cur = stateRef.current;
      if (cur.phase !== "ticking" || cur.holderSeat !== seatIndex) return;

      if (action === "trim") {
        if (cur.trimmedThisHold) return;
        const shave = 700 + Math.random() * 450;
        fuseRemainRef.current -= shave;
        soundEngine.playEspressoSteam();
        if (fuseRemainRef.current <= 0) {
          triggerBoomAsHost();
          return;
        }
        const ratio = fuseRemainRef.current / fuseTotalRef.current;
        const urgency: 0 | 1 | 2 | 3 = ratio < 0.16 ? 3 : ratio < 0.36 ? 2 : ratio < 0.62 ? 1 : 0;
        const next: BombGameState = {
          ...cur,
          urgency,
          trimmedThisHold: true,
        };
        stateRef.current = next;
        setState(next);
        pushCallout(`${seatsRef.current[seatIndex].name} trimmed!`, "perfect");
        broadcastState(next);
        return;
      }

      const dir: -1 | 1 = action === "pass_left" ? -1 : 1;
      const target = getNeighborSeat(cur.hearts, seatIndex, dir);
      if (target === seatIndex) return;
      catchLockUntilRef.current = performance.now() + 260;
      const next: BombGameState = {
        ...cur,
        holderSeat: target,
        trimmedThisHold: false,
      };
      stateRef.current = next;
      setState(next);
      soundEngine.playPingPongRally();
      broadcastState(next);
    },
    [broadcastState, isHost, pushCallout, soundEngine, triggerBoomAsHost],
  );

  useEffect(() => {
    clearTimers();
    finishedRef.current = false;
    setDoneSummary(null);
    setCallout(null);
    if (isHost) {
      const startFuse = 5600 + Math.random() * 5000;
      fuseTotalRef.current = startFuse;
      fuseRemainRef.current = startFuse;
      catchLockUntilRef.current = performance.now() + 350;
      const starter = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const initial: BombGameState = {
        round: 1,
        holderSeat: starter,
        hearts: [2, 2, 2],
        urgency: 0,
        phase: "ticking",
        boomSeat: null,
        winnerSeat: null,
        trimmedThisHold: false,
      };
      stateRef.current = initial;
      setState(initial);
      schedule(() => broadcastState(initial), 160);
    }
    return () => clearTimers();
  }, [broadcastState, clearTimers, furnitureId, isHost, schedule, sessionKey]);

  useEffect(() => {
    if (!isHost) return;
    let prev = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dtMs = now - prev;
      prev = now;
      const cur = stateRef.current;
      if (finishedRef.current || cur.phase !== "ticking") return;
      fuseRemainRef.current -= dtMs;
      if (fuseRemainRef.current <= 0) {
        triggerBoomAsHost();
        return;
      }
      const ratio = fuseRemainRef.current / fuseTotalRef.current;
      const nextUrgency: 0 | 1 | 2 | 3 = ratio < 0.16 ? 3 : ratio < 0.36 ? 2 : ratio < 0.62 ? 1 : 0;
      if (nextUrgency !== cur.urgency) {
        const next: BombGameState = { ...cur, urgency: nextUrgency };
        stateRef.current = next;
        setState(next);
        soundEngine.playSlotTick(nextUrgency);
        broadcastState(next);
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [broadcastState, isHost, soundEngine, triggerBoomAsHost]);

  useEffect(() => {
    if (!isHost || finishedRef.current || state.phase !== "ticking") return;
    const holder = seats[state.holderSeat];
    if (!holder.isBot) return;

    if (botActionTimerRef.current !== null) {
      window.clearTimeout(botActionTimerRef.current);
      botActionTimerRef.current = null;
    }

    const wantsTrim = !state.trimmedThisHold && Math.random() < 0.24;
    if (wantsTrim) {
      const trimWait = Math.round(360 + Math.random() * 300);
      botActionTimerRef.current = window.setTimeout(() => {
        botActionTimerRef.current = null;
        applyHostAction(holder.index, "trim");
      }, trimWait);
      return;
    }

    const hesitate = Math.random() < 0.22;
    const passDelay = hesitate
      ? Math.round(1150 + Math.random() * 620)
      : Math.round(420 + Math.random() * 540);
    botActionTimerRef.current = window.setTimeout(() => {
      botActionTimerRef.current = null;
      const dir = Math.random() < 0.5 ? "pass_left" : "pass_right";
      applyHostAction(holder.index, dir);
    }, passDelay);

    return () => {
      if (botActionTimerRef.current !== null) {
        window.clearTimeout(botActionTimerRef.current);
        botActionTimerRef.current = null;
      }
    };
  }, [applyHostAction, isHost, seats, state.holderSeat, state.phase, state.round, state.trimmedThisHold]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const type = readString(ev.payload, "type");
      if (type === "bomb_state" && !isHost) {
        const round = readNumber(ev.payload, "round");
        const holderSeat = readNumber(ev.payload, "holderSeat");
        const hearts = readNumberArray(ev.payload, "hearts");
        const urgency = readNumber(ev.payload, "urgency");
        const phaseRaw = readString(ev.payload, "phase");
        const boomSeat = readNumber(ev.payload, "boomSeat") ?? -1;
        const winnerSeat = readNumber(ev.payload, "winnerSeat") ?? -1;
        const trimmedThisHold = readBoolean(ev.payload, "trimmedThisHold") ?? false;
        if (round === null || holderSeat === null || !hearts || hearts.length !== 3 || urgency === null) continue;
        const hs = Math.trunc(holderSeat);
        if (hs !== 0 && hs !== 1 && hs !== 2) continue;
        const u = clamp(Math.trunc(urgency), 0, 3) as 0 | 1 | 2 | 3;
        const next: BombGameState = {
          round: Math.trunc(round),
          holderSeat: hs,
          hearts: [hearts[0] ?? 0, hearts[1] ?? 0, hearts[2] ?? 0],
          urgency: u,
          phase: phaseRaw === "boom" ? "boom" : "ticking",
          boomSeat: boomSeat >= 0 ? Math.trunc(boomSeat) : null,
          winnerSeat: winnerSeat >= 0 ? Math.trunc(winnerSeat) : null,
          trimmedThisHold,
        };
        const prev = stateRef.current;
        if (hs === mySeat && prev.holderSeat !== mySeat) {
          catchLockUntilRef.current = performance.now() + 260;
        }
        stateRef.current = next;
        setState(next);
        if (next.phase === "boom" && prev.phase !== "boom") {
          soundEngine.playErrorSparkSound(0.95);
          if (next.winnerSeat !== null) {
            schedule(() => conclude(next.winnerSeat!, next.hearts), 1850);
          }
        } else if (next.holderSeat !== prev.holderSeat) {
          soundEngine.playPingPongRally();
        } else if (next.urgency !== prev.urgency) {
          soundEngine.playSlotTick(next.urgency);
        }
      } else if (type === "bomb_action" && isHost) {
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const action = readString(ev.payload, "action");
        if (seatIndex === null) continue;
        if (action !== "pass_left" && action !== "pass_right" && action !== "trim") continue;
        const si = Math.trunc(seatIndex);
        if (si !== 0 && si !== 1 && si !== 2) continue;
        applyHostAction(si, action);
      }
    }
  }, [applyHostAction, conclude, furnitureId, isHost, kind, matchEvents, mySeat, schedule, soundEngine]);

  const sendAction = useCallback(
    (action: "pass_left" | "pass_right" | "trim") => {
      if (finishedRef.current) return;
      const cur = stateRef.current;
      if (cur.phase !== "ticking" || cur.holderSeat !== mySeat) return;
      if (action !== "trim" && performance.now() < catchLockUntilRef.current) return;
      soundEngine.unlock();
      if (isHost) {
        applyHostAction(mySeat, action);
      } else {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "bomb_action",
          round: cur.round,
          seatIndex: mySeat,
          action,
        });
      }
    },
    [applyHostAction, furnitureId, isHost, kind, mySeat, onSendMatchEvent, soundEngine],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.repeat) return;
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        e.preventDefault();
        sendAction("pass_left");
      } else if (e.code === "KeyD" || e.code === "ArrowRight") {
        e.preventDefault();
        sendAction("pass_right");
      } else if (e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          onClose();
        } else {
          sendAction("trim");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose, sendAction]);

  const leftTarget = getNeighborSeat(state.hearts, mySeat, -1);
  const rightTarget = getNeighborSeat(state.hearts, mySeat, 1);
  const isHolding = !doneSummary && state.phase === "ticking" && state.holderSeat === mySeat;
  const holderPosPercent = state.holderSeat === 0 ? 18 : state.holderSeat === 1 ? 50 : 82;
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Fuse Pass 3P"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          {seats.map((seat) => (
            <span
              key={seat.id}
              className={`qte-party-hud-seat ${seat.isSelf ? "is-self" : ""} ${
                state.holderSeat === seat.index && state.phase === "ticking" ? "is-danger" : ""
              }`}
            >
              <span className={`qte-hud-name ${seat.isSelf ? "" : "is-rival"}`}>{seat.name}</span>
              <span className="qte-hud-hearts">{"♥".repeat(state.hearts[seat.index]) || "✕"}</span>
            </span>
          ))}
        </>
      }
    >
      {subGameSelector}
      <div className="qte-scene qte-party-scene">
        <div className={`qte-duel-table qte-party-table qte-bomb-table ${impactClass}`}>
          <div className="qte-duel-apron" aria-hidden="true" />
          <div className="qte-duel-wood-sheen" aria-hidden="true" />

          <div className="qte-party-seat-strip">
            {seats.map((seat) => {
              const holding = state.holderSeat === seat.index;
              const dead = state.hearts[seat.index] <= 0;
              return (
                <div
                  key={seat.id}
                  className={`qte-party-seat-badge ${seat.isSelf ? "is-self" : ""} ${
                    holding ? "is-bomb-holder" : ""
                  } ${dead ? "is-out" : ""}`}
                >
                  <span className="qte-party-seat-name">{seat.name}</span>
                  <span className="qte-bomb-hearts">
                    {dead ? "OUT" : "♥".repeat(state.hearts[seat.index])}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="qte-bomb-arena">
            <div
              className={`qte-bomb-carrier is-urgency-${state.urgency} ${
                state.phase === "boom" ? "is-boom" : ""
              }`}
              style={{ left: `${holderPosPercent}%` }}
            >
              <div className="qte-bomb-orb">
                <span className="qte-bomb-fuse" aria-hidden="true">
                  <span className="qte-bomb-spark" />
                </span>
                <span className="qte-bomb-core" />
                <span className="qte-bomb-label">
                  {state.phase === "boom" ? "BOOM" : seats[state.holderSeat].name}
                </span>
              </div>
            </div>
          </div>

          <div className="qte-bomb-actions">
            {isHolding ? (
              <>
                <button
                  type="button"
                  className="qte-table-btn is-primary"
                  onClick={() => sendAction("pass_left")}
                >
                  ← {seats[leftTarget].name}
                </button>
                <button
                  type="button"
                  className="qte-table-btn is-warn"
                  disabled={state.trimmedThisHold}
                  onClick={() => sendAction("trim")}
                >
                  Trim Fuse
                </button>
                <button
                  type="button"
                  className="qte-table-btn is-primary"
                  onClick={() => sendAction("pass_right")}
                >
                  {seats[rightTarget].name} →
                </button>
              </>
            ) : (
              <span className="qte-bomb-watch-pill">
                {state.phase === "boom"
                  ? `${seats[state.holderSeat].name} exploded!`
                  : `${seats[state.holderSeat].name} holds the bomb`}
              </span>
            )}
          </div>
        </div>
        <div className="qte-floor-shadow qte-duel-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

type MemoryPhase = "showing" | "racing" | "round_over";

interface MemorySeatProgress {
  readonly step: number;
  readonly done: boolean;
  readonly fault: boolean;
}

const MEMORY_TARGET_WINS = 3;
const MEMORY_TILES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

function generatePattern(length: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i += 1) {
    let next = Math.floor(Math.random() * 9);
    if (i > 0 && next === out[i - 1]) {
      next = (next + 1 + Math.floor(Math.random() * 8)) % 9;
    }
    out.push(next);
  }
  return out;
}

function PartyMemoryBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    seats,
    mySeat,
    isHost,
    sessionKey,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSelector,
  } = props;

  const [phase, setPhase] = useState<MemoryPhase>("showing");
  const [pattern, setPattern] = useState<readonly number[]>([]);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [flashTile, setFlashTile] = useState<{ readonly tile: number; readonly tone: "good" | "miss" } | null>(null);
  const [scores, setScores] = useState<readonly [number, number, number]>([0, 0, 0]);
  const [progress, setProgress] = useState<
    readonly [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress]
  >([
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
  ]);
  const [banner, setBanner] = useState("WATCH");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const finishedRef = useRef(false);
  const phaseRef = useRef<MemoryPhase>("showing");
  const roundRef = useRef(1);
  const patternRef = useRef<readonly number[]>([]);
  const scoresRef = useRef<[number, number, number]>([0, 0, 0]);
  const progressRef = useRef<[MemorySeatProgress, MemorySeatProgress, MemorySeatProgress]>([
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
  ]);
  const timersRef = useRef<number[]>([]);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss") => {
    calloutSeqRef.current += 1;
    setCallout({ id: calloutSeqRef.current, label, tone, x: 0.5 });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const conclude = useCallback(
    (finalScores: readonly [number, number, number], winnerSeat: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      const won = winnerSeat === mySeat;
      const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
      const summary = `${winnerName} wins Pattern Race (${finalScores[winnerSeat] ?? 3})`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(furnitureId, (finalScores[mySeat] ?? 0) * 15, won, summary);
    },
    [clearTimers, furnitureId, mySeat, onFinish, soundEngine],
  );

  const startRoundRef = useRef<(nextRound: number, forcedPattern?: readonly number[]) => void>(() => {});

  const finishRound = useCallback(
    (winnerSeat: number, nextScores: readonly [number, number, number], broadcast: boolean) => {
      if (finishedRef.current || phaseRef.current === "round_over") return;
      clearTimers();
      phaseRef.current = "round_over";
      setPhase("round_over");
      setLitTile(null);
      scoresRef.current = [nextScores[0], nextScores[1], nextScores[2]];
      setScores([nextScores[0], nextScores[1], nextScores[2]]);

      if (broadcast && isHost) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_result",
          round: roundRef.current,
          winnerSeat,
          scores: [nextScores[0], nextScores[1], nextScores[2]],
        });
      }

      if (winnerSeat >= 0 && winnerSeat <= 2) {
        const winnerName = seatsRef.current[winnerSeat]?.name ?? "Player";
        setBanner(`${winnerName} +1`);
        if (winnerSeat === mySeat) {
          soundEngine.playQteHit(5);
          pushCallout("Clean Sweep!", "perfect");
        } else {
          soundEngine.playQteMiss();
          pushCallout(`${winnerName} faster`, "miss");
        }
      } else {
        setBanner("ALL FAULT");
        pushCallout("No Score", "miss");
      }

      const matchWinner = nextScores.findIndex((s) => s >= MEMORY_TARGET_WINS);
      if (matchWinner >= 0) {
        schedule(() => conclude(nextScores, matchWinner), 1000);
        return;
      }

      const nextRound = roundRef.current + 1;
      schedule(() => {
        if (isHost) {
          startRoundRef.current(nextRound);
        }
      }, 1400);
    },
    [clearTimers, conclude, furnitureId, isHost, kind, mySeat, onSendMatchEvent, pushCallout, schedule, soundEngine],
  );

  const updateSeatProgress = useCallback(
    (seatIndex: 0 | 1 | 2, nextProg: MemorySeatProgress) => {
      if (phaseRef.current !== "racing" || finishedRef.current) return;
      const cur = progressRef.current;
      const updated: [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] = [
        seatIndex === 0 ? nextProg : cur[0],
        seatIndex === 1 ? nextProg : cur[1],
        seatIndex === 2 ? nextProg : cur[2],
      ];
      progressRef.current = updated;
      setProgress(updated);

      if (isHost) {
        if (nextProg.done) {
          const nextScores: [number, number, number] = [
            scoresRef.current[0],
            scoresRef.current[1],
            scoresRef.current[2],
          ];
          nextScores[seatIndex] += 1;
          finishRound(seatIndex, nextScores, true);
        } else if (updated[0].fault && updated[1].fault && updated[2].fault) {
          finishRound(-1, scoresRef.current, true);
        }
      }
    },
    [finishRound, isHost],
  );

  const scheduleBotStepRef = useRef<(seatIndex: 0 | 1 | 2, round: number, step: number) => void>(() => {});

  const scheduleBotStep = useCallback(
    (seatIndex: 0 | 1 | 2, round: number, step: number) => {
      const delay = Math.round(380 + Math.random() * 270);
      schedule(() => {
        if (finishedRef.current || roundRef.current !== round || phaseRef.current !== "racing") return;
        const patLen = patternRef.current.length;
        const missChance = patLen >= 4 ? 0.14 : 0.06;
        if (Math.random() < missChance) {
          const prog: MemorySeatProgress = { step, done: false, fault: true };
          onSendMatchEvent?.(furnitureId, kind, {
            type: "memory_progress",
            round,
            seatIndex,
            step,
            done: false,
            fault: true,
          });
          updateSeatProgress(seatIndex, prog);
          return;
        }
        const nextStep = step + 1;
        const done = nextStep >= patLen;
        const prog: MemorySeatProgress = { step: nextStep, done, fault: false };
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_progress",
          round,
          seatIndex,
          step: nextStep,
          done,
          fault: false,
        });
        updateSeatProgress(seatIndex, prog);
        if (!done) {
          scheduleBotStepRef.current(seatIndex, round, nextStep);
        }
      }, delay);
    },
    [furnitureId, kind, onSendMatchEvent, schedule, updateSeatProgress],
  );

  scheduleBotStepRef.current = scheduleBotStep;

  const startRound = useCallback(
    (nextRound: number, forcedPattern?: readonly number[]) => {
      if (finishedRef.current) return;
      clearTimers();
      roundRef.current = nextRound;
      const len = Math.min(6, 2 + nextRound);
      const nextPattern = forcedPattern ?? generatePattern(len);
      patternRef.current = nextPattern;
      setPattern(nextPattern);
      const freshProg: [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] = [
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
      ];
      progressRef.current = freshProg;
      setProgress(freshProg);
      phaseRef.current = "showing";
      setPhase("showing");
      setLitTile(null);
      setFlashTile(null);
      setBanner(`WATCH · ${nextPattern.length}`);

      if (isHost && !forcedPattern) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_round",
          round: nextRound,
          pattern: Array.from(nextPattern),
          scores: [scoresRef.current[0], scoresRef.current[1], scoresRef.current[2]],
        });
      }

      const stepMs = 580;
      nextPattern.forEach((tile, idx) => {
        schedule(() => {
          if (finishedRef.current || roundRef.current !== nextRound) return;
          setLitTile(tile);
          soundEngine.playSynthChord(tile % 4);
        }, 360 + idx * stepMs);

        schedule(() => {
          if (finishedRef.current || roundRef.current !== nextRound) return;
          setLitTile(null);
        }, 360 + idx * stepMs + 400);
      });

      schedule(() => {
        if (finishedRef.current || roundRef.current !== nextRound) return;
        phaseRef.current = "racing";
        setPhase("racing");
        setLitTile(null);
        setBanner("RACE!");
        soundEngine.playArcadeCoin();

        if (isHost) {
          for (const seat of seatsRef.current) {
            if (!seat.isBot) continue;
            scheduleBotStep(seat.index, nextRound, 0);
          }
        }
      }, 360 + nextPattern.length * stepMs + 140);
    },
    [clearTimers, furnitureId, isHost, kind, onSendMatchEvent, schedule, scheduleBotStep, soundEngine],
  );

  startRoundRef.current = startRound;

  useEffect(() => {
    clearTimers();
    finishedRef.current = false;
    scoresRef.current = [0, 0, 0];
    setScores([0, 0, 0]);
    setDoneSummary(null);
    setCallout(null);
    if (isHost) {
      schedule(() => startRound(1), 380);
    }
    return () => clearTimers();
  }, [clearTimers, furnitureId, isHost, schedule, sessionKey, startRound]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const type = readString(ev.payload, "type");
      if (type === "memory_round" && !isHost) {
        const round = readNumber(ev.payload, "round");
        const pat = readNumberArray(ev.payload, "pattern");
        const sc = readNumberArray(ev.payload, "scores");
        if (sc && sc.length === 3) {
          scoresRef.current = [sc[0] ?? 0, sc[1] ?? 0, sc[2] ?? 0];
          setScores([scoresRef.current[0], scoresRef.current[1], scoresRef.current[2]]);
        }
        if (round !== null && pat && pat.length > 0) {
          startRound(Math.trunc(round), pat.map((n) => clamp(Math.trunc(n), 0, 8)));
        }
      } else if (type === "memory_progress") {
        const round = readNumber(ev.payload, "round");
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const step = readNumber(ev.payload, "step");
        const done = readBoolean(ev.payload, "done");
        const fault = readBoolean(ev.payload, "fault");
        if (round === null || seatIndex === null || step === null || done === null || fault === null) continue;
        if (Math.trunc(round) !== roundRef.current) continue;
        const si = Math.trunc(seatIndex);
        if (si !== 0 && si !== 1 && si !== 2) continue;
        if (si === mySeat) continue;
        updateSeatProgress(si, { step: Math.trunc(step), done, fault });
      } else if (type === "memory_result" && !isHost) {
        const winnerSeat = readNumber(ev.payload, "winnerSeat");
        const sc = readNumberArray(ev.payload, "scores");
        if (winnerSeat !== null && sc && sc.length === 3) {
          finishRound(Math.trunc(winnerSeat), [sc[0] ?? 0, sc[1] ?? 0, sc[2] ?? 0], false);
        }
      }
    }
  }, [finishRound, furnitureId, isHost, kind, matchEvents, mySeat, startRound, updateSeatProgress]);

  const handleTileClick = useCallback(
    (tile: number) => {
      if (finishedRef.current || phaseRef.current !== "racing") return;
      const mine = progressRef.current[mySeat];
      if (mine.done || mine.fault) return;

      soundEngine.unlock();
      const expected = patternRef.current[mine.step];
      if (tile === expected) {
        const nextStep = mine.step + 1;
        const done = nextStep >= patternRef.current.length;
        setFlashTile({ tile, tone: "good" });
        schedule(() => setFlashTile(null), 180);
        soundEngine.playSynthChord(tile % 4);
        const prog: MemorySeatProgress = { step: nextStep, done, fault: false };
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_progress",
          round: roundRef.current,
          seatIndex: mySeat,
          step: nextStep,
          done,
          fault: false,
        });
        updateSeatProgress(mySeat, prog);
      } else {
        setFlashTile({ tile, tone: "miss" });
        schedule(() => setFlashTile(null), 320);
        soundEngine.playQteMiss();
        pushCallout("Misclick!", "miss");
        const prog: MemorySeatProgress = { step: mine.step, done: false, fault: true };
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_progress",
          round: roundRef.current,
          seatIndex: mySeat,
          step: mine.step,
          done: false,
          fault: true,
        });
        updateSeatProgress(mySeat, prog);
      }
    },
    [furnitureId, kind, mySeat, onSendMatchEvent, pushCallout, schedule, soundEngine, updateSeatProgress],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.repeat) return;
      if (e.code.startsWith("Digit")) {
        const num = Number(e.code.slice(5));
        if (num >= 1 && num <= 9) {
          e.preventDefault();
          handleTileClick(num - 1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [handleTileClick, onClose]);

  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";
  const myProg = progress[mySeat];

  return (
    <GameShell
      label="Pattern Race 3P"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          {seats.map((seat) => (
            <span
              key={seat.id}
              className={`qte-party-hud-seat ${seat.isSelf ? "is-self" : ""}`}
            >
              <span className={`qte-hud-name ${seat.isSelf ? "" : "is-rival"}`}>{seat.name}</span>
              <span className="qte-hud-score">{scores[seat.index]}</span>
            </span>
          ))}
        </>
      }
    >
      {subGameSelector}
      <div className="qte-scene qte-party-scene">
        <div className={`qte-duel-table qte-party-table qte-memory-table ${impactClass}`}>
          <div className="qte-duel-apron" aria-hidden="true" />
          <div className="qte-duel-wood-sheen" aria-hidden="true" />

          <div className="qte-party-seat-strip">
            {seats.map((seat) => {
              const p = progress[seat.index];
              const statusText = p.fault
                ? "FAULT"
                : p.done
                  ? "DONE"
                  : `${p.step}/${pattern.length || 3}`;
              return (
                <div
                  key={seat.id}
                  className={`qte-party-seat-badge ${seat.isSelf ? "is-self" : ""} ${
                    p.fault ? "is-fault" : ""
                  } ${p.done ? "is-winner" : ""}`}
                >
                  <span className="qte-party-seat-name">{seat.name}</span>
                  <span className="qte-memory-seat-stat">{statusText}</span>
                </div>
              );
            })}
          </div>

          <div className="qte-memory-body">
            <div className="qte-memory-grid">
              {MEMORY_TILES.map((tile) => {
                const isLit = litTile === tile;
                const isFlashGood = flashTile?.tile === tile && flashTile.tone === "good";
                const isFlashMiss = flashTile?.tile === tile && flashTile.tone === "miss";
                const clickable = phase === "racing" && !myProg.fault && !myProg.done && !doneSummary;
                return (
                  <button
                    key={tile}
                    type="button"
                    disabled={!clickable}
                    className={`qte-memory-tile ${isLit ? "is-lit" : ""} ${
                      isFlashGood ? "is-good" : ""
                    } ${isFlashMiss ? "is-miss" : ""}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleTileClick(tile);
                    }}
                    aria-label={`Tile ${tile + 1}`}
                  >
                    <span className="qte-memory-tile-num">{tile + 1}</span>
                  </button>
                );
              })}
            </div>
            <div className={`qte-memory-banner is-phase-${phase}`}>{banner}</div>
          </div>
        </div>
        <div className="qte-floor-shadow qte-duel-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

function PartyTableHub(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const partyKind: "meeting_table" | "sofa" = game.kind === "sofa" ? "sofa" : "meeting_table";

  const [subGame, setSubGame] = useState<PartySubGame>("duel");
  const subGameRef = useRef<PartySubGame>(subGame);
  subGameRef.current = subGame;

  const { myId, roster } = useLiveLobby({
    furnitureId: game.furnitureId,
    kind: partyKind,
    selfId,
    playerName: game.playerName,
    matchEvents,
    onSendMatchEvent,
    maxPlayers: 3,
    getActiveSubGame: () => subGameRef.current,
    onWelcomeSubGame: (incoming) => {
      if (isPartySubGame(incoming)) {
        setSubGame(incoming);
      }
    },
  });

  const lastSelectEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastSelectEventIdRef.current) continue;
      lastSelectEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== partyKind) continue;
      if (readString(ev.payload, "type") === "party_select") {
        const nextSub = readString(ev.payload, "subGame");
        if (nextSub && isPartySubGame(nextSub)) {
          setSubGame(nextSub);
        }
      }
    }
  }, [game.furnitureId, matchEvents, partyKind]);

  const seats = useMemo(() => buildPartySeats(roster, myId), [myId, roster]);
  const foundIdx = seats.findIndex((s) => s.isSelf);
  const mySeat = (foundIdx === 0 || foundIdx === 1 || foundIdx === 2 ? foundIdx : 0) as 0 | 1 | 2;
  const isHost = roster[0]?.id === myId || roster.length <= 1;
  const sessionKey = `${seats[0].id}|${seats[1].id}|${seats[2].id}`;

  const selectSubGame = (next: PartySubGame) => {
    if (next === subGame) return;
    soundEngine.unlock();
    soundEngine.playKeyClick(0.7, "key");
    setSubGame(next);
    onSendMatchEvent?.(game.furnitureId, partyKind, {
      type: "party_select",
      subGame: next,
    });
  };

  const subGameSelector = (
    <div className="qte-party-selector" onPointerDown={(e) => e.stopPropagation()}>
      {PARTY_SUBGAMES.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`qte-party-tab ${subGame === item.id ? "is-active" : ""}`}
          onClick={() => selectSubGame(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  const boardProps: PartyBoardProps = {
    furnitureId: game.furnitureId,
    kind: partyKind,
    seats,
    mySeat,
    isHost,
    sessionKey,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSelector,
  };

  switch (subGame) {
    case "duel":
      return <PartyDuelBoard {...boardProps} />;
    case "dice":
      return <PartyDiceBoard {...boardProps} />;
    case "bomb":
      return <PartyBombBoard {...boardProps} />;
    case "memory":
      return <PartyMemoryBoard {...boardProps} />;
  }
}

export function MiniGameQTE(props: MiniGameQTEProps) {
  switch (props.game.kind) {
    case "chess_table":
      return <BlitzChessGame {...props} />;
    case "ping_pong":
      return <PingPongGame {...props} />;
    case "synth_station":
      return <SynthJamGame {...props} />;
    case "arcade":
      return <ArcadeShooterGame {...props} />;
    case "meeting_table":
    case "sofa":
      return <PartyTableHub {...props} />;
  }
}
