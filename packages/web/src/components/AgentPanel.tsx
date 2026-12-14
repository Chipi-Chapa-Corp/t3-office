import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Brain,
  Check,
  CheckCheck,
  FileEdit,
  Loader2,
  Lock,
  Terminal,
  Unlock,
  Users,
  Volume2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import type {
  OfficeZone,
  T3ActivityItem,
  T3Message,
  T3ThreadStatus,
} from "@t3-office/protocol";
import {
  ChatMarkdown,
  MediaCard,
  detectMediaKind,
  resolveMediaSrc,
  type ChatMarkdownProps,
} from "./ChatMarkdown.tsx";

export interface AgentPanelProps {
  readonly activeZone: OfficeZone;
  readonly occupantCount: number;
  readonly messages: readonly T3Message[];
  readonly activity: readonly T3ActivityItem[];
  readonly threadStatus: T3ThreadStatus | null;
  readonly loadingMessages: boolean;
  readonly isRoomOwner: boolean;
  readonly roomUnlocked: boolean;
  readonly roomOffline: boolean;
  readonly roomOwnerName: string;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly onSettleRoom: (hostId: string, threadId: string) => void;
  readonly onToggleRoomLock: (hostId: string, threadId: string, unlocked: boolean) => void;
  readonly children: React.ReactNode;
}

const ACTIVE_STATUSES = new Set<T3ThreadStatus>([
  "running",
  "starting",
  "preparing",
  "queued",
  "waiting",
]);

const INITIAL_VISIBLE_MESSAGES = 24;

function renderActivityIcon(item: T3ActivityItem) {
  if (item.status === "running" || item.status === "in_progress" || item.status === "pending") {
    return <Loader2 size={12} className="spin" style={{ color: "#e4e4e7", flexShrink: 0 }} />;
  }
  if (item.status === "failed" || item.status === "error") {
    return <XCircle size={12} style={{ color: "#f87171", flexShrink: 0 }} />;
  }
  if (item.kind === "file") {
    return <FileEdit size={12} style={{ color: "#34d399", flexShrink: 0 }} />;
  }
  if (item.kind === "command") {
    return <Terminal size={12} style={{ color: "#a1a1aa", flexShrink: 0 }} />;
  }
  if (item.kind === "tool") {
    return <Wrench size={12} style={{ color: "#a1a1aa", flexShrink: 0 }} />;
  }
  return <Check size={12} style={{ color: "#34d399", flexShrink: 0 }} />;
}

