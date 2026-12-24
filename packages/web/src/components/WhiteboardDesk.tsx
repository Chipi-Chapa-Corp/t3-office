import { BOARD, ERASER_WIDTH, type Ink, INKS, LONGEST_BOARD_TEXT, LONGEST_STICKY_NOTE, type NewWriting, type Paper, PAPERS, PEN_WIDTHS, STICKY_NOTE, TEXT_SIZES } from "@t3-office/protocol";
import { ArrowUp, Eraser, Send, Trash2, Type, Undo2, X } from "lucide-react";
import { type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isEditableKeyboardEvent } from "../lib/keyboardShortcuts.ts";
import type { BoardStore, Nib, Spot } from "../lib/whiteboard/boardStore.ts";
import { photograph } from "../lib/whiteboard/inkSheet.ts";
import "./WhiteboardDesk.css";

const inks = Object.keys(INKS) as Ink[];
const papers = Object.keys(PAPERS) as Paper[];
const widths = Object.keys(PEN_WIDTHS) as (keyof typeof PEN_WIDTHS)[];
const REQUEST = "Do it like on the whiteboard.";
const SAID_FOR_MS = 2600;

const TEXT_OF = { thin: "small", medium: "medium", thick: "large" } as const;
const DOT_OF = { thin: "0.375rem", medium: "0.625rem", thick: "1rem" } as const;

const stickAt = (middle: number, size: number): number => Math.round(Math.max(0, Math.min(size - STICKY_NOTE, middle - STICKY_NOTE / 2)));
const isOnBoard = ({ x, y }: Spot): boolean => x >= 0 && y >= 0 && x <= BOARD.width && y <= BOARD.height;
const keepOnBoard = ({ x, y }: Spot): Spot => ({ x: Math.max(0, Math.min(BOARD.width, x)), y: Math.max(0, Math.min(BOARD.height, y)) });

export interface BoardReader {
  readonly hostId: string;
  readonly threadId: string;
  readonly title: string;
}

interface WhiteboardDeskProps {
  readonly board: string;
  readonly store: BoardStore;
  readonly lockedReason: string | null;
  readonly readers: readonly BoardReader[];
  readonly onSend: (reader: BoardReader, text: string, picture: string) => boolean;
  readonly onClose: () => void;
}

type Tool = { readonly kind: "pen" | "eraser" | "text" } | { readonly kind: "note"; readonly paper: Paper };

interface Writing {
  readonly mark: "text" | Paper;
  readonly at: Spot;
  readonly left: number;
  readonly top: number;
}

export function WhiteboardDesk({ board, store, lockedReason, readers, onSend, onClose }: WhiteboardDeskProps) {
  const [tool, setTool] = useState<Tool>({ kind: "pen" });
  const [ink, setInk] = useState<Ink>("black");
  const [width, setWidth] = useState<keyof typeof PEN_WIDTHS>("medium");
  const [writing, setWriting] = useState<Writing | null>(null);
  const [isSending, setSending] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const isPressed = useRef(false);
  const isBlank = useSyncExternalStore(store.subscribe, () => store.isBlank(board));
  const canDraw = lockedReason === null;
  const nib: Nib = tool.kind === "eraser" ? { ink: "eraser", width: ERASER_WIDTH } : { ink, width: PEN_WIDTHS[width] };

  const undo = useCallback(() => store.undo(board), [store, board]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableKeyboardEvent(event)) return;
      const isUndo = event.code === "KeyZ" && (event.ctrlKey || event.metaKey);
      if (!isUndo && event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (!isUndo) onClose();
      else if (canDraw) undo();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [canDraw, undo, onClose]);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), SAID_FOR_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const track = (event: ReactPointerEvent): Spot | null => {
    const spot = canDraw ? store.aim!(board, event.clientX, event.clientY) : null;
    store.ownPen = spot && isOnBoard(spot) && (tool.kind === "pen" || tool.kind === "eraser") ? { ...spot, ink: nib.ink, isDown: isPressed.current } : null;
    return spot;
  };

  const press = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const spot = track(event);
    if (!spot || !isOnBoard(spot)) return;
    if (tool.kind === "text" || tool.kind === "note") {
      event.preventDefault();
      setWriting({ mark: tool.kind === "text" ? "text" : tool.paper, at: spot, left: event.clientX, top: event.clientY });
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    isPressed.current = true;
    store.press(board, nib, spot);
    track(event);
  };

  const drag = (event: ReactPointerEvent) => {
    if (isPressed.current) {
      for (const { clientX, clientY } of event.nativeEvent.getCoalescedEvents()) {
        const spot = store.aim!(board, clientX, clientY);
        if (spot) store.drag(keepOnBoard(spot));
      }
    }
    track(event);
  };

  const lift = (event: ReactPointerEvent) => {
    if (!isPressed.current) return;
    isPressed.current = false;
    store.lift();
    track(event);
  };

  const write = (text: string) => {
    const { mark, at } = writing!;
    setWriting(null);
    if (!text) return;
    const id = crypto.randomUUID().slice(0, 13);
    const words: NewWriting =
      mark === "text"
        ? { kind: "text", id, x: at.x, y: Math.max(0, Math.round(at.y - TEXT_SIZES[TEXT_OF[width]] / 2)), ink, size: TEXT_OF[width], text }
        : { kind: "note", id, x: stickAt(at.x, BOARD.width), y: stickAt(at.y, BOARD.height), paper: mark, text };
    store.write(board, words);
  };

  const send = async (reader: BoardReader, text: string) => {
    if (!onSend(reader, text, await photograph(store.marksOn(board)))) return;
    setSending(false);
    setSaid(`Sent to ${reader.title}`);
  };

  const choose = (next: Tool) => {
    setTool(next);
    setWriting(null);
  };

  return (
    <>
      <div
        className="board-surface"
        style={{ cursor: !canDraw ? "default" : tool.kind === "text" ? "text" : tool.kind === "note" ? "copy" : "crosshair" }}
        onPointerDown={press}
        onPointerMove={drag}
        onPointerUp={lift}
        onPointerCancel={lift}
        onPointerLeave={() => (store.ownPen = null)}
        onContextMenu={(event) => event.preventDefault()}
      />
      {writing && <Words key={`${writing.left}:${writing.top}`} writing={writing} onDone={write} onCancel={() => setWriting(null)} />}
      {isSending && <Letter readers={readers} onSend={send} onClose={() => setSending(false)} />}
      {(said ?? lockedReason) && <div className="board-said">{said ?? lockedReason}</div>}
      <div className="board-tools" role="toolbar" aria-label="Whiteboard">
        {canDraw && (
          <>
            {inks.map((each) => (
              <ToolButton key={each} label={`${each} pen`} isChosen={ink === each && (tool.kind === "pen" || tool.kind === "text")} onClick={() => { setInk(each); if (tool.kind !== "text") choose({ kind: "pen" }); }}>
                <Dot colour={INKS[each]} size="1.375rem" />
              </ToolButton>
            ))}
            <span className="board-gap" />
            {widths.map((each) => (
              <ToolButton key={each} label={`${each} line`} isChosen={width === each} onClick={() => setWidth(each)}>
                <Dot colour="currentColor" size={DOT_OF[each]} />
              </ToolButton>
            ))}
            <span className="board-gap" />
            <ToolButton label="Eraser" isChosen={tool.kind === "eraser"} onClick={() => choose({ kind: "eraser" })}><Eraser size={20} /></ToolButton>
            <ToolButton label="Write text" isChosen={tool.kind === "text"} onClick={() => choose({ kind: "text" })}><Type size={20} /></ToolButton>
            {papers.map((paper) => (
              <ToolButton key={paper} label={`${paper} sticky note`} isChosen={tool.kind === "note" && tool.paper === paper} onClick={() => choose({ kind: "note", paper })}>
                <span style={{ width: "1.25rem", height: "1.25rem", borderRadius: "0.125rem", background: PAPERS[paper], transform: "rotate(-4deg)" }} />
              </ToolButton>
            ))}
            <span className="board-gap" />
            <ToolButton label="Undo (Ctrl+Z)" onClick={undo}><Undo2 size={20} /></ToolButton>
            <ToolButton label="Wipe the board" isDisabled={isBlank} onClick={() => store.wipe(board)}><Trash2 size={20} /></ToolButton>
          </>
        )}
        <button type="button" className="btn primary" disabled={isBlank || readers.length === 0} title={readers.length === 0 ? "There is no robot here you may write to" : "Send the drawing to a robot"} onClick={() => setSending((open) => !open)}>
          <Send size={18} /> To a robot
        </button>
        <ToolButton label="Step back (Esc)" onClick={onClose}><X size={20} /></ToolButton>
      </div>
    </>
  );
}

