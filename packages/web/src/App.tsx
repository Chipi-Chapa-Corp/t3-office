import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  Check,
  ChevronRight,
  CloudRain,
  Home,
  Layers,
  Moon,
  Plug,
  Search,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  colorForUser,
  type Facing,
  type FurnitureKind,
  type OfficeLayout,
  type OfficeZone,
  type PlacedFurniture,
  type RoomIdentity,
  type T3ActivityItem,
  type T3HostSummary,
  type T3Message,
  type T3SendMode,
  type T3ThreadStatus,
  type T3ThreadSummary,
  type UploadAttachmentInput,
} from "@t3-office/protocol";
import { AgentPanel } from "./components/AgentPanel.tsx";
import { ComposerBar } from "./components/ComposerBar.tsx";
import { HostModal } from "./components/HostModal.tsx";
import {
  MiniGameQTE,
  isMiniGameFurniture,
  type ActiveMiniGame,
} from "./components/MiniGameQTE.tsx";
import {
  OfficeScene3D,
  type AtmosphereMode,
  type FurnitureInteractionEvent,
  type RainMode,
  type SmokePuffEvent,
} from "./components/OfficeScene3D.tsx";
import { AvatarStore } from "./lib/avatarStore.ts";
import {
  FURNITURE_CATALOG,
  getFurnitureThumbnailsAsync,
  type FurnitureCategory,
} from "./lib/furniture3d.ts";
import { BrowserIdentityProvider } from "./lib/identity.ts";
import { withBasePath } from "./lib/appUrl.ts";
import { getDiscordActivity } from "./lib/discordActivity.ts";
import { type MicCaptureSession, startBrowserMicCapture } from "./lib/micCapture.ts";
import { preloadOfficeModels } from "./lib/modelLoader.ts";
import { RoomClient } from "./lib/roomClient.ts";
import { OfficeSoundEngine } from "./lib/soundEngine.ts";

type BuildCategoryFilter = "all" | FurnitureCategory;

const ATMOSPHERE_CYCLE: readonly AtmosphereMode[] = ["auto", "day", "dusk", "night"];

const ATMOSPHERE_META: Record<AtmosphereMode, { readonly label: string; readonly title: string }> = {
  auto: { label: "Auto", title: "Time of Day: Auto (click to cycle)" },
  day: { label: "Day", title: "Time of Day: Day (click to cycle)" },
  dusk: { label: "Dusk", title: "Time of Day: Dusk (click to cycle)" },
  night: { label: "Night", title: "Time of Day: Night (click to cycle)" },
};

const BUILD_CATEGORIES: readonly { readonly id: BuildCategoryFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "seat", label: "Seat" },
  { id: "light", label: "Light" },
  { id: "play", label: "Play" },
  { id: "studio", label: "Studio" },
];

const EMPTY_LAYOUT: OfficeLayout = {
  width: 1240,
  height: 2560,
  hallwayRect: { x: 72, y: 2000, w: 896, h: 152 },
  rooms: [],
  zones: [],
  newRoomDoor: {
    id: "action:new-room",
    kind: "new_room_door",
    rect: { x: 996, y: 2018, w: 142, h: 116 },
    roomId: null,
    hostId: null,
    threadId: null,
    targetThreadId: null,
    subagentId: null,
    label: "+ Connect T3",
    subtitle: "Link T3 Code host",
    status: null,
    writable: false,
    accentColor: "#22c55e",
    provider: null,
    agentSeat: null,
  },
};

const identityProvider = new BrowserIdentityProvider();
const STORAGE_PROJECT_KEY = "t3-office:default-project";
const STORAGE_DRAWER_WIDTH_KEY = "t3-office:drawer-width";
const STORAGE_DRAFT_PREFIX = "t3-office:draft:";
const EMPTY_MESSAGES: readonly T3Message[] = [];
const EMPTY_ACTIVITY: readonly T3ActivityItem[] = [];
const EMPTY_ATTACHMENTS: readonly UploadAttachmentInput[] = [];

function renderAtmosphereIcon(mode: AtmosphereMode) {
  switch (mode) {
    case "day":
      return <Sun size={14} />;
    case "dusk":
      return <Sunset size={14} />;
    case "night":
      return <Moon size={14} />;
    default:
      return <Sparkles size={14} />;
  }
}

function deriveRoomTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "New Thread";
  return firstLine.length > 52 ? `${firstLine.slice(0, 51)}…` : firstLine;
}

function computeLayoutKey(layout: OfficeLayout): string {
  return JSON.stringify({
    w: layout.width,
    h: layout.height,
    rooms: layout.rooms.map((r) => [
      r.id,
      r.title,
      r.ownerColor,
      r.rect.x,
      r.rect.y,
      r.rect.w,
      r.rect.h,
    ]),
    zones: layout.zones.map((z) => [
      z.id,
      z.label,
      z.provider,
      z.rect.x,
      z.rect.y,
      z.rect.w,
      z.rect.h,
    ]),
  });
}

function computeZoneStatusKey(layout: OfficeLayout): string {
  const zonesPart = layout.zones.map((z) => `${z.id}:${z.status ?? ""}`).join("|");
  const roomsPart = layout.rooms
    .map((r) => `${r.id}:${r.unlocked ? 1 : 0}:${r.hostEnabled ? 1 : 0}`)
    .join(",");
  return `${zonesPart}#${roomsPart}`;
}

function loadInitialDrawerWidth(): number {
  const raw = Number(localStorage.getItem(STORAGE_DRAWER_WIDTH_KEY));
  if (Number.isFinite(raw) && raw >= 340 && raw <= 820) {
    return raw;
  }
  return 460;
}

