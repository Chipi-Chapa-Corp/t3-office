import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, FolderPlus, Plus, Radio, RefreshCw, Search, Server, Sparkles, Users } from "lucide-react";
import type {
  AvatarState,
  Facing,
  OfficeLayout,
  OfficeZone,
  T3HostSummary,
  T3Message,
  T3SendMode,
  T3ThreadSummary,
  UploadAttachmentInput,
} from "@t3-office/protocol";
import { AgentPanel } from "./components/AgentPanel.tsx";
import { ComposerBar } from "./components/ComposerBar.tsx";
import { HostModal } from "./components/HostModal.tsx";
import { NewThreadModal } from "./components/NewThreadModal.tsx";
import { OfficeScene3D, type SmokePuffEvent } from "./components/OfficeScene3D.tsx";
import { BrowserIdentityProvider } from "./lib/identity.ts";
import { type MicCaptureSession, startBrowserMicCapture } from "./lib/micCapture.ts";
import { RoomClient } from "./lib/roomClient.ts";

const EMPTY_LAYOUT: OfficeLayout = {
  width: 1240,
  height: 920,
  hallwayRect: { x: 72, y: 396, w: 828, h: 148 },
  rooms: [],
  zones: [],
  newRoomDoor: {
    id: "action:new-room",
    kind: "new_room_door",
    rect: { x: 928, y: 414, w: 142, h: 112 },
    roomId: null,
    hostId: null,
    threadId: null,
    targetThreadId: null,
    subagentId: null,
    label: "+ New Room",
    subtitle: "Launch T3 thread",
    status: null,
    writable: false,
    accentColor: "#22c55e",
    agentSeat: null,
  },
};

const identityProvider = new BrowserIdentityProvider();
const STORAGE_PROJECT_KEY = "t3-office:default-project";

function deriveRoomTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "New Thread";
  return firstLine.length > 52 ? `${firstLine.slice(0, 51)}…` : firstLine;
}

