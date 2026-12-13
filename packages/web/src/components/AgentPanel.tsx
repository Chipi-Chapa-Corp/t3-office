import { useEffect, useRef, useState } from "react";
import { Plus, RefreshCw, Users, Volume2, Cpu } from "lucide-react";
import type {
  AvatarState,
  OfficeLayout,
  OfficeZone,
  T3HostSummary,
  T3Message,
  T3ThreadSummary,
} from "@t3-office/protocol";

export interface AgentPanelProps {
  readonly layout: OfficeLayout;
  readonly activeZone: OfficeZone | null;
  readonly hosts: readonly T3HostSummary[];
  readonly threads: readonly T3ThreadSummary[];
  readonly avatars: readonly AvatarState[];
  readonly messages: readonly T3Message[];
  readonly loadingMessages: boolean;
  readonly onWalkToZone: (zone: OfficeZone) => void;
  readonly onOpenConnectHost: () => void;
  readonly onOpenNewThread: () => void;
  readonly onRefresh: () => void;
  readonly onReadAloud: (hostId: string, text: string) => void;
  readonly children: React.ReactNode;
}

export function AgentPanel(props: AgentPanelProps) {
  const {
    layout,
    activeZone,
    hosts,
    threads,
    avatars,
    messages,
    loadingMessages,
    onWalkToZone,
    onOpenConnectHost,
    onOpenNewThread,
    onRefresh,
    onReadAloud,
    children,
  } = props;

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeZone?.id]);

  const activeHost = activeZone?.hostId
    ? hosts.find((h) => h.id === activeZone.hostId) ?? null
    : null;

  const occupants = activeZone
    ? avatars.filter((a) => a.activeZoneId === activeZone.id)
    : [];

  return (
    <aside className="drawer">
      {!activeZone || activeZone.kind === "new_room_door" || activeZone.kind === "hallway" ? (
        <>
          <div className="drawer-header">
            <div>
              <h2 className="drawer-title">Office Lobby</h2>
              <div className="drawer-subtitle">
                Walk into any desk or cubicle to open its thread & route voice
              </div>
            </div>
            <button className="btn" onClick={onRefresh} title="Refresh T3 hosts">
              <RefreshCw size={14} />
            </button>
          </div>
          <div className="drawer-body">
            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <strong style={{ fontSize: 13 }}>Connected T3 Hosts ({hosts.length})</strong>
                <button className="btn primary" onClick={onOpenConnectHost}>
                  <Plus size={14} /> Connect T3
                </button>
              </div>
              {hosts.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
                  No T3 Code host connected yet. Connect your local T3 (direct URL or 1-command
                  connector CLI) to spawn rooms for your threads and reuse your local T3 voice
                  input.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {hosts.map((host) => (
                    <div
                      key={host.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: 12,
                        padding: "6px 8px",
                        borderRadius: 8,
                        background: "rgba(15, 23, 42, 0.7)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{host.name}</div>
                        <div style={{ color: "var(--text-muted)", fontSize: 11 }}>
                          {host.ownerName} · {host.mode} · {host.threadsCount} threads
                          {host.speechAvailable ? " · STT ready" : ""}
                        </div>
                      </div>
                      <span className={`pill ${host.connected ? "live" : ""}`}>
                        {host.connected ? "Online" : "Offline"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 4,
              }}
            >
              <strong style={{ fontSize: 13 }}>Rooms & Cubicles ({threads.length})</strong>
              {hosts.length > 0 && (
                <button className="btn" onClick={onOpenNewThread}>
                  <Plus size={13} /> New Room
                </button>
              )}
            </div>

            {layout.zones
              .filter((z) => z.kind === "main_desk" || z.kind === "cubicle")
              .map((zone) => {
                const count = avatars.filter((a) => a.activeZoneId === zone.id).length;
                return (
                  <button
                    key={zone.id}
                    className="room-list-item"
                    onClick={() => onWalkToZone(zone)}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        {zone.kind === "cubicle" ? "↳ " : ""}
                        {zone.label}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                        {zone.kind === "main_desk" ? "Main Desk" : "Subagent Cubicle"} ·{" "}
                        {zone.subtitle ?? "Agent"} · {zone.status ?? "idle"}
                      </div>
                    </div>
                    {count > 0 && (
                      <span className="pill active">
                        <Users size={11} /> {count}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </>
      ) : (
        <>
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
                {activeZone.kind === "main_desk" ? "Main Agent Desk" : "Subagent Cubicle"}
                {activeHost ? ` · ${activeHost.name}` : ""}
                {activeZone.status ? ` · ${activeZone.status}` : ""}
                {!activeZone.writable ? " · routes to parent thread" : ""}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="pill active">
                <Users size={12} /> {occupants.length}
              </span>
            </div>
          </div>

          <div className="drawer-body">
            {loadingMessages && messages.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Loading thread history from T3…
              </div>
            ) : messages.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                No messages yet. Hold the voice button or type below to start.
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`msg-bubble ${msg.role === "user" ? "user" : ""}`}>
                  <div className="msg-meta">
                    <span>
                      {msg.author ?? (msg.role === "user" ? "User" : "Agent")}
                      {msg.toolName ? ` · ${msg.toolName}` : ""}
                    </span>
                    {msg.role === "assistant" && activeZone.hostId && msg.text.length > 0 && (
                      <button
                        className="btn"
                        style={{ padding: "2px 6px", fontSize: 11 }}
                        onClick={() => onReadAloud(activeZone.hostId!, msg.text)}
                        title="Read aloud using T3 TTS"
                      >
                        <Volume2 size={11} />
                      </button>
                    )}
                  </div>
                  {msg.text}
                  {msg.attachments.length > 0 && (
                    <div className="msg-images">
                      {msg.attachments.map((att) =>
                        att.kind === "image" ? (
                          <img
                            key={att.id}
                            src={att.url}
                            alt={att.name}
                            className="msg-image"
                            onClick={() => setLightboxUrl(att.url)}
                          />
                        ) : (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="pill"
                          >
                            {att.name}
                          </a>
                        ),
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
          {children}
        </>
      )}

      {lightboxUrl && (
        <div className="lightbox" onClick={() => setLightboxUrl(null)}>
          <img src={lightboxUrl} alt="Preview" />
        </div>
      )}
    </aside>
  );
}
