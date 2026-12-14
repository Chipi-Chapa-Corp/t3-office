import {
  type PointerEvent,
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
  readonly kind: "ping_pong" | "arcade" | "chess_table" | "synth_station" | "meeting_table";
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
    kind === "meeting_table"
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

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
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

  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];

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
      moveScore = worstForBlack + (isKingInCheck(afterBlack, "w") ? 35 : 0);
    }

    if (moveScore > bestScore + 10) {
      bestScore = moveScore;
      bestMoves = [mv];
    } else if (Math.abs(moveScore - bestScore) <= 10) {
      bestMoves.push(mv);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? blackMoves[0] ?? null;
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
    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      if (finishedRef.current || turnRef.current !== "b") return;
      const botMove = pickBotChessMove(boardRef.current);
      if (botMove) {
        commitMove(botMove.from, botMove.to, false);
      }
    }, 380);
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
  const { game, soundEngine, selfId, seatSlot, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const mySlot = isPvp && seatSlot === 1 ? 1 : 0;
  const rivalSlot = mySlot === 0 ? 1 : 0;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : "Office Bot";

  const [playerScore, setPlayerScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [swingTick, setSwingTick] = useState(0);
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
  const finishedRef = useRef(false);
  const calloutSeqRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const physRef = useRef({
    ballX: 0.5,
    ballY: 0.25,
    vx: 0.26,
    vy: 0.72,
    speed: 0.78,
    playerX: 0.5,
    rivalX: 0.5,
    smashUntil: 0,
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

  const resetServe = useCallback(
    (serveToMe: boolean) => {
      const p = physRef.current;
      p.ballX = 0.5;
      p.ballY = serveToMe ? 0.16 : 0.84;
      p.speed = 0.78;
      p.vx = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.2);
      p.vy = serveToMe ? 0.74 : -0.74;
      p.rallyCount = 0;
      p.waitingRemoteSince = 0;
      p.pauseUntil = performance.now() + 620;
    },
    [],
  );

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
      p.ballY <= 1.02 &&
      Math.abs(p.ballX - p.playerX) <= PP_PADDLE_HALF + 0.06
    ) {
      const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
      p.rallyCount += 1;
      p.speed = Math.min(1.52, p.speed + 0.14);
      p.vx = clamp(offset * 1.15 + (Math.random() - 0.5) * 0.08, -1.25, 1.25);
      p.vy = -p.speed;
      p.ballY = Math.min(p.ballY, 0.9);
      soundEngine.playPingPongRally();
      pushCallout("Smash!", "perfect", p.ballX);
      if (isPvp) {
        onSendMatchEvent?.(game.furnitureId, "ping_pong", {
          type: "pp_return",
          x: p.ballX,
          vx: p.vx,
          speed: p.speed,
        });
      }
    }
  }, [game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine]);

  useEffect(() => {
    finishedRef.current = false;
    physRef.current = {
      ballX: 0.5,
      ballY: isPvp && mySlot === 1 ? 0.1 : 0.2,
      vx: 0.24,
      vy: isPvp && mySlot === 1 ? 0 : 0.76,
      speed: 0.78,
      playerX: 0.5,
      rivalX: 0.5,
      smashUntil: 0,
      pauseUntil: performance.now() + 450,
      waitingRemoteSince: isPvp && mySlot === 1 ? performance.now() : 0,
      rallyCount: 0,
      myScore: 0,
      rivalScore: 0,
    };
    setPlayerScore(0);
    setRivalScore(0);
    setDoneSummary(null);
    setCallout(null);
  }, [game.furnitureId, isPvp, mySlot]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "ping_pong") continue;
      if (selfId && ev.actorId === selfId) continue;

      const type = readString(ev.payload, "type");
      if (type === "pp_return") {
        const x = readNumber(ev.payload, "x");
        const vx = readNumber(ev.payload, "vx");
        const speed = readNumber(ev.payload, "speed");
        if (x === null || vx === null || speed === null) continue;
        const p = physRef.current;
        p.ballX = clamp(1 - x, 0.06, 0.94);
        p.ballY = 0.08;
        p.rivalX = p.ballX;
        p.vx = clamp(-vx, -1.3, 1.3);
        p.speed = clamp(speed, 0.7, 1.55);
        p.vy = p.speed;
        p.waitingRemoteSince = 0;
        p.pauseUntil = 0;
        soundEngine.playPingPongRally();
      } else if (type === "pp_point") {
        const scorerSlot = readNumber(ev.payload, "scorerSlot");
        if (scorerSlot !== null) {
          applyPoint(Math.trunc(scorerSlot), false);
        }
      }
    }
  }, [applyPoint, game.furnitureId, matchEvents, selfId, soundEngine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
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
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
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
          p.playerX = clamp(p.playerX + moveDir * 1.15 * dt, 0.1, 0.9);
        }

        if (p.waitingRemoteSince > 0) {
          p.rivalX += (p.ballX - p.rivalX) * Math.min(1, dt * 8);
          if (now - p.waitingRemoteSince > 3400) {
            p.waitingRemoteSince = 0;
            p.ballY = 0.08;
            p.vx = (Math.random() - 0.5) * 0.7;
            p.vy = Math.max(0.8, p.speed);
            soundEngine.playPingPongRally();
          }
        } else if (now >= p.pauseUntil) {
          p.ballX += p.vx * dt;
          p.ballY += p.vy * dt;

          if (p.ballX <= 0.04) {
            p.ballX = 0.04;
            p.vx = Math.abs(p.vx);
          } else if (p.ballX >= 0.96) {
            p.ballX = 0.96;
            p.vx = -Math.abs(p.vx);
          }

          if (!isPvp) {
            const targetX = p.vy < 0 ? p.ballX : 0.5;
            const botSpeed = 0.62 + Math.min(0.32, p.rallyCount * 0.03);
            const diff = targetX - p.rivalX;
            const step = clamp(diff, -botSpeed * dt, botSpeed * dt);
            p.rivalX = clamp(p.rivalX + step, 0.12, 0.88);
          } else {
            p.rivalX += (p.ballX - p.rivalX) * Math.min(1, dt * 6);
          }

          if (p.vy > 0 && p.ballY >= 0.92 && p.ballY <= 1.02) {
            const dist = Math.abs(p.ballX - p.playerX);
            if (dist <= PP_PADDLE_HALF) {
              const isSmash = now <= p.smashUntil;
              const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
              p.rallyCount += 1;
              p.speed = Math.min(1.5, p.speed + (isSmash ? 0.13 : 0.065));
              p.vx = clamp(offset * (isSmash ? 1.15 : 0.88), -1.25, 1.25);
              p.vy = -p.speed;
              p.ballY = 0.91;
              setSwingTick((n) => n + 1);
              soundEngine.playPingPongRally();
              pushCallout(isSmash ? "Smash!" : "Return", isSmash ? "perfect" : "good", p.ballX);
              if (isPvp) {
                onSendMatchEvent?.(game.furnitureId, "ping_pong", {
                  type: "pp_return",
                  x: p.ballX,
                  vx: p.vx,
                  speed: p.speed,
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
              p.waitingRemoteSince = now;
            } else if (p.ballY >= 0.03) {
              const botDist = Math.abs(p.ballX - p.rivalX);
              if (botDist <= PP_PADDLE_HALF + 0.01) {
                const offset = clamp((p.ballX - p.rivalX) / PP_PADDLE_HALF, -1, 1);
                p.rallyCount += 1;
                p.speed = Math.min(1.42, p.speed + 0.055);
                p.vx = clamp(offset * 0.85 + (Math.random() - 0.5) * 0.25, -1.1, 1.1);
                p.vy = p.speed;
                p.ballY = 0.095;
                soundEngine.playPingPongRally();
              }
            } else if (p.ballY < -0.03) {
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
  }, [applyPoint, game.furnitureId, isPvp, mySlot, onSendMatchEvent, pushCallout, rivalSlot, soundEngine]);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    const el = playfieldRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width;
    physRef.current.playerX = clamp(normX, 0.1, 0.9);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    e.preventDefault();
    handlePointerMove(e);
    triggerSmash();
  };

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
        </>
      }
    >
      <div
        className="qte-scene qte-pp-scene"
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
      >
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
              <div className="qte-pp-paddle-body">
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
}

interface LaserBolt {
  x: number;
  y: number;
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

function createInvaderWave(wave: number, startId: number): { readonly items: InvaderEntity[]; readonly nextId: number } {
  const items: InvaderEntity[] = [];
  let id = startId;
  const cols = Math.min(7, 4 + wave);
  const rows = Math.min(3, 2 + Math.floor((wave - 1) / 2));
  const baseSpeed = 0.052 + (wave - 1) * 0.014;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const kind: InvaderEntity["kind"] =
        r === 0 && wave >= 2 ? "cruiser" : r === 0 || (c + r) % 3 === 0 ? "striker" : "scout";
      const maxHp = kind === "cruiser" ? 2 : 1;
      const spacing = 0.78 / Math.max(1, cols - 1);
      const x = cols === 1 ? 0.5 : 0.11 + c * spacing;
      const y = -0.05 - r * 0.14;
      items.push({
        id,
        x,
        y,
        vx: (kind === "striker" ? 0.18 : 0.09) * (c % 2 === 0 ? 1 : -1),
        vy: baseSpeed * (kind === "striker" ? 1.18 : 0.95),
        hp: maxHp,
        maxHp,
        kind,
        phase: c * 0.8 + r * 1.1,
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
  const [isFiring, setIsFiring] = useState(false);
  const [stickTilt, setStickTilt] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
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
    bursts: [] as PhosphorBurst[],
    wave: 1,
    score: 0,
    combo: 0,
    lives: 3,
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
    simRef.current = {
      shipX: 0.5,
      invaders: first.items,
      nextId: first.nextId,
      bolts: [],
      bursts: [],
      wave: 1,
      score: 0,
      combo: 0,
      lives: 3,
      lastShotAt: 0,
      shieldFlash: 0,
      waveBannerUntil: performance.now() + 900,
    };
    setScore(0);
    setRivalScore(0);
    setWave(1);
    setCombo(0);
    setLives(3);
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
    if (now - s.lastShotAt < 140) return;
    s.lastShotAt = now;
    soundEngine.unlock();
    soundEngine.playKeyClick(0.9, "space");
    s.bolts.push({ x: s.shipX, y: 0.84 });

    setIsFiring(true);
    if (fireFlashTimerRef.current !== null) {
      window.clearTimeout(fireFlashTimerRef.current);
    }
    fireFlashTimerRef.current = window.setTimeout(() => {
      setIsFiring(false);
      fireFlashTimerRef.current = null;
    }, 105);
  }, [soundEngine]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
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
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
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
          s.shipX = clamp(s.shipX + moveDir * 0.92 * dt, 0.06, 0.94);
        }
        if (keysRef.current.fire) {
          fireLaser();
        }

        for (const bolt of s.bolts) {
          bolt.y -= 1.65 * dt;
        }
        s.bolts = s.bolts.filter((b) => b.y >= -0.05);

        for (const inv of s.invaders) {
          inv.phase += dt * 3.2;
          inv.x += (inv.vx + Math.sin(inv.phase) * 0.06) * dt;
          if (inv.x <= 0.06) {
            inv.x = 0.06;
            inv.vx = Math.abs(inv.vx);
          } else if (inv.x >= 0.94) {
            inv.x = 0.94;
            inv.vx = -Math.abs(inv.vx);
          }
          inv.y += inv.vy * dt;
        }

        for (let bi = s.bolts.length - 1; bi >= 0; bi -= 1) {
          const bolt = s.bolts[bi];
          if (!bolt) continue;
          let hit = false;
          for (let ii = s.invaders.length - 1; ii >= 0; ii -= 1) {
            const inv = s.invaders[ii];
            if (!inv) continue;
            if (Math.abs(bolt.x - inv.x) <= 0.044 && Math.abs(bolt.y - inv.y) <= 0.065) {
              hit = true;
              inv.hp -= 1;
              const color =
                inv.kind === "cruiser" ? "#f472b6" : inv.kind === "striker" ? "#fbbf24" : "#7ff5d4";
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
                const pts = (inv.kind === "cruiser" ? 30 : inv.kind === "striker" ? 20 : 10) + Math.min(20, s.combo * 2);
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
              break;
            }
          }
          if (hit) {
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
            s.shieldFlash = 0.35;
            setLives(s.lives);
            setCombo(0);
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
          s.waveBannerUntil = now + 1000;
          pushCallout(`Wave ${s.wave}`, "perfect", 0.5);
        }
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
              ctx.shadowColor = "#7ff5d4";
              ctx.shadowBlur = 12;
              ctx.fillStyle = "#eafff8";
              ctx.fillRect(bx - 2, by - 12, 4, 16);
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
            ctx.save();
            ctx.shadowColor = "#7ff5d4";
            ctx.shadowBlur = 14;
            ctx.fillStyle = "#eafff8";
            ctx.beginPath();
            ctx.moveTo(sx, sy - 16);
            ctx.lineTo(sx + 15, sy + 7);
            ctx.lineTo(sx + 5, sy + 3);
            ctx.lineTo(sx, sy + 9);
            ctx.lineTo(sx - 5, sy + 3);
            ctx.lineTo(sx - 15, sy + 7);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#7ff5d4";
            ctx.fillRect(sx - 2, sy - 6, 4, 8);
            ctx.restore();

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

  const handleCrtPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const nextX = clamp((e.clientX - rect.left) / rect.width, 0.06, 0.94);
    const delta = nextX - simRef.current.shipX;
    if (Math.abs(delta) > 0.005) {
      setStickTilt(delta > 0 ? 1 : -1);
    }
    simRef.current.shipX = nextX;
  };

  const handleCrtPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (doneSummary) return;
    e.preventDefault();
    handleCrtPointerMove(e);
    fireLaser();
  };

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
        </>
      }
    >
      <div className="qte-scene qte-arcade-scene">
        <div className={`qte-arcade-cabinet ${impactClass}`}>
          <div className="qte-arcade-bezel">
            <div
              className={`qte-arcade-crt qte-arcade-crt-shooter ${isFiring ? "is-flash" : ""}`}
              onPointerMove={handleCrtPointerMove}
              onPointerDown={handleCrtPointerDown}
            >
              <div className="qte-arcade-grid" aria-hidden="true" />
              <canvas ref={canvasRef} className="qte-arcade-canvas" />
              <div className="qte-arcade-scanlines" aria-hidden="true" />
              <div className="qte-arcade-glass" aria-hidden="true" />
            </div>
          </div>
          <div className="qte-arcade-console" aria-hidden="true">
            <div className="qte-arcade-stick">
              <span className="qte-arcade-stick-base" />
              <span
                className="qte-arcade-stick-ball"
                style={{ transform: `translateX(${stickTilt * 6}px)` }}
              />
            </div>
            <button
              type="button"
              className={`qte-arcade-fire-btn ${isFiring ? "is-depressed" : ""}`}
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

type DuelPhase = "intro" | "waiting" | "draw" | "round_over";

interface DuelReaction {
  readonly actorId: string;
  readonly name: string;
  readonly ms: number;
  readonly falseStart: boolean;
}

const DUEL_TARGET_WINS = 3;

function TableDuelGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, seatSlot, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const isHost = !isPvp || seatSlot === 0 || seatSlot == null;
  const myActorKey = selfId ?? `local-${game.playerName}`;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : "Office Bot";

  const [phase, setPhase] = useState<DuelPhase>("intro");
  const [playerWins, setPlayerWins] = useState(0);
  const [rivalWins, setRivalWins] = useState(0);
  const [roundResults, setRoundResults] = useState<readonly DuelReaction[]>([]);
  const [roundBanner, setRoundBanner] = useState<string>("GET READY");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");

  const finishedRef = useRef(false);
  const phaseRef = useRef<DuelPhase>("intro");
  const roundRef = useRef(1);
  const drawAtRef = useRef(0);
  const bestMsRef = useRef(9999);
  const myReactedRoundRef = useRef(0);
  const reactionsMapRef = useRef<Map<string, DuelReaction>>(new Map());
  const winsRef = useRef({ me: 0, rival: 0 });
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
    (myPts: number, rivalPts: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      const won = myPts > rivalPts;
      const bestText = bestMsRef.current < 9000 ? ` · ${bestMsRef.current}ms best` : "";
      const summary = won
        ? `${game.playerName} wins ${myPts}–${rivalPts}${bestText}`
        : `${rivalLabel} wins ${rivalPts}–${myPts}${bestText}`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, myPts * 10 + (bestMsRef.current < 9000 ? Math.max(0, 500 - bestMsRef.current) : 0), won, summary);
    },
    [clearTimers, game.furnitureId, game.playerName, onFinish, rivalLabel, soundEngine],
  );

  const startRoundRef = useRef<(nextRound: number, forcedDelayMs?: number) => void>(() => {});

  const resolveRound = useCallback(() => {
    if (finishedRef.current || phaseRef.current === "round_over") return;
    clearTimers();
    phaseRef.current = "round_over";
    setPhase("round_over");

    const list = Array.from(reactionsMapRef.current.values());
    list.sort((a, b) => {
      if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
      return a.ms - b.ms;
    });
    setRoundResults(list);

    const winner = list[0];
    if (!winner || winner.falseStart) {
      setRoundBanner("NO DRAW");
      pushCallout("Tie", "miss");
    } else if (winner.actorId === myActorKey) {
      winsRef.current.me += 1;
      setPlayerWins(winsRef.current.me);
      setRoundBanner(`${winner.ms}ms · YOU WIN`);
      pushCallout(`${winner.ms}ms!`, "perfect");
      soundEngine.playQteHit(winsRef.current.me + 3);
    } else {
      winsRef.current.rival += 1;
      setRivalWins(winsRef.current.rival);
      setRoundBanner(`${winner.name} · ${winner.ms}ms`);
      pushCallout(`${winner.name} faster`, "miss");
      soundEngine.playQteMiss();
    }

    if (winsRef.current.me >= DUEL_TARGET_WINS || winsRef.current.rival >= DUEL_TARGET_WINS) {
      schedule(() => {
        conclude(winsRef.current.me, winsRef.current.rival);
      }, 950);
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
        schedule(() => {
          if (roundRef.current === nextRound && phaseRef.current === "intro") {
            startRoundRef.current(nextRound);
          }
        }, 2800);
      }
    }, 1500);
  }, [clearTimers, conclude, isHost, myActorKey, pushCallout, schedule, soundEngine]);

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

      const fireDelay =
        forcedDelayMs ?? Math.round(1400 + Math.random() * 2200);

      if (isPvp && isHost && forcedDelayMs === undefined) {
        onSendMatchEvent?.(game.furnitureId, "meeting_table", {
          type: "duel_round",
          round: nextRound,
          fireAtOffsetMs: fireDelay,
        });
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

        if (!isPvp) {
          const botMs = Math.round(230 + Math.random() * 190 - Math.min(40, (nextRound - 1) * 12));
          schedule(() => {
            if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "draw") {
              return;
            }
            reactionsMapRef.current.set("office-bot", {
              actorId: "office-bot",
              name: "Office Bot",
              ms: botMs,
              falseStart: false,
            });
            setRoundResults(Array.from(reactionsMapRef.current.values()));
            if (myReactedRoundRef.current === nextRound) {
              resolveRound();
            } else {
              schedule(() => {
                if (roundRef.current === nextRound && phaseRef.current === "draw") {
                  resolveRound();
                }
              }, 950);
            }
          }, botMs);
        } else {
          schedule(() => {
            if (roundRef.current === nextRound && phaseRef.current === "draw") {
              resolveRound();
            }
          }, 2600);
        }
      }, fireDelay);
    },
    [clearTimers, game.furnitureId, isHost, isPvp, onSendMatchEvent, resolveRound, schedule, soundEngine],
  );

  startRoundRef.current = startRound;

  useEffect(() => {
    finishedRef.current = false;
    winsRef.current = { me: 0, rival: 0 };
    bestMsRef.current = 9999;
    setPlayerWins(0);
    setRivalWins(0);
    setDoneSummary(null);
    setCallout(null);
    roundRef.current = 1;
    phaseRef.current = "intro";
    setPhase("intro");
    setRoundBanner("GET READY");

    const initDelay = isHost ? 500 : 2200;
    schedule(() => {
      if (phaseRef.current === "intro" && roundRef.current === 1) {
        startRound(1);
      }
    }, initDelay);

    return () => {
      clearTimers();
    };
  }, [clearTimers, game.furnitureId, isHost, schedule, startRound]);

  const recordReaction = useCallback(
    (reaction: DuelReaction) => {
      const targetRound = roundRef.current;
      reactionsMapRef.current.set(reaction.actorId, reaction);
      const list = Array.from(reactionsMapRef.current.values());
      setRoundResults(list);

      const expectedCount = isPvp ? 1 + game.opponents.length : 2;
      if (list.length >= expectedCount) {
        resolveRound();
      } else if (!reaction.falseStart) {
        schedule(() => {
          if (roundRef.current === targetRound && phaseRef.current !== "round_over") {
            resolveRound();
          }
        }, 1400);
      }
    },
    [game.opponents.length, isPvp, resolveRound, schedule],
  );

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "meeting_table") continue;
      if (selfId && ev.actorId === selfId) continue;

      const type = readString(ev.payload, "type");
      if (type === "duel_round") {
        const evRound = readNumber(ev.payload, "round");
        const offsetMs = readNumber(ev.payload, "fireAtOffsetMs");
        if (evRound !== null && offsetMs !== null) {
          startRound(Math.trunc(evRound), clamp(Math.trunc(offsetMs), 600, 4200));
        }
      } else if (type === "duel_react") {
        const evRound = readNumber(ev.payload, "round");
        const ms = readNumber(ev.payload, "ms");
        const falseStart = readBoolean(ev.payload, "falseStart");
        if (evRound === null || ms === null || falseStart === null) continue;
        if (Math.trunc(evRound) !== roundRef.current) continue;
        recordReaction({
          actorId: ev.actorId,
          name: ev.actorName,
          ms: Math.trunc(ms),
          falseStart,
        });
      }
    }
  }, [game.furnitureId, matchEvents, recordReaction, selfId, startRound]);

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
      const reaction: DuelReaction = {
        actorId: myActorKey,
        name: game.playerName,
        ms: 9999,
        falseStart: true,
      };
      if (isPvp) {
        onSendMatchEvent?.(game.furnitureId, "meeting_table", {
          type: "duel_react",
          round: currentRound,
          ms: 9999,
          falseStart: true,
        });
        recordReaction(reaction);
      } else {
        reactionsMapRef.current.set(myActorKey, reaction);
        reactionsMapRef.current.set("office-bot", {
          actorId: "office-bot",
          name: "Office Bot",
          ms: 290,
          falseStart: false,
        });
        resolveRound();
      }
      return;
    }

    const ms = Math.max(1, Math.round(performance.now() - drawAtRef.current));
    bestMsRef.current = Math.min(bestMsRef.current, ms);
    soundEngine.playQteHit(4);
    const reaction: DuelReaction = {
      actorId: myActorKey,
      name: game.playerName,
      ms,
      falseStart: false,
    };

    if (isPvp) {
      onSendMatchEvent?.(game.furnitureId, "meeting_table", {
        type: "duel_react",
        round: currentRound,
        ms,
        falseStart: false,
      });
      setRoundBanner(`${ms}ms`);
      recordReaction(reaction);
    } else {
      reactionsMapRef.current.set(myActorKey, reaction);
      if (!reactionsMapRef.current.has("office-bot")) {
        const botMs = Math.max(ms + 45, Math.round(230 + Math.random() * 190));
        reactionsMapRef.current.set("office-bot", {
          actorId: "office-bot",
          name: "Office Bot",
          ms: botMs,
          falseStart: false,
        });
      }
      resolveRound();
    }
  }, [
    game.furnitureId,
    game.playerName,
    isPvp,
    myActorKey,
    onSendMatchEvent,
    pushCallout,
    recordReaction,
    resolveRound,
    soundEngine,
  ]);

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

  const pips = [0, 1, 2];
  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";

  return (
    <GameShell
      label="Table Duel"
      callout={callout}
      doneSummary={doneSummary}
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-name">{game.playerName}</span>
          <span className="qte-pips" aria-hidden="true">
            {pips.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < playerWins ? "is-player" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-score">
            {playerWins} – {rivalWins}
          </span>
          <span className="qte-pips" aria-hidden="true">
            {pips.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < rivalWins ? "is-rival" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-name is-rival">{rivalLabel}</span>
        </>
      }
    >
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
                    key={res.actorId}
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
      return <TableDuelGame {...props} />;
  }
}