export function App() {
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [quickPairingInput, setQuickPairingInput] = useState("");
  const [selfId, setSelfId] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("T3 Office");
  const [layout, setLayout] = useState<OfficeLayout>(EMPTY_LAYOUT);
  const [avatars, setAvatars] = useState<AvatarState[]>([]);
  const [hosts, setHosts] = useState<T3HostSummary[]>([]);
  const [threads, setThreads] = useState<T3ThreadSummary[]>([]);
  const [availableThreads, setAvailableThreads] = useState<T3ThreadSummary[]>([]);
  const [messagesByKey, setMessagesByKey] = useState<Record<string, T3Message[]>>({});
  const [loadingThreadKey, setLoadingThreadKey] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [tentativeVoice, setTentativeVoice] = useState("");
  const [recording, setRecording] = useState(false);
  const [walkTarget, setWalkTarget] = useState<{ x: number; y: number } | null>(null);
  const [smokePuffs, setSmokePuffs] = useState<SmokePuffEvent[]>([]);
  const [showHostModal, setShowHostModal] = useState(false);
  const [showNewThreadModal, setShowNewThreadModal] = useState(false);
  const [showAddThreadMenu, setShowAddThreadMenu] = useState(false);
  const [threadFilter, setThreadFilter] = useState("");
  const [quickHostId, setQuickHostId] = useState<string>("");
  const [quickProjectId, setQuickProjectId] = useState<string>(
    () => localStorage.getItem(STORAGE_PROJECT_KEY) ?? "",
  );
  const [quickWorktree, setQuickWorktree] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const clientRef = useRef<RoomClient | null>(null);
  const micRef = useRef<MicCaptureSession | null>(null);
  const pttWantedRef = useRef(false);
  const voiceBaseDraftRef = useRef("");
  const smokeSeqRef = useRef(1);

  const showError = useCallback((message: string) => {
    setErrorToast(message);
    window.setTimeout(() => {
      setErrorToast((curr) => (curr === message ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    void identityProvider.resolveIdentity().then((id) => {
      if (id.displayName.length > 0) {
        setNameInput(id.displayName);
      }
    });
  }, []);

  useEffect(() => {
    const connectedHosts = hosts.filter((h) => h.connected);
    if (connectedHosts.length === 0) return;
    if (!connectedHosts.some((h) => h.id === quickHostId)) {
      const first = connectedHosts[0]!;
      setQuickHostId(first.id);
      if (
        first.projects.length > 0 &&
        !first.projects.some((p) => p.id === quickProjectId)
      ) {
        setQuickProjectId(first.projects[0]!.id);
      }
    }
  }, [hosts, quickHostId, quickProjectId]);

  useEffect(() => {
    const client = new RoomClient({
      onOpen: () => {
        setConnected(true);
        void identityProvider.resolveIdentity().then((id) => {
          if (id.displayName.length > 0) {
            client.send({
              type: "join",
              name: id.displayName,
              voiceSource: id.voiceSource,
              externalUserId: id.externalUserId,
            });
          }
        });
      },
      onClose: () => {
        setConnected(false);
      },
      onMessage: (msg) => {
        if (msg.type === "welcome") {
          setSelfId(msg.selfId);
          setRoomName(msg.roomName);
          setLayout(msg.layout);
          setAvatars(msg.avatars);
          setHosts(msg.hosts);
          setThreads(msg.threads);
          setAvailableThreads(msg.availableThreads);
          setJoined(true);
          return;
        }
        if (msg.type === "state_sync") {
          setLayout(msg.layout);
          setAvatars(msg.avatars);
          setHosts(msg.hosts);
          setThreads(msg.threads);
          setAvailableThreads(msg.availableThreads);
          return;
        }
        if (msg.type === "avatar_updated") {
          setAvatars((prev) => {
            const exists = prev.some((a) => a.id === msg.avatar.id);
            return exists
              ? prev.map((a) => (a.id === msg.avatar.id ? msg.avatar : a))
              : [...prev, msg.avatar];
          });
          return;
        }
        if (msg.type === "avatar_left") {
          setAvatars((prev) => prev.filter((a) => a.id !== msg.avatarId));
          return;
        }
        if (msg.type === "smoke_puff") {
          const puffId = smokeSeqRef.current++;
          setSmokePuffs((prev) => [
            ...prev.slice(-24),
            { id: puffId, x: msg.x, y: msg.y, intensity: msg.intensity },
          ]);
          return;
        }
        if (msg.type === "thread_messages") {
          const key = `${msg.hostId}:${msg.threadId}`;
          setMessagesByKey((prev) => ({ ...prev, [key]: msg.messages }));
          setLoadingThreadKey((curr) => (curr === key ? null : curr));
          return;
        }
        if (msg.type === "voice_transcript") {
          if (msg.error) {
            showError(msg.error);
            setRecording(false);
            setTentativeVoice("");
            return;
          }
          if (msg.final) {
            const base = voiceBaseDraftRef.current.trim();
            const added = msg.committed.trim();
            setDraft(base.length > 0 && added.length > 0 ? `${base} ${added}` : base || added);
            setTentativeVoice("");
            setRecording(false);
          } else {
            const base = voiceBaseDraftRef.current.trim();
            const committed = msg.committed.trim();
            if (committed.length > 0) {
              setDraft(base.length > 0 ? `${base} ${committed}` : committed);
            }
            setTentativeVoice(msg.tentative);
          }
          return;
        }
        if (msg.type === "tts_ready") {
          const audio = new Audio(msg.audioUrl);
          void audio.play();
          return;
        }
        if (msg.type === "error") {
          showError(msg.message);
        }
      },
    });
    clientRef.current = client;
    client.connect();
    return () => {
      micRef.current?.stop();
      client.close();
    };
  }, [showError]);

  const selfAvatar = useMemo(
    () => avatars.find((a) => a.id === selfId) ?? null,
    [avatars, selfId],
  );

  const activeZone = useMemo(() => {
    const id = selfAvatar?.activeZoneId;
    if (!id) return null;
    if (layout.newRoomDoor.id === id) return layout.newRoomDoor;
    return layout.zones.find((z) => z.id === id) ?? null;
  }, [layout, selfAvatar?.activeZoneId]);

  const isInAgentZone =
    activeZone !== null && (activeZone.kind === "main_desk" || activeZone.kind === "cubicle");

  const activeThreadKey =
    isInAgentZone && activeZone.hostId && activeZone.targetThreadId
      ? `${activeZone.hostId}:${activeZone.targetThreadId}`
      : null;

  useEffect(() => {
    if (!isInAgentZone || !activeZone.hostId || !activeZone.targetThreadId || !joined) return;
    const key = `${activeZone.hostId}:${activeZone.targetThreadId}`;
    setLoadingThreadKey(key);
    clientRef.current?.send({
      type: "request_thread_messages",
      hostId: activeZone.hostId,
      threadId: activeZone.targetThreadId,
    });
  }, [isInAgentZone, activeZone?.hostId, activeZone?.targetThreadId, joined]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || "Guest";
    identityProvider.saveDisplayName(cleanName);
    const id = await identityProvider.resolveIdentity();
    clientRef.current?.send({
      type: "join",
      name: cleanName,
      voiceSource: id.voiceSource,
      externalUserId: id.externalUserId,
    });
    if (quickPairingInput.trim().length > 0) {
      clientRef.current?.send({
        type: "register_pairing_link",
        pairingInput: quickPairingInput.trim(),
        ownerName: cleanName,
      });
      setQuickPairingInput("");
    }
  };

  const handleMoveSelf = useCallback((x: number, y: number, facing: Facing) => {
    clientRef.current?.send({ type: "move", x, y, facing });
  }, []);

  const handleSmokeState = useCallback((inhaling: boolean, intensity?: number) => {
    clientRef.current?.send({ type: "smoke_state", inhaling, intensity });
  }, []);

  const selectedQuickHost =
    hosts.find((h) => h.id === quickHostId && h.connected) ??
    hosts.find((h) => h.connected) ??
    null;

  const handleStartVoice = useCallback(() => {
    if (recording) return;
    const voiceHostId = isInAgentZone ? activeZone.hostId : selectedQuickHost?.id ?? null;
    if (!voiceHostId) return;
    pttWantedRef.current = true;
    voiceBaseDraftRef.current = draft;
    setRecording(true);
    clientRef.current?.send({
      type: "voice_start",
      zoneId: isInAgentZone ? activeZone.id : null,
      hostId: voiceHostId,
    });
    void startBrowserMicCapture((pcm16) => {
      clientRef.current?.sendAudioChunk(pcm16);
    })
      .then((session) => {
        if (!pttWantedRef.current) {
          session.stop();
          return;
        }
        micRef.current = session;
      })
      .catch((err) => {
        pttWantedRef.current = false;
        setRecording(false);
        clientRef.current?.send({ type: "voice_stop" });
        showError(err instanceof Error ? err.message : "Microphone access denied");
      });
  }, [recording, isInAgentZone, activeZone, selectedQuickHost, draft, showError]);

  const handleStopVoice = useCallback(() => {
    if (!recording && !pttWantedRef.current) return;
    pttWantedRef.current = false;
    micRef.current?.stop();
    micRef.current = null;
    clientRef.current?.send({ type: "voice_stop" });
  }, [recording]);

  const handleSendMessage = useCallback(
    (text: string, mode: T3SendMode, attachments: UploadAttachmentInput[]) => {
      if (isInAgentZone && activeZone.hostId && activeZone.targetThreadId) {
        const finalText =
          activeZone.kind === "cubicle" && !activeZone.writable
            ? `(regarding subagent ${activeZone.label}) ${text}`
            : text;
        clientRef.current?.send({
          type: "send_message",
          hostId: activeZone.hostId,
          threadId: activeZone.targetThreadId,
          text: finalText,
          mode,
          attachments: attachments.length > 0 ? attachments : undefined,
        });
        return;
      }

      if (!selectedQuickHost) return;
      const projectId =
        quickProjectId === "__scratch__"
          ? null
          : quickProjectId || selectedQuickHost.projects[0]?.id || null;
      clientRef.current?.send({
        type: "launch_thread",
        hostId: selectedQuickHost.id,
        projectId,
        title: deriveRoomTitle(text),
        message: text,
        scratch: quickProjectId === "__scratch__" || !projectId,
        worktree: quickWorktree,
      });
    },
    [isInAgentZone, activeZone, selectedQuickHost, quickProjectId, quickWorktree],
  );

  const handleWalkToZone = useCallback((zone: OfficeZone) => {
    setShowAddThreadMenu(false);
    setWalkTarget({
      x: Math.round(zone.rect.x + zone.rect.w / 2),
      y: Math.round(zone.rect.y + zone.rect.h - 16),
    });
  }, []);

  const handleStepOut = useCallback(() => {
    setWalkTarget({
      x: Math.round(layout.hallwayRect.x + 140),
      y: Math.round(layout.hallwayRect.y + layout.hallwayRect.h / 2),
    });
  }, [layout.hallwayRect]);

  const pinnedSet = useMemo(
    () => new Set(threads.map((t) => `${t.hostId}:${t.id}`)),
    [threads],
  );

  const filteredAvailable = useMemo(() => {
    const q = threadFilter.trim().toLowerCase();
    if (!q) return availableThreads;
    return availableThreads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        (t.branch?.toLowerCase().includes(q) ?? false),
    );
  }, [availableThreads, threadFilter]);

  const personalHost = hosts.find((h) => h.id === selfAvatar?.personalT3HostId) ?? null;
  const zoneHost = hosts.find((h) => h.id === activeZone?.hostId) ?? null;
  const effectiveSttHost = personalHost ?? zoneHost ?? selectedQuickHost ?? hosts[0] ?? null;
  const sttLabel = effectiveSttHost
    ? `Voice: ${effectiveSttHost.name} (${personalHost ? "Your T3" : "Room T3"} /ws/voice)`
    : "Connect a T3 host for voice";

  const activeOccupants = activeZone
    ? avatars.filter((a) => a.activeZoneId === activeZone.id)
    : [];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <span className="brand-dot" />
            {roomName}
          </div>
          <span className={`pill ${isInAgentZone ? "active" : ""}`}>
            <Radio size={12} />
            {isInAgentZone ? activeZone.label : "Hallway · New Room"}
          </span>
          <span className="pill">
            <Users size={12} /> {avatars.length}
          </span>
        </div>

        <div className="topbar-right">
          {availableThreads.length > 0 && (
            <div style={{ position: "relative" }}>
              <button className="btn" onClick={() => setShowAddThreadMenu((v) => !v)}>
                <FolderPlus size={14} /> Add Threads ({threads.length}/{availableThreads.length})
              </button>
              {showAddThreadMenu && (
                <div className="jump-popover thread-picker">
                  <div className="picker-search">
                    <Search size={13} style={{ color: "var(--text-muted)" }} />
                    <input
                      value={threadFilter}
                      onChange={(e) => setThreadFilter(e.target.value)}
                      placeholder="Filter existing T3 threads…"
                      autoFocus
                    />
                  </div>
                  <div className="picker-list">
                    {filteredAvailable.map((t) => {
                      const key = `${t.hostId}:${t.id}`;
                      const pinned = pinnedSet.has(key);
                      return (
                        <button
                          key={key}
                          className={`jump-row ${pinned ? "is-pinned" : ""}`}
                          onClick={() => {
                            clientRef.current?.send({
                              type: pinned ? "unpin_thread" : "pin_thread",
                              hostId: t.hostId,
                              threadId: t.id,
                            });
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className="picker-title">{t.title}</div>
                            <div className="jump-meta">
                              {t.projectName} · {t.status}
                            </div>
                          </div>
                          <span className={`pill ${pinned ? "live" : ""}`}>
                            {pinned ? <Check size={11} /> : <Plus size={11} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {hosts.length > 1 && (
            <select
              className="select-compact"
              value={selfAvatar?.personalT3HostId ?? ""}
              onChange={(e) =>
                clientRef.current?.send({
                  type: "set_personal_t3",
                  hostId: e.target.value || null,
                })
              }
              title="Choose which T3 Code host runs your local voice STT"
            >
              <option value="">STT: Room Host</option>
              {hosts.map((h) => (
                <option key={h.id} value={h.id}>
                  My STT: {h.name}
                </option>
              ))}
            </select>
          )}

          <button
            className="btn"
            onClick={() => clientRef.current?.send({ type: "refresh_hosts" })}
            title="Sync T3 hosts"
          >
            <RefreshCw size={14} />
          </button>

          <button className="btn" onClick={() => setShowHostModal(true)}>
            <Server size={14} /> Connect T3{hosts.length > 0 ? ` (${hosts.length})` : ""}
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className="stage-container">
          <OfficeScene3D
            layout={layout}
            avatars={avatars}
            selfId={selfId}
            activeZoneId={activeZone?.id ?? null}
            walkTarget={walkTarget}
            smokePuffs={smokePuffs}
            onClearWalkTarget={() => setWalkTarget(null)}
            onMoveSelf={handleMoveSelf}
            onSmokeState={handleSmokeState}
            onEnterNewRoomDoor={() => {
              if (hosts.some((h) => h.connected)) {
                setShowNewThreadModal(true);
              } else {
                setShowHostModal(true);
              }
            }}
          />

          {joined && !hosts.some((h) => h.connected) && (
            <form
              className="floating-connect"
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickPairingInput.trim()) return;
                clientRef.current?.send({
                  type: "register_pairing_link",
                  pairingInput: quickPairingInput.trim(),
                  ownerName: selfAvatar?.name ?? nameInput ?? "Host",
                });
                setQuickPairingInput("");
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 14 }}>Connect your T3 Code</div>
              {hosts.some((h) => h.lastError) && (
                <div style={{ fontSize: 12, color: "var(--red)", lineHeight: 1.4 }}>
                  {hosts.find((h) => h.lastError)?.lastError}
                </div>
              )}
              <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45 }}>
                In T3 Code open <strong>Settings → Sharing &amp; access → Pair another device</strong>{" "}
                and paste the pairing link here.
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  value={quickPairingInput}
                  onChange={(e) => setQuickPairingInput(e.target.value)}
                  placeholder="http://127.0.0.1:3773/pair#token=..."
                  autoFocus
                />
                <button type="submit" className="btn primary" style={{ flexShrink: 0 }}>
                  Connect
                </button>
              </div>
            </form>
          )}
        </div>

        {isInAgentZone && activeZone ? (
          <AgentPanel
            activeZone={activeZone}
            host={zoneHost}
            occupants={activeOccupants}
            messages={activeThreadKey ? (messagesByKey[activeThreadKey] ?? []) : []}
            loadingMessages={activeThreadKey !== null && loadingThreadKey === activeThreadKey}
            onReadAloud={(hostId, text) =>
              clientRef.current?.send({ type: "request_tts", hostId, text })
            }
            onStepOut={handleStepOut}
            onUnpinRoom={(hostId, threadId) => {
              clientRef.current?.send({ type: "unpin_thread", hostId, threadId });
              handleStepOut();
            }}
          >
            <ComposerBar
              draft={draft}
              tentativeVoice={tentativeVoice}
              recording={recording}
              sttLabel={sttLabel}
              disabled={!activeZone.hostId || !activeZone.targetThreadId}
              onChangeDraft={setDraft}
              onStartVoice={handleStartVoice}
              onStopVoice={handleStopVoice}
              onSend={handleSendMessage}
            />
          </AgentPanel>
        ) : (
          <aside className="drawer">
            <div className="drawer-header">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Sparkles size={14} style={{ color: "#34d399" }} />
                  <h2 className="drawer-title">New Room</h2>
                </div>
                <div className="drawer-subtitle">
                  Type or dictate below to spawn a fresh T3 thread &amp; room
                </div>
              </div>
            </div>

            <div className="drawer-body">
              {selectedQuickHost ? (
                <div className="quick-launch-opts">
                  {hosts.filter((h) => h.connected).length > 1 && (
                    <div className="field">
                      <label>Host</label>
                      <select
                        className="input"
                        value={selectedQuickHost.id}
                        onChange={(e) => setQuickHostId(e.target.value)}
                      >
                        {hosts
                          .filter((h) => h.connected)
                          .map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({h.ownerName})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  <div className="field">
                    <label>Project</label>
                    <select
                      className="input"
                      value={quickProjectId || selectedQuickHost.projects[0]?.id || "__scratch__"}
                      onChange={(e) => {
                        setQuickProjectId(e.target.value);
                        localStorage.setItem(STORAGE_PROJECT_KEY, e.target.value);
                      }}
                    >
                      {selectedQuickHost.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                      <option value="__scratch__">Scratch folder</option>
                    </select>
                  </div>

                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-muted)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={quickWorktree}
                      disabled={quickProjectId === "__scratch__"}
                      onChange={(e) => setQuickWorktree(e.target.checked)}
                    />
                    Start in isolated Git worktree
                  </label>
                </div>
              ) : (
                <div style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5 }}>
                  Connect a T3 Code host to launch rooms or add existing threads to the floor.
                </div>
              )}

              {threads.length > 0 && (
                <div className="pinned-rooms-section">
                  <div className="section-label">Active Rooms ({threads.length})</div>
                  {layout.zones
                    .filter((z) => z.kind === "main_desk" || z.kind === "cubicle")
                    .map((zone) => (
                      <button
                        key={zone.id}
                        className="jump-row"
                        onClick={() => handleWalkToZone(zone)}
                      >
                        <span className="picker-title">
                          {zone.kind === "cubicle" ? "↳ " : ""}
                          {zone.label}
                        </span>
                        <span className="jump-meta">{zone.status ?? "idle"}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <ComposerBar
              draft={draft}
              tentativeVoice={tentativeVoice}
              recording={recording}
              sttLabel={sttLabel}
              disabled={!selectedQuickHost}
              onChangeDraft={setDraft}
              onStartVoice={handleStartVoice}
              onStopVoice={handleStopVoice}
              onSend={handleSendMessage}
            />
          </aside>
        )}
      </main>

      {!joined && (
        <div className="join-overlay">
          <form className="modal" style={{ width: 420 }} onSubmit={(e) => void handleJoin(e)}>
            <div className="brand" style={{ fontSize: 18 }}>
              <span className="brand-dot" />
              Enter T3 Office
            </div>
            <div className="field">
              <label>Your Name</label>
              <input
                className="input"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Artem"
                autoFocus
                required
              />
            </div>
            {hosts.length === 0 && (
              <div className="field">
                <label>T3 Pairing Link (optional — or paste inside)</label>
                <input
                  className="input"
                  value={quickPairingInput}
                  onChange={(e) => setQuickPairingInput(e.target.value)}
                  placeholder="http://127.0.0.1:3773/pair#token=..."
                />
              </div>
            )}
            <button type="submit" className="btn primary" disabled={!connected}>
              {connected ? "Enter Office" : "Connecting…"}
            </button>
          </form>
        </div>
      )}

      {showHostModal && (
        <HostModal
          defaultOwner={selfAvatar?.name ?? nameInput ?? "Guest"}
          onClose={() => setShowHostModal(false)}
          onRegisterPairing={(payload) =>
            clientRef.current?.send({ type: "register_pairing_link", ...payload })
          }
          onRegisterDirect={(payload) =>
            clientRef.current?.send({ type: "register_direct_host", ...payload })
          }
        />
      )}

      {showNewThreadModal && (
        <NewThreadModal
          hosts={hosts}
          onClose={() => setShowNewThreadModal(false)}
          onLaunch={(payload) => clientRef.current?.send({ type: "launch_thread", ...payload })}
        />
      )}

      {errorToast && <div className="toast-error">{errorToast}</div>}
    </div>
  );
}
