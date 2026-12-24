import "../lib/whiteboard/excalidrawAssets.ts";
import { Excalidraw, MainMenu, useHandleLibrary } from "@excalidraw/excalidraw";
import type { AppState, Collaborator, ExcalidrawImperativeAPI, LibraryItems, SocketId } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { BOARD } from "@t3-office/protocol";
import { ArrowUp, Send, X } from "lucide-react";
import { type FormEvent, type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AvatarStore } from "../lib/avatarStore.ts";
import { isEditableElement } from "../lib/keyboardShortcuts.ts";
import { BoardLink } from "../lib/whiteboard/boardLink.ts";
import { regionOf } from "../lib/whiteboard/boardPicture.ts";
import type { BoardStore } from "../lib/whiteboard/boardStore.ts";
import { idWithHue } from "../lib/whiteboard/cursorHue.ts";
import { filesById, readElements, readFiles } from "../lib/whiteboard/scene.ts";
import "./WhiteboardDesk.css";

const REQUEST = "Do it like on the whiteboard.";
const SAID_FOR_MS = 2600;
const COVERS_AFTER_MS = 700;
const LIBRARY_KEY = "t3-office:board-library";
const ROOM_AROUND = 0.86;
const LIBRARY = {
  load: () => ({ libraryItems: JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? "[]") as LibraryItems }),
  save: ({ libraryItems }: { readonly libraryItems: LibraryItems }) => localStorage.setItem(LIBRARY_KEY, JSON.stringify(libraryItems)),
};
const UI_OPTIONS = { canvasActions: { changeViewBackgroundColor: false, saveToActiveFile: false, toggleTheme: true } } as const;

export interface BoardReader {
  readonly hostId: string;
  readonly threadId: string;
  readonly title: string;
}

interface WhiteboardDeskProps {
  readonly board: string;
  readonly store: BoardStore;
  readonly people: AvatarStore;
  readonly lockedReason: string | null;
  readonly readers: readonly BoardReader[];
  readonly onSend: (reader: BoardReader, text: string, board: string) => boolean;
  readonly onClose: () => void;
}

function isAtRest(state: AppState): boolean {
  const { activeTool, editingTextElement, editingLinearElement, newElement, multiElement, croppingElementId, openDialog, openMenu, openPopup, openSidebar, contextMenu, activeEmbeddable } = state;
  const busy = [editingTextElement, editingLinearElement, newElement, multiElement, croppingElementId, openDialog, openMenu, openPopup, openSidebar, contextMenu, activeEmbeddable];
  return activeTool.type === "selection" && busy.every((each) => !each);
}

function openScene(store: BoardStore, board: string) {
  const scene = store.sceneOn(board);
  const elements = readElements(scene.elements);
  const region = regionOf(elements.filter(({ isDeleted }) => !isDeleted));
  const zoom = Math.min(innerWidth / region.width, innerHeight / ((region.width * BOARD.height) / BOARD.width)) * ROOM_AROUND;
  const appState = {
    viewBackgroundColor: "#ffffff",
    zoom: { value: zoom as AppState["zoom"]["value"] },
    scrollX: (innerWidth / zoom - region.width) / 2 - region.x,
    scrollY: (innerHeight / zoom - (region.width * BOARD.height) / BOARD.width) / 2 - region.y,
  };
  return { elements, files: filesById(readFiles(scene.files)), appState };
}

export function WhiteboardDesk(props: WhiteboardDeskProps) {
  const isOpened = useSyncExternalStore(props.store.subscribe, () => props.store.isOpened(props.board));
  return isOpened ? <Desk {...props} /> : null;
}

