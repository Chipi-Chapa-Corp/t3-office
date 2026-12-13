import { useEffect, useRef, useState } from "react";
import { Cpu, FileText, PinOff, Users, Volume2, X } from "lucide-react";
import type {
  AvatarState,
  OfficeZone,
  T3HostSummary,
  T3Message,
} from "@t3-office/protocol";
import { ChatMarkdown } from "./ChatMarkdown.tsx";

export interface AgentPanelProps {
  readonly activeZone: OfficeZone;
  readonly host: T3HostSummary | null;
  readonly occupants: readonly AvatarState[];
  readonly messages: readonly T3Message[];
  readonly loadingMessages: boolean;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly onStepOut: () => void;
  readonly onUnpinRoom: (hostId: string, threadId: string) => void;
  readonly children: React.ReactNode;
}

export function AgentPanel(props: AgentPanelProps) {
  const {
    activeZone,
    host,
    occupants,
    messages,
    loadingMessages,
    onReadAloud,
    onStepOut,
    onUnpinRoom,
    children,
  } = props;

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeZone.id]);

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
            {activeZone.status ? ` · ${activeZone.status}` : ""}
            {!activeZone.writable ? " · parent thread" : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="pill active">
            <Users size={12} /> {occupants.length}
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
          <div className="chat-empty">Hold Space or PTT to dictate, or type below.</div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`chat-row ${msg.role === "user" ? "is-user" : ""}`}>
              <div className="chat-row-head">
                <span className="chat-author">
                  {msg.author ?? (msg.role === "user" ? "User" : "Agent")}
                  {msg.toolName ? ` · ${msg.toolName}` : ""}
                </span>
                {msg.role === "assistant" && activeZone.hostId && msg.text.length > 0 && (
                  <button
                    className="icon-btn"
                    onClick={() => onReadAloud(activeZone.hostId!, msg.text)}
                    title="Read aloud via T3 TTS"
                  >
                    <Volume2 size={13} />
                  </button>
                )}
              </div>

              {msg.text.length > 0 && (
                <ChatMarkdown
                  text={msg.text}
                  hostId={activeZone.hostId}
                  threadId={activeZone.targetThreadId}
                  onOpenLightbox={setLightboxUrl}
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
                          onClick={() => setLightboxUrl(att.url)}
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
          ))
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
}