interface ToolButtonProps {
  readonly label: string;
  readonly isChosen?: boolean;
  readonly isDisabled?: boolean;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}

function ToolButton({ label, isChosen = false, isDisabled = false, onClick, children }: ToolButtonProps) {
  return (
    <button type="button" className={`board-tool ${isChosen ? "is-chosen" : ""}`} aria-label={label} title={label} aria-pressed={isChosen} disabled={isDisabled} onClick={onClick}>
      {children}
    </button>
  );
}

function Dot({ colour, size }: { readonly colour: string; readonly size: string }) {
  return <span style={{ width: size, height: size, borderRadius: "50%", background: colour, boxShadow: "0 0 0 0.0625rem rgb(255 255 255 / 35%)" }} />;
}

function Words({ writing: { mark, left, top }, onDone, onCancel }: { readonly writing: Writing; readonly onDone: (text: string) => void; readonly onCancel: () => void }) {
  return (
    <input
      autoFocus
      className="board-words"
      aria-label={mark === "text" ? "Text for the board" : "Text for the sticky note"}
      placeholder={mark === "text" ? "Write, then Enter" : "Sticky note, then Enter"}
      maxLength={mark === "text" ? LONGEST_BOARD_TEXT : LONGEST_STICKY_NOTE}
      style={{ left: `clamp(0.75rem, ${left}px, calc(100% - 17rem))`, top, width: "16rem", transform: "translateY(-50%)" }}
      onBlur={({ target }) => onDone(target.value.trim())}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") onCancel();
      }}
    />
  );
}

function Letter({ readers, onSend, onClose }: { readonly readers: readonly BoardReader[]; readonly onSend: (reader: BoardReader, text: string) => Promise<void>; readonly onClose: () => void }) {
  const [text, setText] = useState(REQUEST);
  const [chosen, setChosen] = useState(0);
  const send = (event: FormEvent | ReactKeyboardEvent) => {
    event.preventDefault();
    if (text.trim()) void onSend(readers[chosen]!, text.trim());
  };
  return (
    <form className="board-letter" onSubmit={send}>
      <select aria-label="Which robot" value={chosen} onChange={({ target }) => setChosen(Number(target.value))}>
        {readers.map(({ hostId, threadId, title }, i) => (
          <option key={`${hostId}:${threadId}`} value={i}>{title}</option>
        ))}
      </select>
      <textarea
        autoFocus
        aria-label="Your words"
        value={text}
        onFocus={({ target }) => target.select()}
        onChange={({ target }) => setText(target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") onClose();
          if (event.key === "Enter" && !event.shiftKey) send(event);
        }}
      />
      <button type="submit" className="btn primary" disabled={!text.trim()}><ArrowUp size={18} /> Send with the drawing</button>
    </form>
  );
}
