import type { OpenPage, PageThread } from "@t3-office/protocol";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import type { PageStore } from "../lib/pages/pageStore.ts";
import "./WhiteboardDesk.css";

interface PagesDeskProps {
  readonly thread: PageThread;
  readonly store: PageStore;
  readonly onClose: () => void;
}

const isOnOwnersMachine = (address: string): boolean => /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(address);
const leadsSomewhere = ({ address }: OpenPage, isOwn: boolean): boolean => /^https?:/.test(address) && (isOwn || !isOnOwnersMachine(address));

export function PagesDesk({ thread, store, onClose }: PagesDeskProps) {
  const { hostId, threadId } = thread;
  const shown = useSyncExternalStore(store.subscribe, () => store.shown(thread));
  const opened = useSyncExternalStore(store.subscribe, () => store.opened);
  const pages = shown?.pages ?? [];
  const page = pages.find(({ id }) => id === opened?.pageId);
  const newest = page ? null : (pages[0]?.id ?? null);

  useEffect(() => {
    if (newest) store.open({ hostId, threadId, pageId: newest });
  }, [store, hostId, threadId, newest]);
  useEffect(() => () => store.open(null), [store]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  return (
    <>
      <div className="board-surface" onClick={onClose} />
      <div className="board-tools" role="toolbar" aria-label="Open pages">
        {pages.length > 1 &&
          pages.map(({ id, title }) => (
            <button
              key={id}
              type="button"
              className={`board-tool ${id === page?.id ? "is-chosen" : ""}`}
              style={{ display: "block", width: "auto", maxWidth: "11rem", padding: "0 0.875rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              title={title}
              aria-pressed={id === page?.id}
              onClick={() => store.open({ hostId, threadId, pageId: id })}
            >
              {title}
            </button>
          ))}
        {page && leadsSomewhere(page, shown!.isOwn) && (
          <a className="btn primary" style={{ textDecoration: "none" }} href={page.address} target="_blank" rel="noreferrer">
            <ExternalLink size={18} /> Open for real
          </a>
        )}
        {shown?.isOwn && (
          <button type="button" className="btn" role="switch" aria-checked={shown.isShared} onClick={() => store.share(thread, !shown.isShared)}>
            <span style={{ width: "2.25rem", padding: "0.1875rem", borderRadius: "999px", background: shown.isShared ? "var(--accent)" : "rgb(255 255 255 / 25%)" }}>
              <span style={{ display: "block", width: "0.875rem", height: "0.875rem", marginLeft: shown.isShared ? "auto" : 0, borderRadius: "50%", background: "#fff" }} />
            </span>
            Show to everybody who may read this thread
          </button>
        )}
        {shown?.pages === null && <span style={{ padding: "0 0.75rem" }}>Only the owner of the room sees these pages</span>}
        <button type="button" className="board-tool" aria-label="Step back (Esc)" title="Step back (Esc)" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
    </>
  );
}
