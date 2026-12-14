import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Images,
  Maximize2,
  Minimize2,
  Music,
  X,
} from "lucide-react";
import type { T3ActivityItem, T3Message } from "@t3-office/protocol";
import { collectAgentMediaItems, type AgentStandMediaItem } from "./AgentStandBoard.tsx";

export interface RoomMediaWallProps {
  readonly zoneTitle: string;
  readonly hostId: string;
  readonly threadId: string;
  readonly messages: readonly T3Message[];
  readonly activity: readonly T3ActivityItem[];
  readonly totalMediaCount: number;
}

export const RoomMediaWall = memo(function RoomMediaWall(props: RoomMediaWallProps) {
  const { zoneTitle, hostId, threadId, messages, activity, totalMediaCount } = props;
  const [collapsed, setCollapsed] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCollapsed(false);
    setLightboxIdx(null);
    setFailedIds(new Set());
  }, [hostId, threadId]);

  const rawItems = useMemo(
    () => collectAgentMediaItems(messages, activity, hostId, threadId),
    [messages, activity, hostId, threadId],
  );

  const items = useMemo(
    () => rawItems.filter((item) => !failedIds.has(item.id)),
    [rawItems, failedIds],
  );

  const markFailed = useCallback((id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setLightboxIdx(null);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setLightboxIdx((i) => (i === null ? null : (i - 1 + items.length) % items.length));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setLightboxIdx((i) => (i === null ? null : (i + 1) % items.length));
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [lightboxIdx, items.length]);

  if (items.length === 0 && totalMediaCount === 0) {
    return null;
  }

  const activeLightbox: AgentStandMediaItem | null =
    lightboxIdx !== null && lightboxIdx >= 0 && lightboxIdx < items.length
      ? items[lightboxIdx]!
      : null;

  if (collapsed) {
    return (
      <button
        type="button"
        className="media-wall-collapsed-pill"
        onClick={() => setCollapsed(false)}
        title="Expand Media Wall"
      >
        <Images size={18} />
        <span>Media ({items.length || totalMediaCount})</span>
        <Maximize2 size={15} />
      </button>
    );
  }

  return (
    <>
      <section
        className="room-media-wall"
        aria-label={`${zoneTitle} Media Wall`}
        onWheel={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
      >
        <header className="room-media-wall-head">
          <div className="room-media-wall-title">
            <Images size={19} />
            <span>Media</span>
            <span className="room-media-wall-count">{items.length || totalMediaCount}</span>
          </div>
          <button
            type="button"
            className="room-media-wall-collapse"
            onClick={() => setCollapsed(true)}
            title="Minimize Media Wall"
            aria-label="Minimize Media Wall"
          >
            <Minimize2 size={16} />
          </button>
        </header>

        <div ref={scrollRef} className="room-media-wall-scroll">
          {items.length === 0 ? (
            <div className="room-media-wall-loading">Loading media…</div>
          ) : (
            <div className="room-media-wall-grid">
              {items.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className={`room-media-wall-tile is-${item.kind}`}
                  onClick={() => setLightboxIdx(idx)}
                  title={`Click to enlarge: ${item.name}`}
                >
                  {item.kind === "image" && (
                    <img
                      src={item.url}
                      alt={item.name}
                      loading="lazy"
                      draggable={false}
                      onError={() => markFailed(item.id)}
                    />
                  )}
                  {item.kind === "video" && (
                    <div className="room-media-wall-video-wrap">
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        onError={() => markFailed(item.id)}
                      />
                      <span className="room-media-wall-badge">
                        <Film size={15} />
                        <span>Video</span>
                      </span>
                    </div>
                  )}
                  {item.kind === "audio" && (
                    <div className="room-media-wall-audio-wrap">
                      <Music size={30} />
                      <span>{item.name}</span>
                    </div>
                  )}
                  <span className="room-media-wall-caption">{item.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {activeLightbox &&
        createPortal(
          <div
            className="room-media-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={activeLightbox.name}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setLightboxIdx(null);
            }}
            onWheel={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="room-media-lightbox-close"
              onClick={() => setLightboxIdx(null)}
              aria-label="Close preview"
            >
              <X size={22} />
            </button>
            {items.length > 1 && (
              <>
                <button
                  type="button"
                  className="room-media-lightbox-nav is-prev"
                  onClick={() =>
                    setLightboxIdx((i) =>
                      i === null ? null : (i - 1 + items.length) % items.length,
                    )
                  }
                  aria-label="Previous media"
                >
                  <ChevronLeft size={26} />
                </button>
                <button
                  type="button"
                  className="room-media-lightbox-nav is-next"
                  onClick={() =>
                    setLightboxIdx((i) => (i === null ? null : (i + 1) % items.length))
                  }
                  aria-label="Next media"
                >
                  <ChevronRight size={26} />
                </button>
              </>
            )}
            <div className="room-media-lightbox-stage">
              {activeLightbox.kind === "image" && (
                <img src={activeLightbox.url} alt={activeLightbox.name} draggable={false} />
              )}
              {activeLightbox.kind === "video" && (
                <video src={activeLightbox.url} controls autoPlay playsInline />
              )}
              {activeLightbox.kind === "audio" && (
                <div className="room-media-lightbox-audio">
                  <Music size={48} />
                  <p>{activeLightbox.name}</p>
                  <audio src={activeLightbox.url} controls autoPlay />
                </div>
              )}
              <div className="room-media-lightbox-meta">
                <span>{activeLightbox.name}</span>
                <span>
                  {(lightboxIdx ?? 0) + 1} / {items.length}
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
});