export function App() {
  const avatarStore = useMemo(() => new AvatarStore(), []);
  const soundEngine = useMemo(() => new OfficeSoundEngine(), []);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [identityReady, setIdentityReady] = useState(false);
  const [identityFailed, setIdentityFailed] = useState(false);
  const [identity, setIdentity] = useState<RoomIdentity | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [selfId, setSelfId] = useState<string | null>(null);
  const [selfActiveZoneId, setSelfActiveZoneId] = useState<string | null>(null);
  const [activeZoneOccupants, setActiveZoneOccupants] = useState(0);
  const [roomName, setRoomName] = useState("T3 Office");
  const [publicOrigin, setPublicOrigin] = useState<string | null>(null);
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

  const [atmosphereMode, setAtmosphereMode] = useState<AtmosphereMode>("auto");
  const [rainMode, setRainMode] = useState<RainMode>("auto");
  const [draft, setDraft] = useState("");
  const [attachmentsByKey, setAttachmentsByKey] = useState<
    Record<string, UploadAttachmentInput[]>
  >({});
  const [avatarColorMap, setAvatarColorMap] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  const [tentativeVoice, setTentativeVoice] = useState("");
  const [recording, setRecording] = useState(false);
  const [isSelfTyping, setIsSelfTyping] = useState(false);
  const [isSelfSpeaking, setIsSelfSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [walkTarget, setWalkTarget] = useState<{ x: number; y: number } | null>(null);
  const [smokePuffs, setSmokePuffs] = useState<SmokePuffEvent[]>([]);
  const [furnitureInteractions, setFurnitureInteractions] = useState<FurnitureInteractionEvent[]>(
    [],
  );
  const [showHostModal, setShowHostModal] = useState(false);
  const [showAddThreadMenu, setShowAddThreadMenu] = useState(false);
  const [threadFilter, setThreadFilter] = useState("");
  const [buildMode, setBuildMode] = useState(false);
  const [buildTool, setBuildTool] = useState<FurnitureKind | "delete">("sofa");
  const [buildCategory, setBuildCategory] = useState<BuildCategoryFilter>("all");
  const [furnitureThumbs, setFurnitureThumbs] = useState<Record<FurnitureKind, string> | null>(
    null,
  );
  const [drawerWidth, setDrawerWidth] = useState<number>(loadInitialDrawerWidth);
  const [quickHostId, setQuickHostId] = useState<string>("");
  const [quickProjectId, setQuickProjectId] = useState<string>(
    () => localStorage.getItem(STORAGE_PROJECT_KEY) ?? "",
  );
  const [quickWorktree, setQuickWorktree] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<ActiveMiniGame | null>(null);
  const [selfDrinkLabel, setSelfDrinkLabel] = useState<{
    readonly name: string;
    readonly color: string;
    readonly sipsLeft: number;
  } | null>(null);

  const clientRef = useRef<RoomClient | null>(null);
  const micRef = useRef<MicCaptureSession | null>(null);
  const threadPopoverRef = useRef<HTMLDivElement | null>(null);
  const recordingRef = useRef(false);
  const typingTimerRef = useRef<number | null>(null);
  const typingActiveRef = useRef(false);
  const speakingTimerRef = useRef<number | null>(null);
  const speakingActiveRef = useRef(false);
  const discordSpeakingRef = useRef(false);
  const sentExpressingRef = useRef(false);
  const lastShoutSoundRef = useRef(0);
  const voiceBaseDraftRef = useRef("");
  const smokeSeqRef = useRef(1);
  const interactionSeqRef = useRef(1);
  const selfIdRef = useRef<string | null>(null);
  const selfZoneRef = useRef<string | null>(null);
  const layoutKeyRef = useRef(layoutKey);
  const statusKeyRef = useRef("");
  const messagesDigestRef = useRef(new Map<string, string>());
  const activityDigestRef = useRef(new Map<string, string>());
  const avatarColorsDigestRef = useRef("");
  const lastSentDraftRef = useRef<{ text: string; sentAt: number } | null>(null);

  const showError = useCallback((message: string) => {
    setErrorToast(message);
    window.setTimeout(() => {
      setErrorToast((curr) => (curr === message ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      soundEngine.dispose();
    };
  }, [soundEngine]);

  useEffect(() => {
    void identityProvider
      .resolveIdentity()
      .then((id) => {
        setIdentity(id);
        if (id.displayName.length > 0) {
          setNameInput(id.displayName);
        }
        setIdentityReady(true);
      })
      .catch(() => setIdentityFailed(true));
  }, []);

  useEffect(() => {
    if (!connected || joined || !identityReady || !identity) return;
    const savedName = identity.displayName.trim();
    if (savedName.length === 0) return;
    clientRef.current?.send({
      type: "join",
      name: savedName,
      externalUserId: identity.externalUserId,
      voiceSource: identity.voiceSource,
    });
  }, [connected, joined, identityReady, identity]);

  useEffect(() => {
    void preloadOfficeModels();
  }, []);

  useEffect(() => {
    if (!buildMode || furnitureThumbs) return;
    let active = true;
    void getFurnitureThumbnailsAsync().then((thumbs) => {
      if (active) setFurnitureThumbs(thumbs);
    });
    return () => {
      active = false;
    };
  }, [buildMode, furnitureThumbs]);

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
    if (!showAddThreadMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const container = threadPopoverRef.current;
      if (container && e.target instanceof Node && !container.contains(e.target)) {
        setShowAddThreadMenu(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [showAddThreadMenu]);

  useEffect(() => {
    const connectedHosts = hosts.filter((h) => h.enabled && h.connected);
    if (connectedHosts.length === 0) return;
    if (!connectedHosts.some((h) => h.id === quickHostId)) {
      const first = connectedHosts[0]!;
      setQuickHostId(first.id);
      if (
        !quickProjectId ||
        (quickProjectId !== "__scratch__" && !first.projects.some((p) => p.id === quickProjectId))
      ) {
        setQuickProjectId(first.projects[0]?.id ?? "__scratch__");
      }
    }
  }, [hosts, quickHostId, quickProjectId]);

  useEffect(() => {
    const syncUiFromAvatarStore = () => {
      const sid = selfIdRef.current;
      const self = sid ? avatarStore.get(sid) : null;
      const nextZone = self?.activeZoneId ?? null;
      if (nextZone !== selfZoneRef.current) {
        selfZoneRef.current = nextZone;
        startTransition(() => {
          setSelfActiveZoneId(nextZone);
        });
      }
      const occ = nextZone ? avatarStore.countInZone(nextZone) : 0;
      setActiveZoneOccupants((prev) => (prev === occ ? prev : occ));
      const d = self?.heldDrink ?? null;
      setSelfDrinkLabel((prev) => {
        if (!d && !prev) return prev;
        if (d && prev && d.name === prev.name && d.sipsLeft === prev.sipsLeft) return prev;
        return d ? { name: d.name, color: d.color, sipsLeft: d.sipsLeft } : null;
      });
      const colorEntries: [string, string][] = [];
      for (const av of avatarStore.values()) {
        const key = av.name.trim().toLowerCase();
        if (key.length > 0 && av.color) {
          colorEntries.push([key, av.color]);
        }
      }
      colorEntries.sort((a, b) => a[0].localeCompare(b[0]));
      const colorDigest = colorEntries.map(([k, v]) => `${k}=${v}`).join("|");
      if (colorDigest !== avatarColorsDigestRef.current) {
        avatarColorsDigestRef.current = colorDigest;
        setAvatarColorMap(new Map(colorEntries));
      }
    };

    const client = new RoomClient({
      onOpen: () => setConnected(true),
      onClose: () => {
        setConnected(false);
        setJoined(false);
        recordingRef.current = false;
        setRecording(false);
        if (speakingTimerRef.current !== null) {
          window.clearTimeout(speakingTimerRef.current);
          speakingTimerRef.current = null;
        }
        speakingActiveRef.current = false;
        setIsSelfSpeaking(discordSpeakingRef.current);
        sentExpressingRef.current = false;
      },
      onMessage: (msg) => {
        if (msg.type === "welcome") {
          selfIdRef.current = msg.selfId;
          setSelfId(msg.selfId);
          setRoomName(msg.roomName);
          setPublicOrigin(msg.publicOrigin ?? null);
          const nextKey = computeLayoutKey(msg.layout);
          layoutKeyRef.current = nextKey;
          statusKeyRef.current = computeZoneStatusKey(msg.layout);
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
          const nextStatusKey = computeZoneStatusKey(msg.layout);
          if (nextKey !== layoutKeyRef.current) {
            layoutKeyRef.current = nextKey;
            statusKeyRef.current = nextStatusKey;
            setLayout(msg.layout);
            setLayoutKey(nextKey);
          } else if (nextStatusKey !== statusKeyRef.current) {
            statusKeyRef.current = nextStatusKey;
            setLayout(msg.layout);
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
        if (msg.type === "furniture_interaction") {
          const eventId = interactionSeqRef.current++;
          setFurnitureInteractions((prev) => [
            ...prev.slice(-24),
            {
              id: eventId,
              furnitureId: msg.furnitureId,
              kind: msg.kind,
              actorId: msg.actorId,
              actorName: msg.actorName,
              reels: msg.reels,
              outcome: msg.outcome,
              label: msg.label,
              lit: msg.lit,
              timestamp: msg.timestamp,
            },
          ]);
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
          lastSentDraftRef.current = null;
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
            recordingRef.current = false;
            setRecording(false);
            setTentativeVoice("");
            return;
          }
          if (msg.final) {
            const base = voiceBaseDraftRef.current.trim();
            const added = msg.committed.trim();
            setDraft(base.length > 0 && added.length > 0 ? `${base} ${added}` : base || added);
            setTentativeVoice("");
            recordingRef.current = false;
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
          const audio = new Audio(withBasePath(msg.audioUrl));
          void audio.play();
          return;
        }
        if (msg.type === "error") {
          const pending = lastSentDraftRef.current;
          if (pending && Date.now() - pending.sentAt < 10_000) {
            lastSentDraftRef.current = null;
            setDraft((curr) => (curr.trim().length === 0 ? pending.text : curr));
          }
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

  const draftStorageKey = `${STORAGE_DRAFT_PREFIX}${activeThreadKey ?? "hallway"}`;

  useEffect(() => {
    const saved = localStorage.getItem(draftStorageKey) ?? "";
    setDraft(saved);
  }, [draftStorageKey]);

  const handleChangeDraft = useCallback(
    (next: string) => {
      setDraft(next);
      if (next.length > 0) {
        localStorage.setItem(draftStorageKey, next);
      } else {
        localStorage.removeItem(draftStorageKey);
      }
    },
    [draftStorageKey],
  );

  const activeDraftAttachments = attachmentsByKey[draftStorageKey] ?? EMPTY_ATTACHMENTS;

  const handleChangeDraftAttachments = useCallback(
    (
      next:
        | UploadAttachmentInput[]
        | ((prev: readonly UploadAttachmentInput[]) => UploadAttachmentInput[]),
    ) => {
      setAttachmentsByKey((prevMap) => {
        const current = prevMap[draftStorageKey] ?? [];
        const resolved = typeof next === "function" ? next(current) : next;
        if (resolved.length === 0) {
          if (!(draftStorageKey in prevMap)) return prevMap;
          const copy = { ...prevMap };
          delete copy[draftStorageKey];
          return copy;
        }
        return { ...prevMap, [draftStorageKey]: resolved };
      });
    },
    [draftStorageKey],
  );

  const syncExpressingState = useCallback(() => {
    const speaking = speakingActiveRef.current || discordSpeakingRef.current;
    setIsSelfSpeaking(speaking);
    const active = typingActiveRef.current || speaking;
    if (active !== sentExpressingRef.current) {
      sentExpressingRef.current = active;
      clientRef.current?.send({ type: "typing_state", typing: active });
    }
  }, []);

  useEffect(() => {
    if (!joined) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void getDiscordActivity().then((activity) => {
      if (disposed || !activity) return;
      unsubscribe = activity.onSelfSpeakingChange((speaking) => {
        discordSpeakingRef.current = speaking;
        syncExpressingState();
      });
    });
    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [joined, syncExpressingState]);

  const stopTypingState = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      setIsSelfTyping(false);
      syncExpressingState();
    }
  }, [syncExpressingState]);

  const stopSpeakingState = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (speakingActiveRef.current) {
      speakingActiveRef.current = false;
      syncExpressingState();
    }
  }, [syncExpressingState]);

  const handleTypingPulse = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playKeyClick(1);
    const now = performance.now();
    if (now - lastShoutSoundRef.current > 360) {
      lastShoutSoundRef.current = now;
      soundEngine.playShoutPop();
    }
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      setIsSelfTyping(true);
      syncExpressingState();
    }
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = null;
      typingActiveRef.current = false;
      setIsSelfTyping(false);
      syncExpressingState();
    }, 900);
  }, [soundEngine, syncExpressingState]);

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
    const nextIdentity: RoomIdentity = {
      externalUserId: identity?.externalUserId ?? crypto.randomUUID(),
      displayName: cleanName,
      voiceSource: identity?.voiceSource ?? "browser",
    };
    setIdentity(nextIdentity);
    clientRef.current?.send({
      type: "join",
      name: cleanName,
      externalUserId: nextIdentity.externalUserId,
      voiceSource: nextIdentity.voiceSource,
    });
  };

  const handleMoveSelf = useCallback((x: number, y: number, facing: Facing) => {
    clientRef.current?.send({ type: "move", x, y, facing });
  }, []);

  const handleSitSelf = useCallback(
    (
      furnitureId: string | null,
      x: number,
      y: number,
      rotation: number | null,
      seatSlot: number | null = null,
    ) => {
      clientRef.current?.send({ type: "sit", furnitureId, seatSlot, x, y, rotation });
    },
    [],
  );

  const handleInteractFurniture = useCallback(
    (furnitureId: string) => {
      clientRef.current?.send({ type: "interact_furniture", furnitureId });
      const target = furniture.find((f) => f.id === furnitureId);
      if (target && isMiniGameFurniture(target.kind)) {
        const sid = selfIdRef.current;
        const selfAv = sid ? avatarStore.get(sid) : null;
        const opponents: string[] = [];
        for (const av of avatarStore.values()) {
          if (av.id === sid) continue;
          if (Math.hypot(av.x - target.x, av.y - target.y) <= 220) {
            opponents.push(av.name);
            if (opponents.length >= 2) break;
          }
        }
        setActiveMiniGame({
          furnitureId: target.id,
          kind: target.kind,
          playerName: selfAv?.name ?? (identity?.displayName || nameInput || "You"),
          opponents,
        });
      }
    },
    [avatarStore, furniture, identity, nameInput],
  );

  const handleSipDrink = useCallback(() => {
    clientRef.current?.send({ type: "sip_drink" });
  }, []);

  const handleFinishMiniGame = useCallback(
    (furnitureId: string, score: number, won: boolean, summary: string) => {
      clientRef.current?.send({
        type: "report_game_result",
        furnitureId,
        score,
        won,
        summary,
      });
    },
    [],
  );

  const handleTeleportHallway = useCallback(() => {
    const h = layout.hallwayRect;
    setWalkTarget({
      x: Math.round(h.x + Math.min(220, h.w / 2)),
      y: Math.round(h.y + h.h / 2),
    });
  }, [layout.hallwayRect]);

  const handleCycleAtmosphere = useCallback(() => {
    setAtmosphereMode((curr) => {
      const idx = ATMOSPHERE_CYCLE.indexOf(curr);
      return ATMOSPHERE_CYCLE[(idx + 1) % ATMOSPHERE_CYCLE.length]!;
    });
  }, []);

  const handleToggleRain = useCallback(() => {
    setRainMode((curr) => (curr === "on" ? "off" : "on"));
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

  const handleClearWalkTarget = useCallback(() => setWalkTarget(null), []);
  const handleEnterConnectTile = useCallback(() => setShowHostModal(true), []);

  const handleReadAloud = useCallback((hostId: string, text: string) => {
    clientRef.current?.send({ type: "request_tts", hostId, text });
  }, []);

  const handleSettleRoom = useCallback((hostId: string, threadId: string) => {
    clientRef.current?.send({ type: "settle_thread", hostId, threadId });
  }, []);

  const handleToggleRoomLock = useCallback(
    (hostId: string, threadId: string, unlocked: boolean) => {
      clientRef.current?.send({ type: "set_room_lock", hostId, threadId, unlocked });
    },
    [],
  );

  const handleRemoveHost = useCallback((hostId: string) => {
    clientRef.current?.send({ type: "remove_host", hostId });
  }, []);

  const myNameLower = (identity?.displayName || nameInput).trim().toLowerCase();

  const hasIdMatchedHost = useMemo(
    () => selfId !== null && hosts.some((h) => h.ownerUserId === selfId),
    [hosts, selfId],
  );

  const isOwnedHost = useCallback(
    (host: T3HostSummary): boolean => {
      if (selfId !== null && host.ownerUserId === selfId) {
        return true;
      }
      if (!hasIdMatchedHost || !host.ownerUserId) {
        return myNameLower.length > 0 && host.ownerName.trim().toLowerCase() === myNameLower;
      }
      return false;
    },
    [selfId, hasIdMatchedHost, myNameLower],
  );

  const ownedHosts = useMemo(() => hosts.filter(isOwnedHost), [hosts, isOwnedHost]);

  const ownedHostIds = useMemo(
    () => new Set(ownedHosts.map((h) => h.id)),
    [ownedHosts],
  );

  const ownHost = useMemo(
    () =>
      ownedHosts.find((h) => h.enabled && h.connected) ??
      ownedHosts.find((h) => h.enabled) ??
      ownedHosts[0] ??
      null,
    [ownedHosts],
  );

  const t3Online = useMemo(
    () => ownedHosts.some((h) => h.enabled && h.connected),
    [ownedHosts],
  );

  const handleToggleOwnT3 = useCallback(() => {
    if (ownedHosts.length === 0) {
      setShowHostModal(true);
      return;
    }
    if (t3Online) {
      for (const host of ownedHosts) {
        if (host.enabled) {
          clientRef.current?.send({
            type: "toggle_host",
            hostId: host.id,
            enabled: false,
          });
        }
      }
      return;
    }
    if (ownHost) {
      clientRef.current?.send({
        type: "toggle_host",
        hostId: ownHost.id,
        enabled: true,
      });
    }
  }, [ownedHosts, t3Online, ownHost]);

  const handleToggleMute = useCallback(() => {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    setMuted(next);
  }, [soundEngine]);

  const selectedQuickHost = useMemo(() => {
    const connectedHosts = hosts.filter((h) => h.enabled && h.connected && isOwnedHost(h));
    return connectedHosts.find((h) => h.id === quickHostId) ?? connectedHosts[0] ?? null;
  }, [hosts, quickHostId, isOwnedHost]);

  const hostColorById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hosts) {
      map.set(h.id, colorForUser(h.ownerName));
    }
    return map;
  }, [hosts]);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const handleToggleVoice = useCallback(() => {
    soundEngine.unlock();
    if (recordingRef.current) {
      recordingRef.current = false;
      setRecording(false);
      stopSpeakingState();
      micRef.current?.stop();
      micRef.current = null;
      clientRef.current?.send({ type: "voice_stop" });
      return;
    }

    const hostId =
      activeZone?.hostId ??
      selectedQuickHost?.id ??
      hosts.find((h) => h.enabled)?.id ??
      null;
    if (!hostId) {
      showError("Step onto + Connect T3 or turn on your T3 host first.");
      return;
    }

    recordingRef.current = true;
    setRecording(true);
    voiceBaseDraftRef.current = draftRef.current;
    setTentativeVoice("");

    clientRef.current?.send({
      type: "voice_start",
      zoneId: activeZone?.id ?? null,
      hostId,
    });

    void startBrowserMicCapture(
      (pcm16) => {
        if (recordingRef.current) {
          clientRef.current?.sendAudioChunk(pcm16);
        }
      },
      (rms) => {
        if (!recordingRef.current) return;
        if (rms > 0.018) {
          if (!speakingActiveRef.current) {
            speakingActiveRef.current = true;
            syncExpressingState();
          }
          if (speakingTimerRef.current !== null) {
            window.clearTimeout(speakingTimerRef.current);
          }
          speakingTimerRef.current = window.setTimeout(() => {
            speakingTimerRef.current = null;
            speakingActiveRef.current = false;
            syncExpressingState();
          }, 320);
        }
      },
    )
      .then((session) => {
        if (!recordingRef.current) {
          session.stop();
          return;
        }
        micRef.current = session;
      })
      .catch((err) => {
        recordingRef.current = false;
        setRecording(false);
        stopSpeakingState();
        clientRef.current?.send({ type: "voice_stop" });
        showError(err instanceof Error ? err.message : "Microphone access denied");
      });
  }, [activeZone, selectedQuickHost, hosts, showError, soundEngine, stopSpeakingState, syncExpressingState]);

  const handleSendMessage = useCallback(
    (text: string, mode: T3SendMode, attachments: UploadAttachmentInput[]): boolean => {
      stopTypingState();
      const client = clientRef.current;
      if (!client) {
        showError("Not connected to T3 Office server.");
        return false;
      }

      if (isInAgentZone && activeZone?.hostId && activeZone.targetThreadId) {
        const ok = client.send({
          type: "send_message",
          hostId: activeZone.hostId,
          threadId: activeZone.targetThreadId,
          text,
          mode,
          attachments: attachments.length > 0 ? attachments : undefined,
        });
        if (!ok) {
          showError("Connection lost — message kept in draft. Retry in a second.");
          return false;
        }
        lastSentDraftRef.current = { text, sentAt: Date.now() };
        localStorage.removeItem(draftStorageKey);
        return true;
      }

      if (!selectedQuickHost) {
        showError("Step onto the green + Connect T3 tile or turn on your T3 host.");
        return false;
      }
      const isScratch = quickProjectId === "__scratch__" || selectedQuickHost.projects.length === 0;
      const projectId = isScratch
        ? null
        : quickProjectId || selectedQuickHost.projects[0]?.id || null;
      const ok = client.send({
        type: "launch_thread",
        hostId: selectedQuickHost.id,
        projectId,
        title: deriveRoomTitle(text),
        message: text,
        scratch: isScratch,
        worktree: !isScratch && quickWorktree,
      });
      if (!ok) {
        showError("Connection lost — message kept in draft. Retry in a second.");
        return false;
      }
      lastSentDraftRef.current = { text, sentAt: Date.now() };
      localStorage.removeItem(draftStorageKey);
      return true;
    },
    [
      stopTypingState,
      isInAgentZone,
      activeZone,
      selectedQuickHost,
      quickProjectId,
      quickWorktree,
      draftStorageKey,
      showError,
    ],
  );

  const jumpToZone = useCallback((zone: OfficeZone) => {
    setWalkTarget({
      x: Math.round(zone.rect.x + zone.rect.w / 2),
      y: Math.round(zone.rect.y + zone.rect.h - 24),
    });
  }, []);

  const pinnedKeySet = useMemo(
    () => new Set(threads.map((t) => `${t.hostId}:${t.id}`)),
    [threads],
  );

  const activeRoom = useMemo(() => {
    if (!activeZone?.roomId) return null;
    return layout.rooms.find((r) => r.id === activeZone.roomId) ?? null;
  }, [activeZone, layout.rooms]);

  const isActiveRoomOwner = useMemo(() => {
    if (!activeRoom) return false;
    if (activeRoom.ownerUserId) {
      return activeRoom.ownerUserId === selfId;
    }
    const myName = (identity?.displayName || nameInput).trim().toLowerCase();
    return myName.length > 0 && activeRoom.ownerName.trim().toLowerCase() === myName;
  }, [activeRoom, selfId, identity, nameInput]);

  const activeRoomUnlocked = activeRoom?.unlocked ?? false;
  const activeRoomOffline = activeRoom ? !activeRoom.hostEnabled : false;
  const canWriteActiveZone =
    !isInAgentZone || (!activeRoomOffline && (isActiveRoomOwner || activeRoomUnlocked));

  const filteredAvailable = useMemo(() => {
    const ownOnly = availableThreads.filter((t) => ownedHostIds.has(t.hostId));
    const q = threadFilter.trim().toLowerCase();
    if (!q) return ownOnly;
    return ownOnly.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        (t.branch?.toLowerCase().includes(q) ?? false),
    );
  }, [availableThreads, threadFilter, ownedHostIds]);

  const filteredFurniture = useMemo(() => {
    if (buildCategory === "all") return FURNITURE_CATALOG;
    return FURNITURE_CATALOG.filter((item) => item.category === buildCategory);
  }, [buildCategory]);

  const handleStartResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = drawerWidth;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (ev: PointerEvent) => {
        const next = Math.max(340, Math.min(820, Math.round(startW + (startX - ev.clientX))));
        setDrawerWidth(next);
      };
      const onUp = (ev: PointerEvent) => {
        const finalW = Math.max(340, Math.min(820, Math.round(startW + (startX - ev.clientX))));
        localStorage.setItem(STORAGE_DRAWER_WIDTH_KEY, String(finalW));
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [drawerWidth],
  );

  const activeMessages = activeThreadKey
    ? (messagesByKey[activeThreadKey] ?? EMPTY_MESSAGES)
    : EMPTY_MESSAGES;
  const activeActivity = activeThreadKey
    ? (activityByKey[activeThreadKey] ?? EMPTY_ACTIVITY)
    : EMPTY_ACTIVITY;
  const activeThreadStatus = activeThreadKey
    ? (threadStatusByKey[activeThreadKey] ?? activeZone?.status ?? null)
    : null;
  const mainDeskZones = useMemo(
    () => layout.zones.filter((z) => z.kind === "main_desk"),
    [layout.zones],
  );
  const userColorByName = useMemo<ReadonlyMap<string, string>>(() => {
    const map = new Map<string, string>(avatarColorMap);
    const idName = (identity?.displayName || nameInput).trim();
    if (idName.length > 0) {
      const key = idName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, colorForUser(idName));
      }
    }
    return map;
  }, [avatarColorMap, identity, nameInput]);

  const ownedConnectedHosts = useMemo(
    () => ownedHosts.filter((h) => h.enabled && h.connected),
    [ownedHosts],
  );
  const atmosphereMeta = ATMOSPHERE_META[atmosphereMode];

  return (
    <div className="app-shell">
      <div className="workspace">
        <div className="stage-container">
          <OfficeScene3D
            layout={layout}
            layoutKey={layoutKey}
            avatarStore={avatarStore}
            soundEngine={soundEngine}
            selfId={selfId}
            activeZoneId={selfActiveZoneId}
            isSelfTyping={isSelfTyping}
            isSelfTalking={isSelfSpeaking}
            walkTarget={walkTarget}
            smokePuffs={smokePuffs}
            furniture={furniture}
            furnitureInteractions={furnitureInteractions}
            buildMode={buildMode}
            buildTool={buildTool}
            atmosphereMode={atmosphereMode}
            rainMode={rainMode}
            onPlaceFurniture={handlePlaceFurniture}
            onRemoveFurniture={handleRemoveFurniture}
            onInteractFurniture={handleInteractFurniture}
            onClearWalkTarget={handleClearWalkTarget}
            onMoveSelf={handleMoveSelf}
            onSitSelf={handleSitSelf}
            onSmokeState={handleSmokeState}
            onSipDrink={handleSipDrink}
            onEnterConnectTile={handleEnterConnectTile}
          />

          <div className="floating-hud">
            <button
              type="button"
              className="hud-segment"
              onClick={handleCycleAtmosphere}
              title={atmosphereMeta.title}
            >
              {renderAtmosphereIcon(atmosphereMode)}
              <span>{atmosphereMeta.label}</span>
            </button>

            <button
              type="button"
              className={`hud-segment is-icon-only ${rainMode === "on" ? "is-active" : ""}`}
              onClick={handleToggleRain}
              title="Toggle Rain (keeps time of day)"
              aria-label="Toggle Rain (keeps time of day)"
              aria-pressed={rainMode === "on"}
            >
              <CloudRain size={14} />
            </button>

            <span className="hud-divider" />

            <button
              type="button"
              className="hud-segment"
              onClick={handleTeleportHallway}
              title="Teleport to Hallway"
            >
              <Home size={14} />
              <span>Hallway</span>
            </button>

            <div className="hud-anchor" ref={threadPopoverRef}>
              <button
                type="button"
                className={`hud-segment ${showAddThreadMenu ? "is-active" : ""}`}
                onClick={() => setShowAddThreadMenu((v) => !v)}
              >
                <Layers size={14} />
                <span>Threads</span>
                {availableThreads.length > 0 && (
                  <span className="hud-count">
                    {threads.length}/{availableThreads.length}
                  </span>
                )}
              </button>

              {showAddThreadMenu && (
                <div className="jump-popover thread-picker">
                  <div className="picker-search">
                    <Search size={13} style={{ color: "var(--text-subtle)", flexShrink: 0 }} />
                    <input
                      value={threadFilter}
                      onChange={(e) => setThreadFilter(e.target.value)}
                      placeholder="Filter threads…"
                      autoFocus
                    />
                  </div>
                  <div className="picker-list">
                    {filteredAvailable.map((t) => {
                      const key = `${t.hostId}:${t.id}`;
                      const pinned = pinnedKeySet.has(key);
                      const ownerColor = hostColorById.get(t.hostId) ?? "#e5e7eb";
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`jump-row ${pinned ? "is-pinned" : ""}`}
                          onClick={() => {
                            clientRef.current?.send({
                              type: pinned ? "unpin_thread" : "pin_thread",
                              hostId: t.hostId,
                              threadId: t.id,
                            });
                          }}
                        >
                          <div className="jump-row-main">
                            <span
                              className="owner-dot is-sm"
                              style={{
                                background: ownerColor,
                                boxShadow: `0 0 8px ${ownerColor}66`,
                              }}
                            />
                            <div className="jump-row-copy">
                              <div className="picker-title">{t.title}</div>
                              <div className="jump-meta">{t.projectName}</div>
                            </div>
                          </div>
                          {pinned && (
                            <Check size={14} style={{ color: "#d4d7df", flexShrink: 0 }} />
                          )}
                        </button>
                      );
                    })}
                    {filteredAvailable.length === 0 && (
                      <div className="picker-empty">No matching threads</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className={`hud-segment ${buildMode ? "is-active" : ""}`}
              onClick={() => setBuildMode((v) => !v)}
            >
              <Armchair size={14} />
              <span>{buildMode ? "Done" : "Build"}</span>
            </button>

            <span className="hud-divider" />

            <button
              type="button"
              className={`hud-segment ${t3Online ? "is-t3-online" : ""}`}
              onClick={handleToggleOwnT3}
              title={
                ownHost
                  ? t3Online
                    ? `Turn off ${ownHost.name}`
                    : `Turn on ${ownHost.name} (restores your rooms)`
                  : "Connect T3 Code"
              }
            >
              <span className={`hud-status-dot ${t3Online ? "is-online" : ""}`} />
              <span>T3</span>
            </button>

            <button
              type="button"
              className="hud-segment is-icon-only"
              onClick={handleToggleMute}
              title={muted ? "Unmute sound" : "Mute sound"}
              aria-label={muted ? "Unmute sound" : "Mute sound"}
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </div>

          {selfDrinkLabel && !buildMode && !activeMiniGame && (
            <button
              type="button"
              className="drink-pill"
              onClick={handleSipDrink}
              title="Press F or click to take a sip"
            >
              <span className="drink-pill-dot" style={{ background: selfDrinkLabel.color }} />
              <span>{selfDrinkLabel.name}</span>
              <span className="drink-pill-meta">{selfDrinkLabel.sipsLeft} left · F</span>
            </button>
          )}

          {activeMiniGame && (
            <MiniGameQTE
              game={activeMiniGame}
              soundEngine={soundEngine}
              onFinish={handleFinishMiniGame}
              onClose={() => setActiveMiniGame(null)}
            />
          )}

          {buildMode && (
            <div className="build-dock">
              <div className="build-dock-header">
                <div className="build-cats">
                  {BUILD_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`build-cat-tab ${buildCategory === cat.id ? "is-active" : ""}`}
                      onClick={() => setBuildCategory(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="build-dock-actions">
                  <span className="build-shortcut-hint">Hold Shift to rotate · RMB remove</span>
                  <button
                    type="button"
                    className={`build-delete-btn ${buildTool === "delete" ? "is-active" : ""}`}
                    onClick={() => setBuildTool((curr) => (curr === "delete" ? "sofa" : "delete"))}
                    title="Click furniture to remove"
                  >
                    <Trash2 size={12} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              <div className="build-items">
                {filteredFurniture.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    className={`build-card ${buildTool === item.kind ? "is-active" : ""}`}
                    onClick={() => setBuildTool(item.kind)}
                  >
                    <span className="build-thumb-wrap">
                      {furnitureThumbs?.[item.kind] ? (
                        <img
                          src={furnitureThumbs[item.kind]}
                          alt={item.label}
                          className="build-thumb"
                        />
                      ) : (
                        <span className="build-thumb-placeholder" />
                      )}
                    </span>
                    <span className="build-card-label">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="drawer" style={{ width: drawerWidth }}>
          <div
            className="drawer-resizer"
            onPointerDown={handleStartResize}
            title="Drag to resize"
          />
          {isInAgentZone && activeZone ? (
            <AgentPanel
              activeZone={activeZone}
              occupantCount={activeZoneOccupants}
              messages={activeMessages}
              activity={activeActivity}
              threadStatus={activeThreadStatus}
              loadingMessages={activeThreadKey !== null && loadingThreadKey === activeThreadKey}
              isRoomOwner={isActiveRoomOwner}
              roomUnlocked={activeRoomUnlocked}
              roomOffline={activeRoomOffline}
              roomOwnerName={activeRoom?.ownerName ?? ""}
              userColorByName={userColorByName}
              onReadAloud={handleReadAloud}
              onSettleRoom={handleSettleRoom}
              onToggleRoomLock={handleToggleRoomLock}
            >
              <ComposerBar
                draft={draft}
                attachments={activeDraftAttachments}
                tentativeVoice={tentativeVoice}
                recording={recording}
                disabled={!activeZone.hostId || !activeZone.targetThreadId || !canWriteActiveZone}
                onChangeDraft={handleChangeDraft}
                onChangeAttachments={handleChangeDraftAttachments}
                onTypingPulse={handleTypingPulse}
                onToggleVoice={handleToggleVoice}
                onSend={handleSendMessage}
              />
            </AgentPanel>
          ) : (
            <div className="drawer-inner">
              <div className="drawer-header">
                <div className="drawer-title-group">
                  <Sparkles size={15} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  <h2 className="drawer-title">New Room</h2>
                </div>
                <div className="drawer-header-actions">
                  <button
                    type="button"
                    className="header-action-btn"
                    onClick={() => setShowHostModal(true)}
                    title="Manage T3 hosts"
                  >
                    <Plug size={13} />
                    <span>Hosts</span>
                  </button>
                </div>
              </div>

              <div className="drawer-body hallway-body">
                {selectedQuickHost ? (
                  <div className="quick-launch-opts">
                    {ownedConnectedHosts.length > 1 && (
                      <div className="field">
                        <label htmlFor="quick-host-select">Host</label>
                        <select
                          id="quick-host-select"
                          className="input"
                          value={selectedQuickHost.id}
                          onChange={(e) => setQuickHostId(e.target.value)}
                        >
                          {ownedConnectedHosts.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({h.ownerName})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="field">
                      <label htmlFor="quick-project-select">Project</label>
                      <select
                        id="quick-project-select"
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

                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={quickWorktree}
                        disabled={quickProjectId === "__scratch__"}
                        onChange={(e) => setQuickWorktree(e.target.checked)}
                      />
                      <span>Isolated Git worktree</span>
                    </label>
                  </div>
                ) : (
                  <div className="empty-host-note">
                    Step onto the <strong>+ Connect T3</strong> tile or click <strong>Hosts</strong>{" "}
                    above to link your T3 Code instance.
                  </div>
                )}

                {mainDeskZones.length > 0 && (
                  <div className="pinned-rooms-section">
                    <div className="section-label">Rooms</div>
                    {mainDeskZones.map((z) => (
                      <button
                        key={z.id}
                        type="button"
                        className="jump-row"
                        onClick={() => jumpToZone(z)}
                      >
                        <span className="jump-row-main">
                          <span
                            className="owner-dot"
                            style={{
                              background: z.accentColor,
                              boxShadow: `0 0 8px ${z.accentColor}77`,
                            }}
                          />
                          <span className="picker-title">{z.label}</span>
                        </span>
                        <ChevronRight size={14} className="room-row-arrow" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <ComposerBar
                draft={draft}
                attachments={activeDraftAttachments}
                tentativeVoice={tentativeVoice}
                recording={recording}
                disabled={!selectedQuickHost}
                onChangeDraft={handleChangeDraft}
                onChangeAttachments={handleChangeDraftAttachments}
                onTypingPulse={handleTypingPulse}
                onToggleVoice={handleToggleVoice}
                onSend={handleSendMessage}
              />
            </div>
          )}
        </aside>
      </div>

      {identityFailed && (
        <div className="join-overlay">
          <div className="modal" role="alert">
            <p className="modal-subtitle">
              Sign-in failed. Check the office configuration and try again.
            </p>
            <div className="modal-footer">
              <button type="button" className="btn primary" onClick={() => window.location.reload()}>
                Retry
              </button>
            </div>
          </div>
        </div>
      )}

      {identityReady && !joined && (!identity || identity.displayName.trim().length === 0) && (
        <div className="join-overlay">
          <form className="modal" onSubmit={handleJoin}>
            <div className="brand" style={{ fontSize: 18 }}>
              <span className="brand-dot" />
              {roomName}
            </div>
            <div className="field">
              <label htmlFor="join-display-name">Display Name</label>
              <input
                id="join-display-name"
                className="input"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your name"
                autoFocus
                required
              />
            </div>
            <button type="submit" className="btn primary" disabled={!connected}>
              {connected ? "Enter" : "Connecting…"}
            </button>
          </form>
        </div>
      )}

      {showHostModal && (
        <HostModal
          defaultOwner={nameInput || "Guest"}
          selfId={selfId}
          publicOrigin={publicOrigin}
          hosts={hosts}
          onClose={() => setShowHostModal(false)}
          onRegisterPairing={(payload) => {
            clientRef.current?.send({
              type: "register_pairing_link",
              ...payload,
            });
          }}
          onRegisterDirect={(payload) => {
            clientRef.current?.send({
              type: "register_direct_host",
              ...payload,
            });
          }}
          onRemoveHost={handleRemoveHost}
        />
      )}

      {errorToast && <div className="toast-error">{errorToast}</div>}
    </div>
  );
}
