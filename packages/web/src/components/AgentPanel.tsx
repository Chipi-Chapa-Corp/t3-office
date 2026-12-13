import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Brain,
  Check,
  Cpu,
  FileEdit,
  FileText,
  Loader2,
  PinOff,
  Terminal,
  Users,
  Volume2,
  Wrench,
  X,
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
  readonly onStepOut: () => void;
  readonly onUnpinRoom: (hostId: string, threadId: string) => void;
  readonly children: React.ReactNode;
}

const ACTIVE_STATUSES = new Set<T3ThreadStatus>([
  "running",
  "starting",
  "preparing",
  "queued",
  "waiting",
]);

function renderActivityIcon(item: T3ActivityItem) {
  if (item.status === "running" || item.status === "in_progress" || item.status === "pending") {
    return <Loader2 size={12} className="spin" style={{ color: "var(--accent)", flexShrink: 0 }} />;
  }
  if (item.status === "failed" || item.status === "error") {
    return <XCircle size={12} style={{ color: "#f87171", flexShrink: 0 }} />;
  }
  if (item.kind === "file") {
    return <FileEdit size={12} style={{ color: "#34d399", flexShrink: 0 }} />;
  }
  if (item.kind === "command") {
    return <Terminal size={12} style={{ color: "#94a3b8", flexShrink: 0 }} />;
  }
  if (item.kind === "tool") {
    return <Wrench size={12} style={{ color: "#94a3b8", flexShrink: 0 }} />;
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
  return (
    <div className={`chat-row ${msg.role === "user" ? "is-user" : ""}`}>
      <div className="chat-row-head">
        <span className="chat-author">
          {msg.author ?? (msg.role === "user" ? "User" : "Agent")}
          {msg.toolName ? ` · ${msg.toolName}` : ""}
        </span>
        {msg.role === "assistant" && hostId && msg.text.length > 0 && (
          <button
            className="icon-btn"
            onClick={() => onReadAloud(hostId, msg.text)}
            title="Read aloud via T3 TTS"
          >
            <Volume2 size={13} />
          </button>
        )}
      </div>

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
    onStepOut,
    onUnpinRoom,
    children,
  } = props;

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const handleOpenLightbox = useCallback((url: string) => setLightboxUrl(url), []);

  const effectiveStatus = threadStatus ?? activeZone.status;
  const isWorking = effectiveStatus !== null && ACTIVE_STATUSES.has(effectiveStatus);
  const latestReasoning = [...activity].reverse().find((a) => a.kind === "reasoning") ?? null;
  const recentSteps = activity.filter((a) => a.kind !== "reasoning").slice(-5);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeZone.id, isWorking]);

  return (
    <aside className="drawer">
      <div className="drawer-header">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Cpu size={14} style={{ color: activeZone.accentColor, flexShrink: 0 }} />
            <h2
              className="drawer-title"
              style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {activeZone.label}
            </h2>
          </div>
          <div className="drawer-subtitle">
            {activeZone.kind === "main_desk" ? "Main Desk" : "Subagent Cubicle"}
            {host ? ` · ${host.name}` : ""}
            {effectiveStatus ? ` · ${effectiveStatus}` : ""}
            {!activeZone.writable ? " · parent thread" : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="pill active">
            <Users size={12} /> {occupantCount}
          </span>
          {activeZone.hostId && activeZone.threadId && (
            <button
              className="btn"
              onClick={() => onUnpinRoom(activeZone.hostId!, activeZone.threadId!)}
              title="Remove room from office floor"
            >
              <PinOff size={14} />
            </button>
          )}
          <button className="btn" onClick={onStepOut} title="Step back to hallway">
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="drawer-body flat-chat">
        {loadingMessages && messages.length === 0 ? (
          <div className="chat-empty">Loading thread history from T3…</div>
        ) : messages.length === 0 ? (
          <div className="chat-empty">Hold V or PTT to dictate, or type below.</div>
        ) : (
          messages.map((msg) => (
            <MessageRow
              key={msg.id}
              msg={msg}
              hostId={activeZone.hostId}
              threadId={activeZone.targetThreadId}
              onReadAloud={onReadAloud}
              onOpenLightbox={handleOpenLightbox}
            />
          ))
        )}
        {isWorking && (
          <div className="agent-progress">
            <div className="agent-progress-head">
              <Loader2 size={13} className="spin" style={{ color: "var(--accent)" }} />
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
                <Brain size={12} style={{ color: "#94a3b8", flexShrink: 0, marginTop: 2 }} />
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
        <div ref={bottomRef} />
      </div>

      {children}

      {lightboxUrl && (
        <div className="lightbox" onClick={() => setLightboxUrl(null)}>
          <img src={lightboxUrl} alt="Preview" />
        </div>
      )}
    </aside>
  );
});
