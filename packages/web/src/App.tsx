import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  Check,
  FolderPlus,
  Plus,
  Radio,
  RefreshCw,
  RotateCw,
  Search,
  Server,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import type {
  Facing,
  FurnitureKind,
  OfficeLayout,
  OfficeZone,
  PlacedFurniture,
  T3ActivityItem,
  T3HostSummary,
  T3Message,
  T3SendMode,
  T3ThreadStatus,
  T3ThreadSummary,
  UploadAttachmentInput,
} from "@t3-office/protocol";
import { AgentPanel } from "./components/AgentPanel.tsx";
import { ComposerBar } from "./components/ComposerBar.tsx";
import { HostModal } from "./components/HostModal.tsx";
import { NewThreadModal } from "./components/NewThreadModal.tsx";
import { OfficeScene3D, type SmokePuffEvent } from "./components/OfficeScene3D.tsx";
import { AvatarStore } from "./lib/avatarStore.ts";
import { FURNITURE_CATALOG } from "./lib/furniture3d.ts";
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
const EMPTY_MESSAGES: readonly T3Message[] = [];
const EMPTY_ACTIVITY: readonly T3ActivityItem[] = [];

function deriveRoomTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "New Thread";
  return firstLine.length > 52 ? `${firstLine.slice(0, 51)}…` : firstLine;
}

function computeLayoutKey(layout: OfficeLayout): string {
  return JSON.stringify({
    w: layout.width,
    h: layout.height,
    rooms: layout.rooms.map((r) => [r.id, r.title, r.status, r.rect.x, r.rect.y, r.rect.w, r.rect.h]),
    zones: layout.zones.map((z) => [z.id, z.label, z.status, z.rect.x, z.rect.y, z.rect.w, z.rect.h]),
  });
}

