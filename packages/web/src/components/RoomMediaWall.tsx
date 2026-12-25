import { memo, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Music, X } from "lucide-react";
import type { StandMediaItem } from "../lib/agentStand3d.ts";

export interface MediaLightboxProps {
  readonly items: readonly StandMediaItem[];
  readonly index: number;
  readonly onChangeIndex: (nextIndex: number) => void;
  readonly onClose: () => void;
}

export const MediaLightbox = memo(function MediaLightbox(props: MediaLightboxProps) {
  const { items, index, onChangeIndex, onClose } = props;
  const active = index >= 0 && index < items.length ? items[index]! : null;

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((index - 1 + items.length) % items.length);
      } else if (e.key === "ArrowRight" && items.length > 1) {
        e.preventDefault();
        onChangeIndex((index + 1) % items.length);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [active, index, items.length, onChangeIndex, onClose]);

  if (!active) return null;

  return createPortal(
    <div
      className="room-media-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={active.name}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onWheel={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="room-media-lightbox-close"
        onClick={onClose}
        aria-label="Close preview"
      >
        <X size={22} />
      </button>
      {items.length > 1 && (
        <>
          <button
            type="button"
            className="room-media-lightbox-nav is-prev"
            onClick={() => onChangeIndex((index - 1 + items.length) % items.length)}
            aria-label="Previous media"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            className="room-media-lightbox-nav is-next"
            onClick={() => onChangeIndex((index + 1) % items.length)}
            aria-label="Next media"
          >
            <ChevronRight size={26} />
          </button>
        </>
      )}
      <div className="room-media-lightbox-stage">
        {active.kind === "image" && (
          <img src={active.url} alt={active.name} draggable={false} />
        )}
        {active.kind === "video" && (
          <video src={active.url} controls autoPlay playsInline />
        )}
        {active.kind === "audio" && (
          <div className="room-media-lightbox-audio">
            <Music size={48} />
            <p>{active.name}</p>
            <audio src={active.url} controls autoPlay />
          </div>
        )}
        <div className="room-media-lightbox-meta">
          <span>{active.name}</span>
          <span>
            {index + 1} / {items.length}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
});
