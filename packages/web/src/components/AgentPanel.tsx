import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Brain,
  Check,
  CheckCheck,
  FileEdit,
  FileText,
  Loader2,
  Terminal,
  Users,
  Volume2,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  OfficeZone,
  T3ActivityItem,
  T3HostSummary,
  T3Message,
  T3ThreadStatus,
} from "@t3-office/protocol";
import { ChatMarkdown } from "./ChatMarkdown.tsx";

export interface AgentPanelProps {
  readonly activeZone: OfficeZone;
  readonly host: T3HostSummary | null;
  readonly occupantCount: number;
  readonly messages: readonly T3Message[];
  readonly activity: readonly T3ActivityItem[];
  readonly threadStatus: T3ThreadStatus | null;
  readonly loadingMessages: boolean;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly onSettleRoom: (hostId: string, threadId: string) => void;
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
  readonly onOpenLightbox: (url: string) => void;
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
          <div className="msg-media-list">
            {msg.attachments.map((att) => {
              if (att.kind === "image") {
                return (
                  <img
                    key={att.id}
                    src={att.url}
                    alt={att.name}
                    className="msg-image"
                    loading="lazy"
                    onClick={() => onOpenLightbox(att.url)}
                  />
                );
              }
              if (att.kind === "video") {
                return (
                  <div key={att.id} className="md-media-card">
                    <video
                      src={att.url}
                      controls
                      playsInline
                      preload="metadata"
                      className="msg-video"
                    />
                    <div className="md-media-caption">{att.name}</div>
                  </div>
                );
              }
              if (att.kind === "audio") {
                return (
                  <div key={att.id} className="md-media-card">
                    <div className="md-media-caption">{att.name}</div>
                    <audio src={att.url} controls preload="metadata" className="msg-audio" />
                  </div>
                );
              }
              return (
                <a
                  key={att.id}
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="file-chip"
                >
                  <FileText size={14} /> {att.name}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

export const AgentPanel = memo(function AgentPanel(props: AgentPanelProps) {
  const {
    activeZone,
    host,
    occupantCount,
    messages,
    activity,
    threadStatus,
    loadingMessages,
    onReadAloud,
    onSettleRoom,
    children,
  } = props;

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_MESSAGES);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedBottomRef = useRef(true);
  const lastZoneIdRef = useRef<string | null>(null);
  const handleOpenLightbox = useCallback((url: string) => setLightboxUrl(url), []);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_MESSAGES);
  }, [activeZone.id]);

  const effectiveStatus = threadStatus ?? activeZone.status;
  const isWorking = effectiveStatus !== null && ACTIVE_STATUSES.has(effectiveStatus);
  const latestReasoning = [...activity].reverse().find((a) => a.kind === "reasoning") ?? null;
  const recentSteps = activity.filter((a) => a.kind !== "reasoning").slice(-5);
  const hiddenCount = Math.max(0, messages.length - visibleCount);
  const visibleMessages = hiddenCount > 0 ? messages.slice(hiddenCount) : messages;
  const activityKey = activity.map((a) => `${a.id}:${a.status}:${a.title}`).join("|");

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
        <div style={{ minWidth: 0 }}>
          <h2
            className="drawer-title"
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: activeZone.accentColor,
            }}
          >
            {activeZone.label}
          </h2>
          <div className="drawer-subtitle">
            {activeZone.kind === "main_desk" ? "Room" : "Subagent"}
            {host ? ` · ${host.name}` : ""}
            {effectiveStatus ? ` · ${effectiveStatus}` : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <span className="pill">
            <Users size={11} /> {occupantCount}
          </span>
          {activeZone.hostId && activeZone.threadId && (
            <button
              className="btn soft"
              onClick={() => onSettleRoom(activeZone.hostId!, activeZone.threadId!)}
              title="Settle thread in T3 and close room (archives furniture for future rooms)"
            >
              <CheckCheck size={13} /> Settle
            </button>
          )}
        </div>
      </div>

      <div className="drawer-body chat-stream" ref={scrollRef} onScroll={handleScroll}>
        {loadingMessages && messages.length === 0 ? (
          <div className="chat-empty">Loading…</div>
        ) : messages.length === 0 ? (
          <div className="chat-empty">Hold V or type below to start.</div>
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

      {children}

      {lightboxUrl && (
        <div className="lightbox" onClick={() => setLightboxUrl(null)}>
          <img src={lightboxUrl} alt="Preview" />
        </div>
      )}
    </div>
  );
});