function Desk({ board, store, people, lockedReason, readers, onSend, onClose }: WhiteboardDeskProps) {
  const [scene] = useState(() => openScene(store, board));
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [isSending, setSending] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const link = useRef<BoardLink | null>(null);
  const isBlank = useSyncExternalStore(store.subscribe, () => store.isBlank(board));

  useHandleLibrary({ excalidrawAPI: api, adapter: LIBRARY });

  useEffect(() => {
    const timer = setTimeout(() => (store.isCoveringWorld = true), COVERS_AFTER_MS);
    return () => {
      clearTimeout(timer);
      store.isCoveringWorld = false;
    };
  }, [store]);

  useEffect(() => {
    if (!api) return;
    link.current = new BoardLink(store, board, api);
    return () => link.current!.stop();
  }, [api, store, board]);

  useEffect(() => {
    if (!api) return;
    let shown = "";
    let frame = 0;
    const show = () => {
      const present = [...people.values()].filter(({ id, atBoard }) => atBoard === board && id !== store.selfId);
      const hands = present.map(({ id, name, color }) => ({ id, name, color, hand: store.handOf(board, id) }));
      const next = JSON.stringify(hands);
      if (next === shown) return;
      shown = next;
      const collaborators = hands.map(({ id, name, color, hand }): [SocketId, Collaborator] => [
        id as SocketId,
        {
          id: idWithHue(id, color),
          username: name,
          ...(hand && { pointer: { x: hand.x, y: hand.y, tool: hand.tool }, button: hand.isDown ? "down" : "up", selectedElementIds: Object.fromEntries(hand.selected.map((element) => [element, true as const])) }),
        },
      ]);
      api.updateScene({ collaborators: new Map(collaborators) });
    };
    const showNextFrame = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(show);
    };
    show();
    const unfollow = [store.subscribeHands(showNextFrame), people.subscribe(showNextFrame)];
    return () => {
      cancelAnimationFrame(frame);
      for (const stop of unfollow) stop();
    };
  }, [api, store, people, board]);

  useEffect(() => {
    if (!api) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isSending || isEditableElement(event.target) || !isAtRest(api.getAppState())) return;
      event.preventDefault();
      event.stopPropagation();
      const { selectedElementIds, editingGroupId } = api.getAppState();
      if (Object.keys(selectedElementIds).length === 0 && !editingGroupId) onClose();
      else api.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null } });
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [api, isSending, onClose]);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), SAID_FOR_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const send = (reader: BoardReader, text: string) => {
    if (!onSend(reader, text, board)) return;
    setSending(false);
    setSaid(`Sent to ${reader.title}`);
  };

  return (
    <div className="board-desk" data-takes-all-keys>
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={scene}
        isCollaborating
        autoFocus
        handleKeyboardGlobally
        aiEnabled={false}
        viewModeEnabled={lockedReason !== null}
        UIOptions={UI_OPTIONS}
        onChange={(elements, _, files) => link.current?.change(elements, files)}
        onPointerUpdate={({ pointer, button }) => store.point(board, { ...pointer, isDown: button === "down", selected: Object.keys(api!.getAppState().selectedElementIds).slice(0, 200) })}
        renderTopRightUI={() => (
          <>
            <button type="button" className="btn primary" disabled={isBlank || readers.length === 0} title={readers.length === 0 ? "There is no robot here you may write to" : "Send the drawing to a robot"} onClick={() => setSending((open) => !open)}>
              <Send size={18} /> To a robot
            </button>
            <button type="button" className="btn" title="Step back (Esc)" aria-label="Step back (Esc)" onClick={onClose}>
              <X size={18} />
            </button>
          </>
        )}
      >
        <MainMenu>
          <MainMenu.DefaultItems.LoadScene />
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.CommandPalette />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ToggleTheme />
        </MainMenu>
      </Excalidraw>
      {isSending && <Letter readers={readers} onSend={send} onClose={() => setSending(false)} />}
      {(said ?? lockedReason) && <div className="board-said">{said ?? lockedReason}</div>}
    </div>
  );
}

function Letter({ readers, onSend, onClose }: { readonly readers: readonly BoardReader[]; readonly onSend: (reader: BoardReader, text: string) => void; readonly onClose: () => void }) {
  const [text, setText] = useState(REQUEST);
  const [chosen, setChosen] = useState(0);
  const send = (event: FormEvent | ReactKeyboardEvent) => {
    event.preventDefault();
    if (text.trim()) onSend(readers[chosen]!, text.trim());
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
