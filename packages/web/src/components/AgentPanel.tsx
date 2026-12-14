import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  Brain,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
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
  readonly userColorByName: ReadonlyMap<string, string>;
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

const AUTHOR_PALETTE = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fb7185",
  "#fbbf24",
  "#60a5fa",
  "#f472b6",
  "#2dd4bf",
] as const;

const ATTRIBUTED_USER_PREFIX = /^\[([^\]]{1,48})\]:\s*/;

function parseAttributedUserMessage(
  text: string,
): { readonly authorName: string; readonly cleanText: string } | null {
  const match = ATTRIBUTED_USER_PREFIX.exec(text);
  if (!match) return null;
  const authorName = match[1]!.trim();
  if (authorName.length === 0) return null;
  return {
    authorName,
    cleanText: text.slice(match[0].length),
  };
}

function resolveAuthorColor(
  authorName: string,
  userColorByName: ReadonlyMap<string, string>,
): string {
  const mapped = userColorByName.get(authorName.toLowerCase());
  if (mapped) return mapped;
  let hash = 2166136261;
  for (let i = 0; i < authorName.length; i += 1) {
    hash ^= authorName.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return AUTHOR_PALETTE[(hash >>> 0) % AUTHOR_PALETTE.length]!;
}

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
    return <Terminal size={12} style={{ color: "#9398a4", flexShrink: 0 }} />;
  }
  if (item.kind === "tool") {
    return <Wrench size={12} style={{ color: "#9398a4", flexShrink: 0 }} />;
  }
  return <Check size={12} style={{ color: "#34d399", flexShrink: 0 }} />;
}