const MessageRow = memo(function MessageRow({
  msg,
  hostId,
  threadId,
  onReadAloud,
  onOpenLightbox,
}: {
  readonly msg: T3Message;
  readonly hostId: string | null;
  readonly threadId: string | null;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly onOpenLightbox: ChatMarkdownProps["onOpenLightbox"];
}) {
  const isUser = msg.role === "user";

  return (
    <div className={`bubble-wrap ${isUser ? "is-user" : ""}`}>
      <div className="bubble">
        {(!isUser || msg.author) && (
          <div className="bubble-meta">
            <span className="chat-author">
              {msg.author ?? (isUser ? "You" : "Agent")}
              {msg.toolName ? ` · ${msg.toolName}` : ""}
            </span>
            {!isUser && hostId && msg.text.length > 0 && (
              <button
                className="icon-btn bubble-tts"
                onClick={() => onReadAloud(hostId, msg.text)}
                title="Read aloud"
              >
                <Volume2 size={12} />
              </button>
            )}
          </div>
        )}

        {msg.text.length > 0 && (
          <ChatMarkdown
            text={msg.text}
            hostId={hostId}
            threadId={threadId}
            onOpenLightbox={onOpenLightbox}
          />
        )}

        {msg.attachments.length > 0 && (
          <div className="attachment-gallery">
            {msg.attachments.map((attachment) => (
              <MediaCard key={attachment.id} {...attachment} onOpenLightbox={onOpenLightbox} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

interface Preview {
  readonly url: string;
  readonly caption: string;
}

function ImageLightbox({ image, onClose }: { image: Preview; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return createPortal(
    <dialog
      ref={dialog}
      className="lightbox"
      aria-label={image.caption}
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <img src={image.url} alt={image.caption} />
      <div className="media-caption">
        <span className="media-name">{image.caption}</span>
        <a className="media-action" href={image.url} target="_blank" rel="noreferrer">
          <ArrowUpRight size={18} /> Open
        </a>
        <button type="button" className="media-action" aria-label="Close preview" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

export const AgentPanel = memo(function AgentPanel(props: AgentPanelProps) {
  const {
    activeZone,
    occupantCount,
    messages,
    activity,
    threadStatus,
    loadingMessages,
    isRoomOwner,
    roomUnlocked,
    roomOffline,
    roomOwnerName,
    onReadAloud,
    onSettleRoom,
    onToggleRoomLock,
    children,
  } = props;

  const [preview, setPreview] = useState<Preview | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_MESSAGES);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedBottomRef = useRef(true);
  const lastZoneIdRef = useRef<string | null>(null);
  const handleOpenLightbox = useCallback((url: string, caption?: string) => {
    setPreview({ url, caption: caption || "Image" });
  }, []);

  useEffect(() => {
    setPreview(null);
    setVisibleCount(INITIAL_VISIBLE_MESSAGES);
  }, [activeZone.id]);

  const effectiveStatus = threadStatus ?? activeZone.status;
  const isWorking = effectiveStatus !== null && ACTIVE_STATUSES.has(effectiveStatus);
  const isCubicle = activeZone.kind === "cubicle";
  const settleTargetThreadId = isCubicle
    ? activeZone.writable &&
      activeZone.targetThreadId &&
      activeZone.targetThreadId !== activeZone.threadId
      ? activeZone.targetThreadId
      : null
    : activeZone.threadId;
  const liveMedia = activity.filter((a) => a.kind === "media" && a.detail);
  const latestReasoning = [...activity].reverse().find((a) => a.kind === "reasoning") ?? null;
  const recentSteps = activity.filter((a) => a.kind !== "reasoning" && a.kind !== "media").slice(-5);
  const nonEmptyMessages = messages.filter(
    (m) => m.text.trim().length > 0 || m.attachments.length > 0,
  );
  const hiddenCount = Math.max(0, nonEmptyMessages.length - visibleCount);
  const visibleMessages = hiddenCount > 0 ? nonEmptyMessages.slice(hiddenCount) : nonEmptyMessages;
  const activityKey = activity.map((a) => `${a.id}:${a.status}:${a.title}`).join("|");
  const canInteract = !roomOffline && (isRoomOwner || roomUnlocked);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    isPinnedBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 88;
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const zoneChanged = lastZoneIdRef.current !== activeZone.id;
    lastZoneIdRef.current = activeZone.id;
    if (zoneChanged || isPinnedBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      isPinnedBottomRef.current = true;
    }
  }, [messages.length, activeZone.id, isWorking, activityKey]);

  return (
    <div className="drawer-inner">
      <div className="drawer-header">
        <div
          className="room-title-badge"
          style={{
            background: `${activeZone.accentColor}26`,
            boxShadow: `inset 0 0 0 1px ${activeZone.accentColor}66`,
          }}
        >
          <span
            className="room-title-dot"
            style={{ background: activeZone.accentColor }}
          />
          <h2 className="drawer-title">{activeZone.label}</h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {occupantCount > 1 && (
            <span className="pill">
              <Users size={12} /> {occupantCount}
            </span>
          )}
          {activeZone.hostId && activeZone.threadId && (
            isRoomOwner ? (
              <button
                className={`btn soft ${roomUnlocked ? "lock-open" : "lock-closed"}`}
                onClick={() =>
                  onToggleRoomLock(activeZone.hostId!, activeZone.threadId!, !roomUnlocked)
                }
                title={
                  roomUnlocked
                    ? "Unlocked: guests can write & build here (click to lock)"
                    : "Locked: view-only for guests (click to unlock)"
                }
              >
                {roomUnlocked ? <Unlock size={14} /> : <Lock size={14} />}
                {roomUnlocked ? "Unlocked" : "Locked"}
              </button>
            ) : (
              <span className="pill" title={roomUnlocked ? "Unlocked by owner" : "Locked by owner"}>
                {roomUnlocked ? <Unlock size={12} /> : <Lock size={12} />}
                {roomUnlocked ? "Unlocked" : "Locked"}
              </span>
            )
          )}
          {isRoomOwner && activeZone.hostId && settleTargetThreadId && (
            <button
              className="btn soft"
              onClick={() => onSettleRoom(activeZone.hostId!, settleTargetThreadId)}
              title={
                isCubicle
                  ? "Settle this subagent in T3"
                  : "Settle thread in T3 and archive room furniture"
              }
            >
              <CheckCheck size={14} /> Settle
            </button>
          )}
        </div>
      </div>

      <div className="drawer-body chat-stream" ref={scrollRef} onScroll={handleScroll}>
        {loadingMessages && nonEmptyMessages.length === 0 ? (
          <div className="chat-empty">Loading…</div>
        ) : nonEmptyMessages.length === 0 ? (
          <div className="chat-empty">
            {canInteract ? "Hold V or type below to start." : "No messages yet."}
          </div>
        ) : (
          <>
            {hiddenCount > 0 && (
              <button
                type="button"
                className="load-older-btn"
                onClick={() => setVisibleCount((c) => c + 40)}
              >
                Show older messages ({hiddenCount})
              </button>
            )}
            {visibleMessages.map((msg) => (
              <MessageRow
                key={msg.id}
                msg={msg}
                hostId={activeZone.hostId}
                threadId={activeZone.targetThreadId}
                onReadAloud={onReadAloud}
                onOpenLightbox={handleOpenLightbox}
              />
            ))}
          </>
        )}
        {liveMedia.length > 0 && (
          <div className="bubble-wrap">
            <div className="bubble">
              <div className="attachment-gallery">
                {liveMedia.map((item) => {
                  const src = item.detail!;
                  const kind = detectMediaKind(src);
                  const url = resolveMediaSrc(src, activeZone.hostId, activeZone.targetThreadId);
                  return (
                    <MediaCard
                      key={item.id}
                      kind={kind}
                      url={url}
                      name={item.title}
                      onOpenLightbox={handleOpenLightbox}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {isWorking && (
          <div className="agent-progress">
            <div className="agent-progress-head">
              <Loader2 size={13} className="spin" style={{ color: "#e4e4e7" }} />
              <span>
                {effectiveStatus === "waiting"
                  ? "Waiting…"
                  : effectiveStatus === "queued"
                    ? "Queued…"
                    : "Working…"}
              </span>
            </div>
            {latestReasoning?.detail && (
              <div className="agent-progress-thought">
                <Brain size={12} style={{ color: "#71717a", flexShrink: 0, marginTop: 2 }} />
                <span>{latestReasoning.detail}</span>
              </div>
            )}
            {recentSteps.length > 0 && (
              <div className="agent-progress-steps">
                {recentSteps.map((step) => (
                  <div key={step.id} className="agent-progress-step">
                    {renderActivityIcon(step)}
                    <span className="agent-progress-step-title">{step.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {canInteract ? (
        children
      ) : (
        <div className="locked-bar">
          <Lock size={15} />
          <span>
            {roomOffline
              ? `${roomOwnerName || "Owner"}'s T3 is turned off`
              : `Locked by ${roomOwnerName || "owner"} — view only`}
          </span>
        </div>
      )}

      {preview && <ImageLightbox image={preview} onClose={() => setPreview(null)} />}
    </div>
  );
});