export function App() {
  const avatarStore = useMemo(() => new AvatarStore(), []);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [quickPairingInput, setQuickPairingInput] = useState("");
  const [selfId, setSelfId] = useState<string | null>(null);
  const [selfActiveZoneId, setSelfActiveZoneId] = useState<string | null>(null);
  const [selfPersonalT3HostId, setSelfPersonalT3HostId] = useState<string | null>(null);
  const [avatarCount, setAvatarCount] = useState(0);
  const [activeZoneOccupants, setActiveZoneOccupants] = useState(0);
  const [roomName, setRoomName] = useState("T3 Office");
  const [layout, setLayout] = useState<OfficeLayout>(EMPTY_LAYOUT);
  const [layoutKey, setLayoutKey] = useState(() => computeLayoutKey(EMPTY_LAYOUT));
  const [hosts, setHosts] = useState<T3HostSummary[]>([]);
  const [threads, setThreads] = useState<T3ThreadSummary[]>([]);
  const [availableThreads, setAvailableThreads] = useState<T3ThreadSummary[]>([]);
  const [furniture, setFurniture] = useState<PlacedFurniture[]>([]);
  const [messagesByKey, setMessagesByKey] = useState<Record<string, T3Message[]>>({});
  const [activityByKey, setActivityByKey] = useState<Record<string, T3ActivityItem[]>>({});
  const [threadStatusByKey, setThreadStatusByKey] = useState<
    Record<string, T3ThreadStatus | null>
  >({});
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
  const [buildMode, setBuildMode] = useState(false);
  const [buildTool, setBuildTool] = useState<FurnitureKind | "delete">("sofa");
  const [buildRotation, setBuildRotation] = useState(0);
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
  const selfIdRef = useRef<string | null>(null);
  const selfZoneRef = useRef<string | null>(null);
  const layoutKeyRef = useRef(layoutKey);
  const messagesDigestRef = useRef(new Map<string, string>());
  const activityDigestRef = useRef(new Map<string, string>());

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBuildMode(false);
        setShowAddThreadMenu(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const connectedHosts = hosts.filter((h) => h.connected);
    if (connectedHosts.length === 0) return;
    if (!connectedHosts.some((h) => h.id === quickHostId)) {
      const first = connectedHosts[0]!;
      setQuickHostId(first.id);
      if (first.projects.length > 0 && !first.projects.some((p) => p.id === quickProjectId)) {
        setQuickProjectId(first.projects[0]!.id);
      }
    }
  }, [hosts, quickHostId, quickProjectId]);

  useEffect(() => {
    const syncUiFromAvatarStore = () => {
      const count = avatarStore.size();
      setAvatarCount((prev) => (prev === count ? prev : count));
      const sid = selfIdRef.current;
      const self = sid ? avatarStore.get(sid) : null;
      const nextZone = self?.activeZoneId ?? null;
      if (nextZone !== selfZoneRef.current) {
        selfZoneRef.current = nextZone;
        setSelfActiveZoneId(nextZone);
      }
      const nextPersonal = self?.personalT3HostId ?? null;
      setSelfPersonalT3HostId((prev) => (prev === nextPersonal ? prev : nextPersonal));
      const occ = nextZone ? avatarStore.countInZone(nextZone) : 0;
      setActiveZoneOccupants((prev) => (prev === occ ? prev : occ));
    };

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
          selfIdRef.current = msg.selfId;
          setSelfId(msg.selfId);
          setRoomName(msg.roomName);
          const nextKey = computeLayoutKey(msg.layout);
          layoutKeyRef.current = nextKey;
          setLayout(msg.layout);
          setLayoutKey(nextKey);
          avatarStore.setAll(msg.avatars);
          syncUiFromAvatarStore();
          setHosts(msg.hosts);
          setThreads(msg.threads);
          setAvailableThreads(msg.availableThreads);
          setFurniture(msg.furniture);
          setJoined(true);
          return;
        }
        if (msg.type === "state_sync") {
          const nextKey = computeLayoutKey(msg.layout);
          if (nextKey !== layoutKeyRef.current) {
            layoutKeyRef.current = nextKey;
            setLayout(msg.layout);
            setLayoutKey(nextKey);
          }
          avatarStore.setAll(msg.avatars);
          syncUiFromAvatarStore();
          setHosts(msg.hosts);
          setThreads(msg.threads);
          setAvailableThreads(msg.availableThreads);
          setFurniture(msg.furniture);
          return;
        }
        if (msg.type === "furniture_sync") {
          setFurniture(msg.furniture);
          return;
        }
        if (msg.type === "avatar_updated") {
          avatarStore.upsert(msg.avatar);
          syncUiFromAvatarStore();
          return;
        }
        if (msg.type === "avatar_left") {
          avatarStore.remove(msg.avatarId);
          syncUiFromAvatarStore();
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
          const msgDigest = JSON.stringify(msg.messages);
          if (messagesDigestRef.current.get(key) !== msgDigest) {
            messagesDigestRef.current.set(key, msgDigest);
            setMessagesByKey((prev) => ({ ...prev, [key]: msg.messages }));
          }
          const actDigest = JSON.stringify(msg.activity);
          if (activityDigestRef.current.get(key) !== actDigest) {
            activityDigestRef.current.set(key, actDigest);
            setActivityByKey((prev) => ({ ...prev, [key]: msg.activity }));
          }
          setThreadStatusByKey((prev) =>
            prev[key] === msg.threadStatus ? prev : { ...prev, [key]: msg.threadStatus },
          );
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
  }, [avatarStore, showError]);

  const activeZone = useMemo(() => {
    if (!selfActiveZoneId) return null;
    if (layout.newRoomDoor.id === selfActiveZoneId) return layout.newRoomDoor;
    return layout.zones.find((z) => z.id === selfActiveZoneId) ?? null;
  }, [layout, selfActiveZoneId]);

  const isInAgentZone =
    activeZone !== null && (activeZone.kind === "main_desk" || activeZone.kind === "cubicle");

  const activeThreadKey =
    isInAgentZone && activeZone.hostId && activeZone.targetThreadId
      ? `${activeZone.hostId}:${activeZone.targetThreadId}`
      : null;

  useEffect(() => {
    if (!isInAgentZone || !activeZone.hostId || !activeZone.targetThreadId || !joined) return;
    const hostId = activeZone.hostId;
    const threadId = activeZone.targetThreadId;
    const key = `${hostId}:${threadId}`;
    if (!messagesDigestRef.current.has(key)) {
      setLoadingThreadKey(key);
    }
    const fetchThread = () => {
      clientRef.current?.send({
        type: "request_thread_messages",
        hostId,
        threadId,
      });
    };
    fetchThread();
    const timer = window.setInterval(fetchThread, 2500);
    return () => window.clearInterval(timer);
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

  const handlePlaceFurniture = useCallback(
    (kind: FurnitureKind, x: number, y: number, rotation: number) => {
      clientRef.current?.send({ type: "place_furniture", kind, x, y, rotation });
    },
    [],
  );

  const handleRemoveFurniture = useCallback((id: string) => {
    clientRef.current?.send({ type: "remove_furniture", id });
  }, []);

  const handleRotateBuild = useCallback(() => {
    setBuildRotation((r) => (r + Math.PI / 2) % (Math.PI * 2));
  }, []);

  const handleClearWalkTarget = useCallback(() => setWalkTarget(null), []);

  const handleEnterNewRoomDoor = useCallback(() => {
    setShowNewThreadModal((prev) => (hosts.some((h) => h.connected) ? true : prev));
    if (!hosts.some((h) => h.connected)) {
      setShowHostModal(true);
    }
  }, [hosts]);

  const handleReadAloud = useCallback((hostId: string, text: string) => {
    clientRef.current?.send({ type: "request_tts", hostId, text });
  }, []);

  const handleStepOut = useCallback(() => {
    setWalkTarget({
      x: Math.round(layout.hallwayRect.x + 140),
      y: Math.round(layout.hallwayRect.y + layout.hallwayRect.h / 2),
    });
  }, [layout.hallwayRect]);

  const handleUnpinRoom = useCallback(
    (hostId: string, threadId: string) => {
      clientRef.current?.send({ type: "unpin_thread", hostId, threadId });
      handleStepOut();
    },
    [handleStepOut],
  );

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

  const personalHost = hosts.find((h) => h.id === selfPersonalT3HostId) ?? null;
  const zoneHost = hosts.find((h) => h.id === activeZone?.hostId) ?? null;
  const effectiveSttHost = personalHost ?? zoneHost ?? selectedQuickHost ?? hosts[0] ?? null;
  const sttLabel = effectiveSttHost
    ? `Voice: ${effectiveSttHost.name} (${personalHost ? "Your T3" : "Room T3"} /ws/voice)`
    : "Connect a T3 host for voice";

  const activeMessages = activeThreadKey
    ? (messagesByKey[activeThreadKey] ?? EMPTY_MESSAGES)
    : EMPTY_MESSAGES;
  const activeActivity = activeThreadKey
    ? (activityByKey[activeThreadKey] ?? EMPTY_ACTIVITY)
    : EMPTY_ACTIVITY;
  const activeThreadStatus = activeThreadKey
    ? (threadStatusByKey[activeThreadKey] ?? activeZone?.status ?? null)
    : null;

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
            <Users size={12} /> {avatarCount}
          </span>
        </div>

        <div className="topbar-right">
          <button
            className={`btn ${buildMode ? "primary" : ""}`}
            onClick={() => setBuildMode((v) => !v)}
            title="Place or remove custom 3D furniture"
          >
            <Armchair size={14} /> {buildMode ? "Done Building" : "Build"}
          </button>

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
              value={selfPersonalT3HostId ?? ""}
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
            layoutKey={layoutKey}
            avatarStore={avatarStore}
            selfId={selfId}
            activeZoneId={selfActiveZoneId}
            walkTarget={walkTarget}
            smokePuffs={smokePuffs}
            furniture={furniture}
            buildMode={buildMode}
            buildTool={buildTool}
            buildRotation={buildRotation}
            onRotateBuild={handleRotateBuild}
            onPlaceFurniture={handlePlaceFurniture}
            onRemoveFurniture={handleRemoveFurniture}
            onClearWalkTarget={handleClearWalkTarget}
            onMoveSelf={handleMoveSelf}
            onSmokeState={handleSmokeState}
            onEnterNewRoomDoor={handleEnterNewRoomDoor}
          />

          {buildMode && (
            <div className="build-dock">
              {FURNITURE_CATALOG.map((item) => (
                <button
                  key={item.kind}
                  className={`build-btn ${buildTool === item.kind ? "active" : ""}`}
                  onClick={() => setBuildTool(item.kind)}
                >
                  {item.label}
                </button>
              ))}
              <div className="build-sep" />
              <button className="build-btn" onClick={handleRotateBuild} title="Rotate 90° (R)">
                <RotateCw size={13} /> R
              </button>
              <button
                className={`build-btn danger ${buildTool === "delete" ? "active" : ""}`}
                onClick={() => setBuildTool("delete")}
                title="Click or Right-click furniture to remove"
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}

          {joined && !hosts.some((h) => h.connected) && (
            <form
              className="floating-connect"
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickPairingInput.trim()) return;
                clientRef.current?.send({
                  type: "register_pairing_link",
                  pairingInput: quickPairingInput.trim(),
                  ownerName: nameInput || "Host",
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
            occupantCount={activeZoneOccupants}
            messages={activeMessages}
            activity={activeActivity}
            threadStatus={activeThreadStatus}
            loadingMessages={activeThreadKey !== null && loadingThreadKey === activeThreadKey}
            onReadAloud={handleReadAloud}
            onStepOut={handleStepOut}
            onUnpinRoom={handleUnpinRoom}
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

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      color: "var(--text-muted)",
                      cursor: "pointer",
                    }}
                  >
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
          defaultOwner={nameInput || "Guest"}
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