const WorkSegmentCard = memo(function WorkSegmentCard({
  items,
  expanded,
  onToggle,
}: {
  readonly items: readonly T3ActivityItem[];
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const reasoningItems = items.filter(
    (a) => a.kind === "reasoning" && Boolean(a.detail?.trim() || a.title.trim()),
  );
  const stepItems = items.filter((a) => a.kind !== "reasoning");
  const hasError = stepItems.some((s) => s.status === "failed" || s.status === "error");
  const label =
    stepItems.length > 0
      ? `Worked · ${stepItems.length} ${stepItems.length === 1 ? "step" : "steps"}`
      : reasoningItems.length > 1
        ? `Thought · ${reasoningItems.length} steps`
        : "Thought";

  return (
    <div className={`agent-progress is-segment ${expanded ? "is-expanded" : ""}`}>
      <button
        type="button"
        className="agent-progress-head"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <span className="agent-progress-head-left">
          {stepItems.length > 0 ? (
            hasError ? (
              <XCircle size={12} style={{ color: "#f87171", flexShrink: 0 }} />
            ) : (
              <Check size={12} style={{ color: "#34d399", flexShrink: 0 }} />
            )
          ) : (
            <Brain size={12} style={{ color: "#8c93a5", flexShrink: 0 }} />
          )}
          <span>{label}</span>
        </span>
        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>

      {expanded && (
        <div className="agent-progress-body">
          {reasoningItems.map((thought) => (
            <div key={thought.id} className="agent-progress-thought">
              <Brain size={13} style={{ color: "#8c93a5", flexShrink: 0, marginTop: 3 }} />
              <span>{thought.detail?.trim() || thought.title}</span>
            </div>
          ))}
          {stepItems.length > 0 && (
            <div className="agent-progress-steps">
              {stepItems.map((step) => (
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
  );
});

const MessageRow = memo(function MessageRow({
  msg,
  hostId,
  threadId,
  userColorByName,
  onReadAloud,
  onOpenLightbox,
}: {
  readonly msg: T3Message;
  readonly hostId: string | null;
  readonly threadId: string | null;
  readonly userColorByName: ReadonlyMap<string, string>;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly onOpenLightbox: ChatMarkdownProps["onOpenLightbox"];
}) {
  const isUser = msg.role === "user";
  const attributed = isUser ? parseAttributedUserMessage(msg.text) : null;
  const displayAuthor = attributed?.authorName ?? msg.author;
  const renderedText = attributed ? attributed.cleanText : msg.text;
  const authorColor =
    isUser && displayAuthor ? resolveAuthorColor(displayAuthor, userColorByName) : null;

  const isMediaOnly = renderedText.length === 0 && msg.attachments.length > 0;

  if (isMediaOnly) {
    return (
      <div className={`bubble-wrap ${isUser ? "is-user" : ""}`}>
        {isUser && displayAuthor && (
          <div className="bubble-media-author" style={{ color: authorColor ?? undefined }}>
            {displayAuthor}
          </div>
        )}
        <div className="attachment-gallery is-standalone">
          {msg.attachments.map((attachment) => (
            <MediaCard key={attachment.id} {...attachment} onOpenLightbox={onOpenLightbox} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`bubble-wrap ${isUser ? "is-user" : ""}`}>
      <div className="bubble">
        {isUser ? (
          displayAuthor && (
            <div className="bubble-meta">
              <span className="chat-author is-colored" style={{ color: authorColor ?? undefined }}>
                {displayAuthor}
              </span>
            </div>
          )
        ) : (
          <div className="bubble-meta">
            <span className="chat-author">
              {msg.author ?? "Agent"}
              {msg.toolName ? ` · ${msg.toolName}` : ""}
            </span>
            {hostId && renderedText.length > 0 && (
              <button
                type="button"
                className="icon-btn bubble-tts"
                onClick={() => onReadAloud(hostId, renderedText)}
                title="Read aloud"
              >
                <Volume2 size={13} />
              </button>
            )}
          </div>
        )}

        {renderedText.length > 0 && (
          <ChatMarkdown
            text={renderedText}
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
          <ArrowUpRight size={17} /> Open
        </a>
        <button type="button" className="media-action" aria-label="Close preview" onClick={onClose}>
          <X size={17} />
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
    userColorByName,
    onReadAloud,
    onSettleRoom,
    onToggleRoomLock,
    children,
  } = props;

  const [preview, setPreview] = useState<Preview | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_MESSAGES);
  const [activityOpen, setActivityOpen] = useState(true);
  const [expandedSegments, setExpandedSegments] = useState<ReadonlySet<string>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedBottomRef = useRef(true);
  const lastZoneIdRef = useRef<string | null>(null);
  const handleOpenLightbox = useCallback((url: string, caption?: string) => {
    setPreview({ url, caption: caption || "Image" });
  }, []);

  const toggleSegment = useCallback((segmentKey: string) => {
    setExpandedSegments((prev) => {
      const next = new Set(prev);
      if (next.has(segmentKey)) {
        next.delete(segmentKey);
      } else {
        next.add(segmentKey);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setPreview(null);
    setVisibleCount(INITIAL_VISIBLE_MESSAGES);
    setActivityOpen(true);
    setExpandedSegments(new Set());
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
  const nonEmptyMessages = useMemo(
    () => messages.filter((m) => m.text.trim().length > 0 || m.attachments.length > 0),
    [messages],
  );
  const hiddenCount = Math.max(0, nonEmptyMessages.length - visibleCount);
  const visibleMessages = useMemo(
    () => (hiddenCount > 0 ? nonEmptyMessages.slice(hiddenCount) : nonEmptyMessages),
    [nonEmptyMessages, hiddenCount],
  );
  const [failedMediaIds, setFailedMediaIds] = useState<ReadonlySet<string>>(() => new Set());
  const markMediaFailed = useCallback((id: string) => {
    setFailedMediaIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const liveMedia = useMemo(
    () => activity.filter((a) => a.kind === "media" && a.detail && !failedMediaIds.has(a.id)),
    [activity, failedMediaIds],
  );
  const workItems = useMemo(() => activity.filter((a) => a.kind !== "media"), [activity]);

  const { segmentsAfterIndex, tailWorkItems } = useMemo(() => {
    const segMap = new Map<number, T3ActivityItem[]>();
    for (let i = 0; i < visibleMessages.length - 1; i += 1) {
      const posA = visibleMessages[i]!.position;
      const posB = visibleMessages[i + 1]!.position;
      if (posA === undefined || posB === undefined || posB <= posA) continue;
      const between = workItems.filter(
        (item) => item.position !== undefined && item.position > posA && item.position < posB,
      );
      if (between.length > 0) {
        segMap.set(i, between);
      }
    }
    const lastVisible = visibleMessages[visibleMessages.length - 1] ?? null;
    const lastPos = lastVisible?.position;
    const tail =
      lastPos !== undefined
        ? workItems.filter((item) => item.position === undefined || item.position > lastPos)
        : workItems;
    return { segmentsAfterIndex: segMap, tailWorkItems: tail };
  }, [visibleMessages, workItems]);

  const lastVisibleMessage = visibleMessages[visibleMessages.length - 1] ?? null;
  const latestReasoning = [...tailWorkItems].reverse().find((a) => a.kind === "reasoning") ?? null;
  const recentSteps = tailWorkItems.filter((a) => a.kind !== "reasoning").slice(-5);
  const hasActivityDetails = Boolean(latestReasoning?.detail) || recentSteps.length > 0;
  const showCompletedTailSegment =
    !isWorking && lastVisibleMessage?.role === "user" && tailWorkItems.length > 0;
  const activityKey = activity
    .map((a) => `${a.id}:${a.status}:${a.title}:${a.detail?.length ?? 0}:${a.position ?? ""}`)
    .join("|");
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
        <div className="drawer-title-group">
          <span
            className="room-title-dot"
            style={{
              background: activeZone.accentColor,
              boxShadow: `0 0 10px ${activeZone.accentColor}77`,
            }}
          />
          <h2 className="drawer-title">{activeZone.label}</h2>
        </div>

        <div className="drawer-header-actions">
          {occupantCount > 1 && (
            <span className="pill" title={`${occupantCount} people in room`}>
              <Users size={12} /> {occupantCount}
            </span>
          )}
          {activeZone.hostId && activeZone.threadId && (
            isRoomOwner ? (
              <button
                type="button"
                className={`header-action-btn ${roomUnlocked ? "is-unlocked" : "is-locked"}`}
                onClick={() =>
                  onToggleRoomLock(activeZone.hostId!, activeZone.threadId!, !roomUnlocked)
                }
                title={
                  roomUnlocked
                    ? "Unlocked: guests can write & build here (click to lock)"
                    : "Locked: view-only for guests (click to unlock)"
                }
              >
                {roomUnlocked ? <Unlock size={13} /> : <Lock size={13} />}
                <span>{roomUnlocked ? "Unlocked" : "Locked"}</span>
              </button>
            ) : (
              <span className="pill" title={roomUnlocked ? "Unlocked by owner" : "Locked by owner"}>
                {roomUnlocked ? <Unlock size={12} /> : <Lock size={12} />}
                <span>{roomUnlocked ? "Open" : "Locked"}</span>
              </span>
            )
          )}
          {isRoomOwner && activeZone.hostId && settleTargetThreadId && (
            <button
              type="button"
              className="header-action-btn"
              onClick={() => onSettleRoom(activeZone.hostId!, settleTargetThreadId)}
              title={
                isCubicle
                  ? "Settle this subagent in T3"
                  : "Settle thread in T3 and archive room furniture"
              }
            >
              <CheckCheck size={13} />
              <span>Settle</span>
            </button>
          )}
        </div>
      </div>

      <div className="drawer-body chat-stream" ref={scrollRef} onScroll={handleScroll}>
        {loadingMessages && nonEmptyMessages.length === 0 ? (
          <div className="chat-empty">Loading…</div>
        ) : nonEmptyMessages.length === 0 ? (
          <div className="chat-empty">
            {canInteract ? "Press V to talk or type below to start." : "No messages yet."}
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
            {visibleMessages.map((msg, idx) => {
              const gapItems = segmentsAfterIndex.get(idx);
              const segKey = `seg:${msg.id}`;
              return (
                <Fragment key={msg.id}>
                  <MessageRow
                    msg={msg}
                    hostId={activeZone.hostId}
                    threadId={activeZone.targetThreadId}
                    userColorByName={userColorByName}
                    onReadAloud={onReadAloud}
                    onOpenLightbox={handleOpenLightbox}
                  />
                  {gapItems && gapItems.length > 0 && (
                    <WorkSegmentCard
                      items={gapItems}
                      expanded={expandedSegments.has(segKey)}
                      onToggle={() => toggleSegment(segKey)}
                    />
                  )}
                </Fragment>
              );
            })}
            {showCompletedTailSegment && (
              <WorkSegmentCard
                items={tailWorkItems}
                expanded={expandedSegments.has("seg:tail")}
                onToggle={() => toggleSegment("seg:tail")}
              />
            )}
          </>
        )}

        {liveMedia.length > 0 && (
          <div className="bubble-wrap">
            <div className="attachment-gallery is-standalone">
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
                    onError={() => markMediaFailed(item.id)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {isWorking && (
          <div className="agent-progress">
            <button
              type="button"
              className="agent-progress-head"
              onClick={() => setActivityOpen((open) => !open)}
              aria-expanded={activityOpen}
            >
              <span className="agent-progress-head-left">
                <Loader2 size={13} className="spin" style={{ color: "#e4e6ec" }} />
                <span>
                  {effectiveStatus === "waiting"
                    ? "Waiting"
                    : effectiveStatus === "queued"
                      ? "Queued"
                      : "Working"}
                </span>
                {recentSteps.length > 0 && (
                  <span className="agent-progress-count">{recentSteps.length}</span>
                )}
              </span>
              {hasActivityDetails &&
                (activityOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
            </button>

            {activityOpen && hasActivityDetails && (
              <div className="agent-progress-body">
                {latestReasoning?.detail && (
                  <div className="agent-progress-thought">
                    <Brain size={13} style={{ color: "#8c93a5", flexShrink: 0, marginTop: 3 }} />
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
        )}
      </div>

      {canInteract ? (
        children
      ) : (
        <div className="locked-bar">
          <Lock size={14} />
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
