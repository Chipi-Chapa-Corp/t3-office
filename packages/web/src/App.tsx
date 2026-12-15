import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Armchair,
  Check,
  CheckCheck,
  CloudRain,
  Disc3,
  Footprints,
  GitBranch,
  Home,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Music,
  Paintbrush,
  Pause,
  Plus,
  Search,
  Snowflake,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  colorForUser,
  computeStandKinds,
  createDefaultVakhterStatus,
  DEFAULT_VINYL_TRACK_ID,
  SPRAY_PAINT_COLORS,
  VINYL_TRACKS,
  type AgentStandKind,
  type ComposerDraftState,
  type Facing,
  type FrontendBuildInfo,
  type FurnitureKind,
  type GraffitiPoint,
  type GraffitiStroke,
  type GraffitiSurface,
  type JanitorState,
  type MinigameLeaderboard,
  type OfficeLayout,
  type OfficeZone,
  type PlacedFurniture,
  type RoomIdentity,
  type T3ActivityItem,
  type T3BrowserTab,
  type T3DeviceSession,
  type T3HostSummary,
  type T3InteractionMode,
  type T3Message,
  type T3ModelOptionValue,
  type T3ModelSelection,
  type T3ProviderDescriptor,
  type T3RuntimeMode,
  type T3SendMode,
  type T3StandSummary,
  type T3ThreadConfig,
  type T3ThreadStatus,
  type T3ThreadSummary,
  type VehicleKind,
  type VinylTrackId,
  type UploadAttachmentInput,
  type VakhterStatus,
} from "@t3-office/protocol";
import { AgentPanel } from "./components/AgentPanel.tsx";
import { ProviderLogo } from "./components/ProviderLogos.tsx";
import { WorldBubblesOverlay } from "./components/WorldBubblesOverlay.tsx";
import { AgentStandBoard, collectAgentMediaItems } from "./components/AgentStandBoard.tsx";
import { ComposerBar } from "./components/ComposerBar.tsx";
import { HostModal } from "./components/HostModal.tsx";
import type { AgentStandHitData, StandMediaItem } from "./lib/agentStand3d.ts";
import {
  ModelSelectorBar,
  getDefaultModelSelection,
} from "./components/ModelSelectorBar.tsx";
import {
  MiniGameQTE,
  isMiniGameFurniture,
  type ActiveMiniGame,
  type MiniGameMatchEvent,
} from "./components/MiniGameQTE.tsx";
import { OfficeLoader } from "./components/OfficeLoader.tsx";
import { MediaLightbox } from "./components/RoomMediaWall.tsx";
import {
  OfficeScene3D,
  type FurnitureInteractionEvent,
  type SmokePuffEvent,
  type ThrownAgentEvent,
  type ThrownFurnitureEvent,
  type VehicleTrickEvent,
} from "./components/OfficeScene3D.tsx";
import { AvatarStore } from "./lib/avatarStore.ts";
import {
  FURNITURE_CATALOG,
  getFurnitureThumbnailsAsync,
  type FurnitureCategory,
} from "./lib/furniture3d.ts";
import { BrowserIdentityProvider } from "./lib/identity.ts";
import { isDiscordActivity, withBasePath } from "./lib/appUrl.ts";
import {
  applyEditableSelectionShortcut,
  isEditableKeyboardEvent,
  isSelectableTextControl,
  shouldIgnoreGlobalVakhterShortcut,
} from "./lib/keyboardShortcuts.ts";
import { getDiscordActivity } from "./lib/discordActivity.ts";
import { type MicCaptureSession, startBrowserMicCapture } from "./lib/micCapture.ts";
import { preloadOfficeModels } from "./lib/modelLoader.ts";
import { RoomClient } from "./lib/roomClient.ts";
import { type AudioMixerVolumes, OfficeSoundEngine } from "./lib/soundEngine.ts";

type BuildCategoryFilter = "all" | FurnitureCategory;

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
const STORAGE_MODEL_SELECTION_KEY = "t3-office:default-model-selection";
const STORAGE_RUNTIME_MODE_KEY = "t3-office:default-runtime-mode";
const STORAGE_INTERACTION_MODE_KEY = "t3-office:default-interaction-mode";
const EMPTY_MESSAGES: readonly T3Message[] = [];
const EMPTY_ACTIVITY: readonly T3ActivityItem[] = [];
const EMPTY_ATTACHMENTS: readonly UploadAttachmentInput[] = [];
const VALID_RUNTIME_MODES = new Set<T3RuntimeMode>([
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
]);

function loadInitialRuntimeMode(): T3RuntimeMode {
  const raw = localStorage.getItem(STORAGE_RUNTIME_MODE_KEY);
  if (raw && VALID_RUNTIME_MODES.has(raw as T3RuntimeMode)) {
    return raw as T3RuntimeMode;
  }
  return "full-access";
}

function loadInitialInteractionMode(): T3InteractionMode {
  const raw = localStorage.getItem(STORAGE_INTERACTION_MODE_KEY);
  return raw === "plan" ? "plan" : "default";
}

function loadInitialModelSelection(): T3ModelSelection | null {
  const raw = localStorage.getItem(STORAGE_MODEL_SELECTION_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.model !== "string" || obj.model.trim().length === 0) return null;
    const provider = typeof obj.provider === "string" ? obj.provider : undefined;
    const instanceId = typeof obj.instanceId === "string" ? obj.instanceId : undefined;
    let options: Record<string, T3ModelOptionValue> | undefined;
    if (typeof obj.options === "object" && obj.options !== null && !Array.isArray(obj.options)) {
      const cleaned: Record<string, T3ModelOptionValue> = {};
      for (const [k, v] of Object.entries(obj.options as Record<string, unknown>)) {
        if (typeof v === "string" || typeof v === "boolean") {
          cleaned[k] = v;
        }
      }
      if (Object.keys(cleaned).length > 0) {
        options = cleaned;
      }
    }
    return { provider, instanceId, model: obj.model, options };
  } catch {
    return null;
  }
}

function selectionMatchesProviders(
  selection: T3ModelSelection,
  providers: readonly T3ProviderDescriptor[],
): boolean {
  for (const p of providers) {
    if (selection.instanceId && p.providerInstanceId !== selection.instanceId) continue;
    if (selection.provider && p.driverKind.toLowerCase() !== selection.provider.toLowerCase()) {
      continue;
    }
    if (p.models.some((m) => m.id === selection.model)) {
      return true;
    }
  }
  return false;
}

function deriveRoomTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "New Thread";
  return firstLine.length > 52 ? `${firstLine.slice(0, 51)}…` : firstLine;
}

function computeLayoutKey(layout: OfficeLayout): string {
  return JSON.stringify({
    w: layout.width,
    h: layout.height,
    hall: [
      layout.hallwayRect.x,
      layout.hallwayRect.y,
      layout.hallwayRect.w,
      layout.hallwayRect.h,
    ],
    door: [
      layout.newRoomDoor.rect.x,
      layout.newRoomDoor.rect.y,
      layout.newRoomDoor.rect.w,
      layout.newRoomDoor.rect.h,
    ],
    janitor: layout.janitorRoom
      ? [
          layout.janitorRoom.rect.x,
          layout.janitorRoom.rect.y,
          layout.janitorRoom.rect.w,
          layout.janitorRoom.rect.h,
        ]
      : null,
    rooms: layout.rooms.map((r) => [
      r.id,
      r.title,
      r.ownerColor,
      r.rect.x,
      r.rect.y,
      r.rect.w,
      r.rect.h,
      r.doorRect.x,
      r.doorRect.y,
      r.doorRect.w,
      r.doorRect.h,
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
  const [sceneReady, setSceneReady] = useState(false);
  const [identityReady, setIdentityReady] = useState(false);
  const [identityFailed, setIdentityFailed] = useState(false);
  const [identity, setIdentity] = useState<RoomIdentity | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [selfId, setSelfId] = useState<string | null>(null);
  const [selfActiveZoneId, setSelfActiveZoneId] = useState<string | null>(null);
  const [activeZoneOccupants, setActiveZoneOccupants] = useState(0);
  const [roomName, setRoomName] = useState("T3 Office");
  const [publicOrigin, setPublicOrigin] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [weatherSeed, setWeatherSeed] = useState(1);
  const [layout, setLayout] = useState<OfficeLayout>(EMPTY_LAYOUT);
  const [layoutKey, setLayoutKey] = useState(() => computeLayoutKey(EMPTY_LAYOUT));
  const [hosts, setHosts] = useState<T3HostSummary[]>([]);
  const [threads, setThreads] = useState<T3ThreadSummary[]>([]);
  const [availableThreads, setAvailableThreads] = useState<T3ThreadSummary[]>([]);
  const [furniture, setFurniture] = useState<PlacedFurniture[]>([]);
  const [vakhter, setVakhter] = useState<VakhterStatus>(() => createDefaultVakhterStatus(false));
  const janitorStateRef = useRef<JanitorState | null>(null);
  const [messagesByKey, setMessagesByKey] = useState<Record<string, T3Message[]>>({});
  const [activityByKey, setActivityByKey] = useState<Record<string, T3ActivityItem[]>>({});
  const [browserTabsByKey, setBrowserTabsByKey] = useState<Record<string, T3BrowserTab[]>>({});
  const [devicesByKey, setDevicesByKey] = useState<Record<string, T3DeviceSession[]>>({});
  const [standSummaryByKey, setStandSummaryByKey] = useState<ReadonlyMap<string, T3StandSummary>>(
    () => new Map(),
  );
  const [activeStand, setActiveStand] = useState<{
    readonly zoneId: string;
    readonly hostId: string;
    readonly threadId: string;
    readonly kind: AgentStandKind;
    readonly agentTitle: string;
    readonly agentSubtitle: string | null;
  } | null>(null);
  const [mediaLightbox, setMediaLightbox] = useState<{
    readonly items: readonly StandMediaItem[];
    readonly index: number;
  } | null>(null);
  const mediaFetchedCountRef = useRef<Map<string, number>>(new Map());
  const [threadStatusByKey, setThreadStatusByKey] = useState<
    Record<string, T3ThreadStatus | null>
  >({});
  const [threadConfigByKey, setThreadConfigByKey] = useState<
    Record<string, T3ThreadConfig | null>
  >({});
  const [loadingThreadKey, setLoadingThreadKey] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [sharedDraftsByKey, setSharedDraftsByKey] = useState<Record<string, ComposerDraftState>>({});
  const sharedDraftsRef = useRef<Record<string, ComposerDraftState>>({});
  sharedDraftsRef.current = sharedDraftsByKey;
  const activeChannelKeyRef = useRef<string | null>(null);
  const draftStorageKeyRef = useRef<string>("");
  const canWriteActiveZoneRef = useRef<boolean>(false);
  const draftSyncTimerRef = useRef<number | null>(null);
  const pendingDraftSyncRef = useRef<{ channelKey: string; text: string } | null>(null);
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
  const [showAudioMixer, setShowAudioMixer] = useState(false);
  const [mixerVolumes, setMixerVolumes] = useState<AudioMixerVolumes>(() =>
    soundEngine.getMixerVolumes(),
  );
  const audioMixerRef = useRef<HTMLDivElement | null>(null);
  const [walkTarget, setWalkTarget] = useState<{ x: number; y: number } | null>(null);
  const [smokePuffs, setSmokePuffs] = useState<SmokePuffEvent[]>([]);
  const [furnitureInteractions, setFurnitureInteractions] = useState<FurnitureInteractionEvent[]>(
    [],
  );
  const [thrownFurnitureEvents, setThrownFurnitureEvents] = useState<ThrownFurnitureEvent[]>([]);
  const [thrownAgentEvents, setThrownAgentEvents] = useState<ThrownAgentEvent[]>([]);
  const [vehicleTrickEvents, setVehicleTrickEvents] = useState<VehicleTrickEvent[]>([]);
  const [mopScrubEvents, setMopScrubEvents] = useState<
    Array<{
      readonly id: string;
      readonly avatarId: string;
      readonly x: number;
      readonly y: number;
      readonly erasedCount: number;
      readonly timestamp: number;
    }>
  >([]);
  const [graffitiStrokes, setGraffitiStrokes] = useState<GraffitiStroke[]>([]);
  const [leaderboard, setLeaderboard] = useState<MinigameLeaderboard>({});
  const [selfSprayColor, setSelfSprayColor] = useState<string | null>(null);
  const [selfHoldingMop, setSelfHoldingMop] = useState(false);
  const [selfVehicle, setSelfVehicle] = useState<VehicleKind | null>(null);
  const [showHostModal, setShowHostModal] = useState(false);
  const [oauthAuthorizeUrl, setOauthAuthorizeUrl] = useState<string | null>(null);
  const [matchEvents, setMatchEvents] = useState<MiniGameMatchEvent[]>([]);
  const matchEventSeqRef = useRef(1);
  const realtimeMatchListenersRef = useRef<Set<(ev: MiniGameMatchEvent) => void>>(new Set());
  const subscribeRealtimeMatchEvent = useCallback((listener: (ev: MiniGameMatchEvent) => void) => {
    realtimeMatchListenersRef.current.add(listener);
    return () => {
      realtimeMatchListenersRef.current.delete(listener);
    };
  }, []);
  const [showAddThreadMenu, setShowAddThreadMenu] = useState(false);
  const [threadFilter, setThreadFilter] = useState("");
  const [jukeboxMenu, setJukeboxMenu] = useState<{
    readonly furnitureId: string;
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const [sprayMenu, setSprayMenu] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const [rideMenu, setRideMenu] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const lastVehicleRef = useRef<VehicleKind | null>(
    (() => {
      try {
        const saved = localStorage.getItem("t3-office:last-vehicle");
        return saved === "rollerblades" || saved === "skateboard" || saved === "scooter"
          ? saved
          : null;
      } catch {
        return null;
      }
    })(),
  );
  const selfVehicleRef = useRef<VehicleKind | null>(null);
  const jukeboxPopoverRef = useRef<HTMLDivElement | null>(null);
  const sprayPopoverRef = useRef<HTMLDivElement | null>(null);
  const ridePopoverRef = useRef<HTMLDivElement | null>(null);
  const [buildMode, setBuildMode] = useState(false);
  const [buildTool, setBuildTool] = useState<FurnitureKind | "delete">("sofa");
  const [buildCategory, setBuildCategory] = useState<BuildCategoryFilter>("all");
  const [furnitureThumbs, setFurnitureThumbs] = useState<Partial<Record<FurnitureKind, string>> | null>(
    null,
  );
  const furnitureThumbsDoneRef = useRef(false);
  const [drawerWidth, setDrawerWidth] = useState<number>(loadInitialDrawerWidth);
  const [expandedChatOpen, setExpandedChatOpen] = useState(false);
  const [showQuickLaunch, setShowQuickLaunch] = useState(false);
  const bubbleAnchorElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const [quickHostId, setQuickHostId] = useState<string>("");
  const [quickProjectId, setQuickProjectId] = useState<string>(
    () => localStorage.getItem(STORAGE_PROJECT_KEY) ?? "",
  );
  const [quickWorktree, setQuickWorktree] = useState(false);
  const [quickModelSelection, setQuickModelSelection] = useState<T3ModelSelection | null>(
    loadInitialModelSelection,
  );
  const [quickRuntimeMode, setQuickRuntimeMode] = useState<T3RuntimeMode>(loadInitialRuntimeMode);
  const [quickInteractionMode, setQuickInteractionMode] = useState<T3InteractionMode>(
    loadInitialInteractionMode,
  );
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<ActiveMiniGame | null>(null);
  const [selfDrinkLabel, setSelfDrinkLabel] = useState<{
    readonly kind: "soda" | "coffee";
    readonly name: string;
    readonly color: string;
    readonly sipsLeft: number;
    readonly maxSips: number;
  } | null>(null);
  const [holdingDrinkBtn, setHoldingDrinkBtn] = useState(false);
  const drinkHoldTimerRef = useRef<number | null>(null);

  const clientRef = useRef<RoomClient | null>(null);
  const micRef = useRef<MicCaptureSession | null>(null);
  const threadPopoverRef = useRef<HTMLDivElement | null>(null);
  const recordingRef = useRef(false);
  const ignoreVoiceTranscriptsRef = useRef(false);
  const autoSendVoiceOnFinalRef = useRef(false);
  const handleSendMessageRef = useRef<
    (text: string, mode: T3SendMode, attachments: UploadAttachmentInput[]) => boolean
  >(() => false);
  const activeDraftAttachmentsRef = useRef<readonly UploadAttachmentInput[]>([]);
  const handleChangeDraftAttachmentsRef = useRef<
    (
      next:
        | UploadAttachmentInput[]
        | ((prev: readonly UploadAttachmentInput[]) => UploadAttachmentInput[]),
    ) => void
  >(() => undefined);
  const typingTimerRef = useRef<number | null>(null);
  const typingActiveRef = useRef(false);
  const speakingTimerRef = useRef<number | null>(null);
  const speakingActiveRef = useRef(false);
  const discordSpeakingRef = useRef(false);
  const sentExpressingRef = useRef(false);
  const voiceBaseDraftRef = useRef("");
  const smokeSeqRef = useRef(1);
  const interactionSeqRef = useRef(1);
  const selfIdRef = useRef<string | null>(null);
  const selfZoneRef = useRef<string | null>(null);
  const layoutKeyRef = useRef(layoutKey);
  const statusKeyRef = useRef("");
  const hostsDigestRef = useRef("");
  const threadsDigestRef = useRef("");
  const availThreadsDigestRef = useRef("");
  const furnitureDigestRef = useRef("");
  const serverClockOffsetRef = useRef(0);
  const furnitureRef = useRef(furniture);
  furnitureRef.current = furniture;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const nameInputRef = useRef(nameInput);
  nameInputRef.current = nameInput;
  const messagesDigestRef = useRef(new Map<string, string>());
  const activityDigestRef = useRef(new Map<string, string>());
  const threadConfigDigestRef = useRef(new Map<string, string>());
  const pendingThreadConfigRef = useRef(new Map<string, { digest: string; at: number }>());
  const avatarColorsDigestRef = useRef("");
  const lastSentDraftRef = useRef<{ text: string; sentAt: number } | null>(null);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const showError = useCallback((message: string) => {
    setErrorToast(message);
    window.setTimeout(() => {
      setErrorToast((curr) => (curr === message ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    const unlockOnGesture = () => {
      soundEngine.unlock();
    };
    window.addEventListener("pointerdown", unlockOnGesture, { capture: true, passive: true });
    window.addEventListener("keydown", unlockOnGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture, true);
      window.removeEventListener("keydown", unlockOnGesture, true);
      soundEngine.dispose();
    };
  }, [soundEngine]);

  useEffect(() => {
    const playingJukebox = furniture.find((item) => item.kind === "jukebox" && (item.lit ?? true));
    soundEngine.syncVinylState(
      Boolean(playingJukebox),
      playingJukebox ? (playingJukebox.track ?? DEFAULT_VINYL_TRACK_ID) : null,
    );
  }, [furniture, soundEngine]);

  useEffect(() => {
    if (!jukeboxMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const el = jukeboxPopoverRef.current;
      if (el && e.target instanceof Node && !el.contains(e.target)) {
        setJukeboxMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setJukeboxMenu(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [jukeboxMenu]);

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
    if (!buildMode || furnitureThumbsDoneRef.current) return;
    let active = true;
    void getFurnitureThumbnailsAsync((partial) => {
      if (active) setFurnitureThumbs(partial);
    }).then((thumbs) => {
      furnitureThumbsDoneRef.current = true;
      if (active) setFurnitureThumbs(thumbs);
    });
    return () => {
      active = false;
    };
  }, [buildMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBuildMode(false);
        setShowAddThreadMenu(false);
      }
    };
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      if (isSelectableTextControl(e.target)) {
        applyEditableSelectionShortcut(e.target, e);
      }
    };
    window.addEventListener("keydown", onCaptureKeyDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onCaptureKeyDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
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
        if (!d || d.sipsLeft <= 0) {
          if (drinkHoldTimerRef.current !== null) {
            window.clearInterval(drinkHoldTimerRef.current);
            drinkHoldTimerRef.current = null;
          }
          setHoldingDrinkBtn(false);
          return null;
        }
        if (prev && d.name === prev.name && d.kind === prev.kind && d.sipsLeft === prev.sipsLeft) {
          return prev;
        }
        const maxSips =
          prev && prev.name === d.name ? Math.max(prev.maxSips, d.sipsLeft) : Math.max(100, d.sipsLeft);
        return { kind: d.kind, name: d.name, color: d.color, sipsLeft: d.sipsLeft, maxSips };
      });
      const nextSpray = self?.heldSprayColor ?? null;
      setSelfSprayColor((prev) => (prev === nextSpray ? prev : nextSpray));
      const nextMop = Boolean(self?.holdingMop);
      setSelfHoldingMop((prev) => (prev === nextMop ? prev : nextMop));
      const nextVehicle = self?.vehicle ?? null;
      selfVehicleRef.current = nextVehicle;
      if (nextVehicle) {
        lastVehicleRef.current = nextVehicle;
        try {
          localStorage.setItem("t3-office:last-vehicle", nextVehicle);
        } catch {
          void 0;
        }
      }
      setSelfVehicle((prev) => (prev === nextVehicle ? prev : nextVehicle));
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
          if (typeof msg.serverTimeMs === "number") {
            const nextOffset = msg.serverTimeMs - Date.now();
            serverClockOffsetRef.current = nextOffset;
            setServerClockOffsetMs(nextOffset);
          }
          if (typeof msg.weatherSeed === "number") {
            setWeatherSeed(msg.weatherSeed);
          }
          const nextKey = computeLayoutKey(msg.layout);
          layoutKeyRef.current = nextKey;
          statusKeyRef.current = computeZoneStatusKey(msg.layout);
          setLayout(msg.layout);
          setLayoutKey(nextKey);
          avatarStore.setAll(msg.avatars);
          syncUiFromAvatarStore();
          hostsDigestRef.current = JSON.stringify(msg.hosts);
          threadsDigestRef.current = JSON.stringify(msg.threads);
          availThreadsDigestRef.current = JSON.stringify(msg.availableThreads);
          furnitureDigestRef.current = JSON.stringify(msg.furniture);
          setHosts(msg.hosts);
          setThreads(msg.threads);
          setAvailableThreads(msg.availableThreads);
          setFurniture(msg.furniture);
          if (msg.vakhter) {
            setVakhter(msg.vakhter);
          }
          if (msg.janitor) {
            janitorStateRef.current = msg.janitor;
          }
          if (msg.composerDrafts) {
            const initialDrafts: Record<string, ComposerDraftState> = {};
            for (const entry of msg.composerDrafts) {
              initialDrafts[entry.channelKey] = entry;
            }
            sharedDraftsRef.current = initialDrafts;
            setSharedDraftsByKey(initialDrafts);
          }
          if (msg.graffiti) {
            setGraffitiStrokes(msg.graffiti);
          }
          if (msg.leaderboard) {
            setLeaderboard(msg.leaderboard);
          }
          if (msg.frontendBuild) {
            window.__T3_OFFICE_HOT__?.applyUpdate(msg.frontendBuild);
          }
          setJoined(true);
          return;
        }
        if (msg.type === "leaderboard_sync") {
          setLeaderboard(msg.leaderboard);
          return;
        }
        if (msg.type === "frontend_update") {
          window.__T3_OFFICE_HOT__?.applyUpdate(msg.build);
          return;
        }
        if (msg.type === "graffiti_stroke") {
          setGraffitiStrokes((prev) => {
            const idx = prev.findIndex((s) => s.id === msg.stroke.id);
            if (idx >= 0) {
              const next = prev.slice();
              next[idx] = msg.stroke;
              return next;
            }
            return [...prev.slice(-449), msg.stroke];
          });
          return;
        }
        if (msg.type === "graffiti_sync") {
          setGraffitiStrokes(msg.strokes);
          return;
        }
        if (msg.type === "agent_thrown") {
          setThrownAgentEvents((prev) => [
            ...prev.slice(-16),
            {
              id: msg.id,
              zoneId: msg.zoneId,
              provider: msg.provider,
              throwerId: msg.throwerId,
              throwerName: msg.throwerName,
              fromX: msg.fromX,
              fromY: msg.fromY,
              toX: msg.toX,
              toY: msg.toY,
              hitAvatarId: msg.hitAvatarId,
              hitAvatarName: msg.hitAvatarName,
              stunDurationMs: msg.stunDurationMs,
              flightMs: msg.flightMs,
              dizzyMs: msg.dizzyMs,
              timestamp: msg.timestamp,
            },
          ]);
          return;
        }
        if (msg.type === "mop_scrub_fx") {
          setMopScrubEvents((prev) => [
            ...prev.slice(-24),
            {
              id: msg.id,
              avatarId: msg.avatarId,
              x: msg.x,
              y: msg.y,
              erasedCount: msg.erasedCount,
              timestamp: msg.timestamp,
            },
          ]);
          return;
        }
        if (msg.type === "vehicle_trick") {
          setVehicleTrickEvents((prev) => [
            ...prev.slice(-24),
            {
              id: msg.id,
              avatarId: msg.avatarId,
              avatarName: msg.avatarName,
              vehicle: msg.vehicle,
              trick: msg.trick,
              durationMs: msg.durationMs,
              timestamp: msg.timestamp,
            },
          ]);
          return;
        }
        if (msg.type === "state_sync") {
          if (typeof msg.serverTimeMs === "number") {
            const nextOffset = msg.serverTimeMs - Date.now();
            if (Math.abs(nextOffset - serverClockOffsetRef.current) > 150) {
              serverClockOffsetRef.current = nextOffset;
              setServerClockOffsetMs(nextOffset);
            }
          }
          if (typeof msg.weatherSeed === "number") {
            setWeatherSeed((prev) => (prev === msg.weatherSeed ? prev : msg.weatherSeed!));
          }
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
          const nextHostsDigest = JSON.stringify(msg.hosts);
          if (nextHostsDigest !== hostsDigestRef.current) {
            hostsDigestRef.current = nextHostsDigest;
            setHosts(msg.hosts);
          }
          const nextThreadsDigest = JSON.stringify(msg.threads);
          if (nextThreadsDigest !== threadsDigestRef.current) {
            threadsDigestRef.current = nextThreadsDigest;
            setThreads(msg.threads);
          }
          const nextAvailDigest = JSON.stringify(msg.availableThreads);
          if (nextAvailDigest !== availThreadsDigestRef.current) {
            availThreadsDigestRef.current = nextAvailDigest;
            setAvailableThreads(msg.availableThreads);
          }
          const nextFurnDigest = JSON.stringify(msg.furniture);
          if (nextFurnDigest !== furnitureDigestRef.current) {
            furnitureDigestRef.current = nextFurnDigest;
            setFurniture(msg.furniture);
          }
          if (msg.vakhter) {
            setVakhter(msg.vakhter);
          }
          if (msg.janitor) {
            janitorStateRef.current = msg.janitor;
          }
          return;
        }
        if (msg.type === "janitor_updated") {
          janitorStateRef.current = msg.janitor;
          return;
        }
        if (msg.type === "vakhter_state") {
          setVakhter(msg.state);
          return;
        }
        if (msg.type === "furniture_sync") {
          const nextFurnDigest = JSON.stringify(msg.furniture);
          if (nextFurnDigest !== furnitureDigestRef.current) {
            furnitureDigestRef.current = nextFurnDigest;
            setFurniture(msg.furniture);
          }
          return;
        }
        if (msg.type === "furniture_thrown") {
          setThrownFurnitureEvents((prev) => [
            ...prev.slice(-16),
            {
              id: msg.id,
              throwerId: msg.throwerId,
              throwerName: msg.throwerName,
              kind: msg.kind,
              fromX: msg.fromX,
              fromY: msg.fromY,
              toX: msg.toX,
              toY: msg.toY,
              hitAvatarId: msg.hitAvatarId,
              hitAvatarName: msg.hitAvatarName,
              stunDurationMs: msg.stunDurationMs,
              flightMs: msg.flightMs,
              timestamp: msg.timestamp,
            },
          ]);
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
              track: msg.track,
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
          if (Array.isArray(msg.browserTabs)) {
            setBrowserTabsByKey((prev) => {
              const prevJson = JSON.stringify(prev[key] ?? []);
              const nextJson = JSON.stringify(msg.browserTabs);
              return prevJson === nextJson ? prev : { ...prev, [key]: msg.browserTabs! };
            });
          }
          if (Array.isArray(msg.devices)) {
            setDevicesByKey((prev) => {
              const prevJson = JSON.stringify(prev[key] ?? []);
              const nextJson = JSON.stringify(msg.devices);
              return prevJson === nextJson ? prev : { ...prev, [key]: msg.devices! };
            });
          }
          if (msg.standSummary) {
            setStandSummaryByKey((prev) => {
              const curr = prev.get(key);
              if (
                curr &&
                curr.mediaCount === msg.standSummary!.mediaCount &&
                curr.browserTabCount === msg.standSummary!.browserTabCount &&
                curr.deviceCount === msg.standSummary!.deviceCount &&
                curr.stands.join(",") === msg.standSummary!.stands.join(",")
              ) {
                return prev;
              }
              const next = new Map(prev);
              next.set(key, msg.standSummary!);
              return next;
            });
          }
          setThreadStatusByKey((prev) =>
            prev[key] === msg.threadStatus ? prev : { ...prev, [key]: msg.threadStatus },
          );
          const nextCfg = msg.threadConfig ?? null;
          const cfgDigest = JSON.stringify(nextCfg);
          const pendingCfg = pendingThreadConfigRef.current.get(key);
          if (pendingCfg) {
            if (cfgDigest === pendingCfg.digest || Date.now() - pendingCfg.at >= 2500) {
              pendingThreadConfigRef.current.delete(key);
            }
          }
          if (!pendingThreadConfigRef.current.has(key) && threadConfigDigestRef.current.get(key) !== cfgDigest) {
            threadConfigDigestRef.current.set(key, cfgDigest);
            setThreadConfigByKey((prev) => ({ ...prev, [key]: nextCfg }));
          }
          setLoadingThreadKey((curr) => (curr === key ? null : curr));
          return;
        }
        if (msg.type === "composer_draft") {
          const incoming = msg.draft;
          const isEmpty =
            incoming.text.length === 0 &&
            incoming.tentativeVoice.length === 0 &&
            !incoming.recording;
          setSharedDraftsByKey((prev) => {
            if (isEmpty) {
              if (!(incoming.channelKey in prev)) return prev;
              const next = { ...prev };
              delete next[incoming.channelKey];
              sharedDraftsRef.current = next;
              return next;
            }
            const next = { ...prev, [incoming.channelKey]: incoming };
            sharedDraftsRef.current = next;
            return next;
          });
          if (incoming.channelKey === activeChannelKeyRef.current && !recordingRef.current) {
            setDraft(incoming.text);
            if (canWriteActiveZoneRef.current && draftStorageKeyRef.current) {
              if (incoming.text.length > 0) {
                localStorage.setItem(draftStorageKeyRef.current, incoming.text);
              } else {
                localStorage.removeItem(draftStorageKeyRef.current);
              }
            }
          }
          return;
        }
        if (msg.type === "voice_transcript") {
          if (ignoreVoiceTranscriptsRef.current) {
            if (msg.final || msg.error) {
              ignoreVoiceTranscriptsRef.current = false;
            }
            return;
          }
          if (msg.error) {
            showError(msg.error);
            autoSendVoiceOnFinalRef.current = false;
            recordingRef.current = false;
            setRecording(false);
            setTentativeVoice("");
            return;
          }
          if (msg.final) {
            const base = voiceBaseDraftRef.current.trim();
            const added = msg.committed.trim();
            const finalText =
              base.length > 0 && added.length > 0 ? `${base} ${added}` : base || added;
            const shouldAutoSend = autoSendVoiceOnFinalRef.current;
            autoSendVoiceOnFinalRef.current = false;
            setTentativeVoice("");
            recordingRef.current = false;
            setRecording(false);
            if (shouldAutoSend && finalText.length > 0) {
              const sent = handleSendMessageRef.current(finalText, "auto", [
                ...activeDraftAttachmentsRef.current,
              ]);
              if (sent) {
                setDraft("");
                handleChangeDraftAttachmentsRef.current([]);
                voiceBaseDraftRef.current = "";
              } else {
                setDraft(finalText);
              }
            } else {
              setDraft(finalText);
              if (canWriteActiveZoneRef.current && draftStorageKeyRef.current) {
                if (finalText.length > 0) {
                  localStorage.setItem(draftStorageKeyRef.current, finalText);
                } else {
                  localStorage.removeItem(draftStorageKeyRef.current);
                }
              }
            }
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
        if (msg.type === "mcp_oauth_ready") {
          setOauthAuthorizeUrl(msg.authorizeUrl);
          void getDiscordActivity().then((act) => {
            if (act) {
              void act.openExternalLink(msg.authorizeUrl).catch(() => {
                window.open(msg.authorizeUrl, "t3-office-oauth", "width=540,height=720");
              });
              return;
            }
            window.open(msg.authorizeUrl, "t3-office-oauth", "width=540,height=720");
          });
          return;
        }
        if (msg.type === "minigame_event") {
          const evId = matchEventSeqRef.current++;
          const ev: MiniGameMatchEvent = {
            id: evId,
            furnitureId: msg.furnitureId,
            kind: msg.kind,
            actorId: msg.actorId,
            actorName: msg.actorName,
            payload: msg.payload,
            timestamp: msg.timestamp,
          };
          const evType = typeof msg.payload.type === "string" ? msg.payload.type : "";
          if (evType === "pp_paddle" || evType === "pp_spectate") {
            for (const listener of realtimeMatchListenersRef.current) {
              listener(ev);
            }
            return;
          }
          setMatchEvents((prev) => [...prev.slice(-60), ev]);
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
    const raw = layout.zones.find((z) => z.id === selfActiveZoneId) ?? null;
    if (!raw || raw.kind !== "vakhter") return raw;
    const status: T3ThreadStatus | null =
      vakhter.phase === "thinking" || vakhter.phase === "listening" || vakhter.phase === "speaking"
        ? "running"
        : vakhter.phase === "error"
          ? "failed"
          : vakhter.connected
            ? "idle"
            : null;
    return {
      ...raw,
      hostId: vakhter.hostId,
      threadId: vakhter.threadId,
      targetThreadId: vakhter.threadId,
      subtitle: vakhter.connected
        ? vakhter.channelName ?? "Будка Вахтёра"
        : vakhter.enabled
          ? "Будка Вахтёра"
          : "Бот не настроен",
      status,
    };
  }, [layout, selfActiveZoneId, vakhter]);

  const isInVakhterZone = activeZone?.kind === "vakhter";
  const isInAgentZone =
    activeZone !== null &&
    (activeZone.kind === "main_desk" || activeZone.kind === "cubicle" || activeZone.kind === "vakhter");

  const activeThreadKey =
    isInAgentZone && activeZone.hostId && activeZone.targetThreadId
      ? `${activeZone.hostId}:${activeZone.targetThreadId}`
      : null;

  const activeChannelKey = isInVakhterZone ? "vakhter" : activeThreadKey;
  const draftStorageKey = `${STORAGE_DRAFT_PREFIX}${activeThreadKey ?? (isInVakhterZone ? "vakhter" : "hallway")}`;

  activeChannelKeyRef.current = activeChannelKey;
  draftStorageKeyRef.current = draftStorageKey;

  const flushPendingDraftSync = useCallback(() => {
    if (draftSyncTimerRef.current !== null) {
      window.clearTimeout(draftSyncTimerRef.current);
      draftSyncTimerRef.current = null;
    }
    const pending = pendingDraftSyncRef.current;
    if (!pending) return;
    pendingDraftSyncRef.current = null;
    clientRef.current?.send({
      type: "composer_draft",
      channelKey: pending.channelKey,
      text: pending.text,
      tentativeVoice: "",
      recording: false,
    });
  }, []);

  const syncDraftToServer = useCallback(
    (channelKey: string, text: string, immediate = false) => {
      pendingDraftSyncRef.current = { channelKey, text };
      if (immediate || text.length === 0) {
        flushPendingDraftSync();
        return;
      }
      if (draftSyncTimerRef.current !== null) return;
      draftSyncTimerRef.current = window.setTimeout(() => {
        flushPendingDraftSync();
      }, 45);
    },
    [flushPendingDraftSync],
  );

  useEffect(() => {
    return () => {
      if (draftSyncTimerRef.current !== null) {
        window.clearTimeout(draftSyncTimerRef.current);
        draftSyncTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    flushPendingDraftSync();
    const remote = activeChannelKey ? sharedDraftsRef.current[activeChannelKey] : undefined;
    if (remote && (remote.text.length > 0 || remote.recording)) {
      setDraft(remote.text);
      return;
    }
    const saved = localStorage.getItem(draftStorageKey) ?? "";
    setDraft(saved);
    if (saved.length > 0 && activeChannelKey && canWriteActiveZoneRef.current) {
      syncDraftToServer(activeChannelKey, saved, true);
    }
  }, [draftStorageKey, activeChannelKey, flushPendingDraftSync, syncDraftToServer]);

  const handleChangeDraft = useCallback(
    (next: string) => {
      setDraft(next);
      if (next.length > 0) {
        localStorage.setItem(draftStorageKey, next);
      } else {
        localStorage.removeItem(draftStorageKey);
      }
      const ch = activeChannelKeyRef.current;
      if (ch && canWriteActiveZoneRef.current) {
        syncDraftToServer(ch, next);
      }
    },
    [draftStorageKey, syncDraftToServer],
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
    soundEngine.playUserTypeSound(1);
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
    soundEngine.unlock();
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

  const handleMoveSelf = useCallback(
    (x: number, y: number, facing: Facing, elev?: number) => {
      clientRef.current?.send({ type: "move", x, y, facing, elev });
      setActiveMiniGame((curr) => {
        if (!curr) return null;
        const target = furniture.find((f) => f.id === curr.furnitureId);
        if (!target || Math.hypot(x - target.x, y - target.y) > 140) {
          return null;
        }
        return curr;
      });
    },
    [furniture],
  );

  const handleSitSelf = useCallback(
    (
      furnitureId: string | null,
      x: number,
      y: number,
      rotation: number | null,
      seatSlot: number | null = null,
    ) => {
      clientRef.current?.send({ type: "sit", furnitureId, seatSlot, x, y, rotation });
      if (furnitureId === null) {
        setActiveMiniGame(null);
      }
    },
    [],
  );

  const handleCancelMiniGame = useCallback(() => {
    setActiveMiniGame(null);
  }, []);

  const handleOpenJukeboxMenu = useCallback(
    (furnitureId: string, clientX: number, clientY: number) => {
      const clampedX = Math.max(12, Math.min(clientX, window.innerWidth - 344));
      const clampedY = Math.max(12, Math.min(clientY, window.innerHeight - 500));
      setJukeboxMenu({ furnitureId, x: clampedX, y: clampedY });
    },
    [],
  );

  const handleSelectJukeboxTrack = useCallback(
    (furnitureId: string, track: VinylTrackId | null) => {
      clientRef.current?.send({
        type: "interact_furniture",
        furnitureId,
        track,
      });
      setJukeboxMenu(null);
    },
    [],
  );

  const handleInteractFurniture = useCallback(
    (furnitureId: string) => {
      clientRef.current?.send({ type: "interact_furniture", furnitureId });
      const target = furnitureRef.current.find((f) => f.id === furnitureId);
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
          playerName: selfAv?.name ?? (identityRef.current?.displayName || nameInputRef.current || "You"),
          opponents,
        });
      }
    },
    [avatarStore],
  );

  const handleDrinkState = useCallback(
    (active: boolean, sipsLeft: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(sipsLeft)));
      clientRef.current?.send({ type: "drink_state", active, sipsLeft: clamped });
      if (clamped <= 0) {
        setHoldingDrinkBtn(false);
        setSelfDrinkLabel(null);
        const sid = selfIdRef.current;
        const selfAv = sid ? avatarStore.get(sid) : null;
        if (selfAv) {
          avatarStore.upsert({ ...selfAv, heldDrink: null, drinking: false });
        }
      } else {
        setSelfDrinkLabel((prev) => (prev ? { ...prev, sipsLeft: clamped } : prev));
      }
    },
    [avatarStore],
  );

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
    const h = layoutRef.current.hallwayRect;
    setWalkTarget({
      x: Math.round(h.x + Math.min(220, h.w / 2)),
      y: Math.round(h.y + h.h / 2),
    });
  }, []);

  const handleSmokeState = useCallback((inhaling: boolean, intensity?: number) => {
    clientRef.current?.send({ type: "smoke_state", inhaling, intensity });
  }, []);

  const handlePickupFurniture = useCallback((furnitureId: string) => {
    clientRef.current?.send({ type: "pickup_furniture", furnitureId });
  }, []);

  const handleThrowFurniture = useCallback((targetX: number, targetY: number) => {
    clientRef.current?.send({
      type: "throw_furniture",
      targetX: Math.round(targetX),
      targetY: Math.round(targetY),
    });
  }, []);

  const handlePickupAgent = useCallback((zoneId: string) => {
    clientRef.current?.send({ type: "pickup_agent", zoneId });
  }, []);

  const handleThrowAgent = useCallback((targetX: number, targetY: number) => {
    clientRef.current?.send({
      type: "throw_agent",
      targetX: Math.round(targetX),
      targetY: Math.round(targetY),
    });
  }, []);

  const handleOpenSprayMenu = useCallback((_furnitureId: string, clientX: number, clientY: number) => {
    setJukeboxMenu(null);
    setRideMenu(null);
    setSprayMenu({
      x: Math.min(window.innerWidth - 250, Math.max(12, clientX)),
      y: Math.min(window.innerHeight - 280, Math.max(12, clientY)),
    });
  }, []);

  const handleOpenRideMenu = useCallback((_furnitureId: string, clientX: number, clientY: number) => {
    setJukeboxMenu(null);
    setSprayMenu(null);
    setRideMenu({
      x: Math.min(window.innerWidth - 240, Math.max(12, clientX)),
      y: Math.min(window.innerHeight - 240, Math.max(12, clientY)),
    });
  }, []);

  const handleEquipSpray = useCallback((color: string | null) => {
    setSprayMenu(null);
    clientRef.current?.send({ type: "equip_spray", color });
  }, []);

  const handleClearGraffiti = useCallback(() => {
    setSprayMenu(null);
    clientRef.current?.send({ type: "clear_graffiti" });
  }, []);

  const handlePaintGraffiti = useCallback(
    (payload: {
      readonly strokeId: string;
      readonly color: string;
      readonly surface: GraffitiSurface;
      readonly nx: number;
      readonly ny: number;
      readonly nz: number;
      readonly points: readonly GraffitiPoint[];
    }) => {
      clientRef.current?.send({
        type: "paint_graffiti",
        strokeId: payload.strokeId,
        color: payload.color,
        surface: payload.surface,
        nx: payload.nx,
        ny: payload.ny,
        nz: payload.nz,
        points: [...payload.points],
      });
    },
    [],
  );

  const handleEquipVehicle = useCallback((vehicle: VehicleKind | null) => {
    setRideMenu(null);
    if (vehicle) {
      lastVehicleRef.current = vehicle;
      try {
        localStorage.setItem("t3-office:last-vehicle", vehicle);
      } catch {
        void 0;
      }
    }
    clientRef.current?.send({ type: "equip_vehicle", vehicle });
  }, []);

  const handleEquipMop = useCallback((active: boolean) => {
    clientRef.current?.send({ type: "equip_mop", active });
  }, []);

  const handleMopScrub = useCallback((x: number, y: number, radius?: number) => {
    clientRef.current?.send({ type: "mop_scrub", x, y, radius });
  }, []);

  const handlePerformTrick = useCallback(() => {
    clientRef.current?.send({ type: "perform_trick" });
  }, []);

  const handleVehicleCrash = useCallback(() => {
    clientRef.current?.send({ type: "vehicle_crash" });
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

  const handleReadAloud = useCallback(
    (hostId: string, text: string) => {
      const host = hosts.find((h) => h.id === hostId);
      if (host?.ttsAvailable) {
        clientRef.current?.send({ type: "request_tts", hostId, text });
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        showError("Speech playback is not supported in this browser.");
        return;
      }
      const synth = window.speechSynthesis;
      if (synth.speaking) {
        synth.cancel();
        return;
      }
      const cleaned = text
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/[*_~#>]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length === 0) return;
      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 1200));
      utter.lang = /[а-яёА-ЯЁ]/.test(cleaned) ? "ru-RU" : "en-US";
      utter.rate = 1.04;
      synth.cancel();
      synth.speak(utter);
    },
    [hosts, showError],
  );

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

  const handleToggleHost = useCallback((hostId: string, enabled: boolean) => {
    clientRef.current?.send({
      type: "toggle_host",
      hostId,
      enabled,
    });
  }, []);

  const handleToggleOwnT3 = useCallback(() => {
    if (ownedHosts.length === 0) {
      setShowHostModal(true);
      return;
    }
    const anyEnabled = ownedHosts.some((h) => h.enabled);
    if (t3Online || anyEnabled) {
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
    for (const host of ownedHosts) {
      clientRef.current?.send({
        type: "toggle_host",
        hostId: host.id,
        enabled: true,
      });
    }
  }, [ownedHosts, t3Online]);

  useEffect(() => {
    if (!joined) return;
    const onGlobalVakhterKey = (e: KeyboardEvent) => {
      if (!shouldIgnoreGlobalVakhterShortcut(e, false)) {
        e.preventDefault();
        soundEngine.unlock();
        clientRef.current?.send({ type: "vakhter_toggle" });
        return;
      }
      if (
        e.code === "KeyX" &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isEditableKeyboardEvent(e)
      ) {
        const current = selfVehicleRef.current;
        if (current) {
          e.preventDefault();
          handleEquipVehicle(null);
        } else if (lastVehicleRef.current) {
          e.preventDefault();
          handleEquipVehicle(lastVehicleRef.current);
        }
      }
    };
    window.addEventListener("keydown", onGlobalVakhterKey, true);
    return () => window.removeEventListener("keydown", onGlobalVakhterKey, true);
  }, [joined, soundEngine, handleEquipVehicle]);

  const handleToggleMute = useCallback(() => {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    if (!next) {
      soundEngine.unlock();
    }
    setMuted(next);
  }, [soundEngine]);

  const handleChangeMixerVolume = useCallback(
    (key: keyof AudioMixerVolumes, value: number) => {
      soundEngine.unlock();
      if (soundEngine.isMuted() && value > 0) {
        soundEngine.setMuted(false);
        setMuted(false);
      }
      const next = soundEngine.setMixerVolumes({ [key]: value });
      setMixerVolumes(next);
    },
    [soundEngine],
  );

  useEffect(() => {
    if (!showAudioMixer && !sprayMenu && !rideMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (showAudioMixer && audioMixerRef.current && !audioMixerRef.current.contains(target)) {
        setShowAudioMixer(false);
      }
      if (sprayMenu && sprayPopoverRef.current && !sprayPopoverRef.current.contains(target)) {
        setSprayMenu(null);
      }
      if (rideMenu && ridePopoverRef.current && !ridePopoverRef.current.contains(target)) {
        setRideMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAudioMixer(false);
        setSprayMenu(null);
        setRideMenu(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [showAudioMixer, sprayMenu, rideMenu]);

  const selectedQuickHost = useMemo(() => {
    const connectedHosts = hosts.filter((h) => h.enabled && h.connected && isOwnedHost(h));
    return connectedHosts.find((h) => h.id === quickHostId) ?? connectedHosts[0] ?? null;
  }, [hosts, quickHostId, isOwnedHost]);

  useEffect(() => {
    if (!selectedQuickHost || selectedQuickHost.providers.length === 0) return;
    if (
      quickModelSelection &&
      selectionMatchesProviders(quickModelSelection, selectedQuickHost.providers)
    ) {
      return;
    }
    const fallback = getDefaultModelSelection(selectedQuickHost.providers);
    if (fallback) {
      setQuickModelSelection(fallback);
      localStorage.setItem(STORAGE_MODEL_SELECTION_KEY, JSON.stringify(fallback));
    }
  }, [selectedQuickHost, quickModelSelection]);

  const handleChangeQuickModelSelection = useCallback(
    (next: T3ModelSelection) => {
      setQuickModelSelection(next);
      localStorage.setItem(STORAGE_MODEL_SELECTION_KEY, JSON.stringify(next));
      if (selectedQuickHost && next.instanceId) {
        const prov = selectedQuickHost.providers.find(
          (p) => p.providerInstanceId === next.instanceId,
        );
        if (
          prov?.runtimeModes &&
          prov.runtimeModes.length > 0 &&
          !prov.runtimeModes.includes(quickRuntimeMode)
        ) {
          const nextMode = prov.runtimeModes.includes("full-access")
            ? "full-access"
            : prov.runtimeModes[0]!;
          setQuickRuntimeMode(nextMode);
          localStorage.setItem(STORAGE_RUNTIME_MODE_KEY, nextMode);
        }
      }
    },
    [selectedQuickHost, quickRuntimeMode],
  );

  const handleChangeQuickRuntimeMode = useCallback((next: T3RuntimeMode) => {
    setQuickRuntimeMode(next);
    localStorage.setItem(STORAGE_RUNTIME_MODE_KEY, next);
  }, []);

  const handleChangeQuickInteractionMode = useCallback((next: T3InteractionMode) => {
    setQuickInteractionMode(next);
    localStorage.setItem(STORAGE_INTERACTION_MODE_KEY, next);
  }, []);

  const hostColorById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hosts) {
      map.set(h.id, colorForUser(h.ownerName));
    }
    return map;
  }, [hosts]);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const handleToggleVoice = useCallback((autoSendOnStop = false) => {
    soundEngine.unlock();
    if (recordingRef.current) {
      autoSendVoiceOnFinalRef.current = autoSendOnStop;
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

    ignoreVoiceTranscriptsRef.current = false;
    autoSendVoiceOnFinalRef.current = false;
    recordingRef.current = true;
    setRecording(true);
    voiceBaseDraftRef.current = draftRef.current;
    setTentativeVoice("");

    if (activeChannelKeyRef.current && canWriteActiveZoneRef.current) {
      if (draftSyncTimerRef.current !== null) {
        window.clearTimeout(draftSyncTimerRef.current);
        draftSyncTimerRef.current = null;
      }
      pendingDraftSyncRef.current = null;
      clientRef.current?.send({
        type: "composer_draft",
        channelKey: activeChannelKeyRef.current,
        text: draftRef.current,
        tentativeVoice: "",
        recording: true,
      });
    }

    const useDiscordVoice = isDiscordActivity() || identity?.voiceSource === "discord";
    clientRef.current?.send({
      type: "voice_start",
      zoneId: activeZone?.id ?? null,
      hostId,
      source: useDiscordVoice ? "discord" : "browser",
    });

    if (useDiscordVoice) {
      return;
    }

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
        const isNotAllowed =
          err instanceof DOMException
            ? err.name === "NotAllowedError"
            : err instanceof Error && /not allowed|permission/i.test(err.message);
        showError(
          isNotAllowed
            ? "Доступ к микрофону заблокирован браузером — разреши микрофон для сайта или диктуй через Discord Activity с Вахтёром."
            : err instanceof Error
              ? err.message
              : "Microphone access denied",
        );
      });
  }, [activeZone, selectedQuickHost, hosts, identity?.voiceSource, showError, soundEngine, stopSpeakingState, syncExpressingState]);

  const stopVoiceForSend = useCallback(
    (client: RoomClient) => {
      autoSendVoiceOnFinalRef.current = false;
      if (recordingRef.current || micRef.current) {
        ignoreVoiceTranscriptsRef.current = true;
        recordingRef.current = false;
        setRecording(false);
        stopSpeakingState();
        micRef.current?.stop();
        micRef.current = null;
        client.send({ type: "voice_stop" });
      }
      voiceBaseDraftRef.current = "";
      setTentativeVoice("");
    },
    [stopSpeakingState],
  );

  const handleSendMessage = useCallback(
    (text: string, mode: T3SendMode, attachments: UploadAttachmentInput[]): boolean => {
      stopTypingState();
      const client = clientRef.current;
      if (!client) {
        showError("Not connected to T3 Office server.");
        return false;
      }

      if (isInVakhterZone) {
        const ok = client.send({
          type: "send_vakhter_message",
          text,
        });
        if (!ok) {
          showError("Connection lost — message kept in draft. Retry in a second.");
          return false;
        }
        stopVoiceForSend(client);
        lastSentDraftRef.current = { text, sentAt: Date.now() };
        localStorage.removeItem(draftStorageKey);
        return true;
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
        stopVoiceForSend(client);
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
        modelSelection: quickModelSelection ?? undefined,
        runtimeMode: quickRuntimeMode,
        interactionMode: quickInteractionMode,
      });
      if (!ok) {
        showError("Connection lost — message kept in draft. Retry in a second.");
        return false;
      }
      stopVoiceForSend(client);
      lastSentDraftRef.current = { text, sentAt: Date.now() };
      localStorage.removeItem(draftStorageKey);
      return true;
    },
    [
      stopTypingState,
      stopVoiceForSend,
      isInVakhterZone,
      isInAgentZone,
      activeZone,
      selectedQuickHost,
      quickProjectId,
      quickWorktree,
      quickModelSelection,
      quickRuntimeMode,
      quickInteractionMode,
      draftStorageKey,
      showError,
    ],
  );
  handleSendMessageRef.current = handleSendMessage;
  activeDraftAttachmentsRef.current = activeDraftAttachments;
  handleChangeDraftAttachmentsRef.current = handleChangeDraftAttachments;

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
    if (ownedHostIds.has(activeRoom.hostId)) return true;
    if (activeRoom.ownerUserId) {
      if (activeRoom.ownerUserId === selfId) return true;
      if (hasIdMatchedHost) return false;
    }
    const myName = (identity?.displayName || nameInput).trim().toLowerCase();
    return myName.length > 0 && activeRoom.ownerName.trim().toLowerCase() === myName;
  }, [activeRoom, ownedHostIds, selfId, hasIdMatchedHost, identity, nameInput]);

  const activeRoomUnlocked = activeRoom?.unlocked ?? false;
  const activeRoomOffline = activeRoom ? !activeRoom.hostEnabled : false;
  const canWriteActiveZone = isInVakhterZone
    ? hosts.some((h) => h.enabled && h.connected)
    : !isInAgentZone || (!activeRoomOffline && (isActiveRoomOwner || activeRoomUnlocked));
  canWriteActiveZoneRef.current = canWriteActiveZone;

  const activeSharedDraft = activeChannelKey ? (sharedDraftsByKey[activeChannelKey] ?? null) : null;
  const activeComposerDisabled = isInVakhterZone
    ? !canWriteActiveZone
    : !activeZone?.hostId || !activeZone.targetThreadId || !canWriteActiveZone;
  const activeComposerLockedReason = !canWriteActiveZone
    ? activeRoomOffline
      ? `${activeRoom?.ownerName || "Owner"}'s T3 is turned off`
      : isInVakhterZone
        ? "No connected T3 host available"
        : `Locked by ${activeRoom?.ownerName || "owner"} — view only`
    : null;
  const remoteIsRecordingActive = Boolean(activeSharedDraft?.recording && !recording);
  const displayedAgentDraft = activeComposerDisabled
    ? (activeSharedDraft?.text ?? "")
    : remoteIsRecordingActive
      ? (activeSharedDraft?.text ?? draft)
      : draft;
  const displayedAgentTentativeVoice = activeComposerDisabled
    ? (activeSharedDraft?.tentativeVoice ?? "")
    : recording
      ? tentativeVoice
      : (activeSharedDraft?.tentativeVoice ?? "");
  const displayedAgentRecording = activeComposerDisabled
    ? Boolean(activeSharedDraft?.recording)
    : recording || Boolean(activeSharedDraft?.recording);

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
      let latestW = startW;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (ev: PointerEvent) => {
        latestW = Math.max(340, Math.min(820, Math.round(startW + (startX - ev.clientX))));
        setDrawerWidth(latestW);
      };
      const finish = (ev?: PointerEvent) => {
        const finalW = ev
          ? Math.max(340, Math.min(820, Math.round(startW + (startX - ev.clientX))))
          : latestW;
        localStorage.setItem(STORAGE_DRAWER_WIDTH_KEY, String(finalW));
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("blur", onCancel);
      };
      const onCancel = () => finish();
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("blur", onCancel);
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
    : (activeZone?.status ?? null);
  const activeZoneHost = useMemo(
    () => (activeZone?.hostId ? (hosts.find((h) => h.id === activeZone.hostId) ?? null) : null),
    [hosts, activeZone?.hostId],
  );
  const activeThreadSummary = useMemo(() => {
    if (!activeZone?.hostId || !activeZone.targetThreadId) return null;
    return (
      threads.find((t) => t.hostId === activeZone.hostId && t.id === activeZone.targetThreadId) ??
      availableThreads.find(
        (t) => t.hostId === activeZone.hostId && t.id === activeZone.targetThreadId,
      ) ??
      null
    );
  }, [threads, availableThreads, activeZone?.hostId, activeZone?.targetThreadId]);
  const activeThreadConfig = activeThreadKey ? (threadConfigByKey[activeThreadKey] ?? null) : null;
  const activeThreadModelSelection = useMemo<T3ModelSelection | null>(() => {
    if (activeThreadConfig?.modelSelection) {
      return activeThreadConfig.modelSelection;
    }
    if (activeThreadSummary?.model) {
      return {
        provider: activeThreadSummary.provider ?? activeZone?.provider ?? undefined,
        model: activeThreadSummary.model,
      };
    }
    return null;
  }, [activeThreadConfig, activeThreadSummary, activeZone?.provider]);
  const activeThreadRuntimeMode: T3RuntimeMode =
    activeThreadConfig?.runtimeMode ?? activeThreadSummary?.runtimeMode ?? "full-access";
  const activeThreadInteractionMode: T3InteractionMode =
    activeThreadConfig?.interactionMode ?? activeThreadSummary?.interactionMode ?? "default";

  const handleConfigureActiveThread = useCallback(
    (modelSelection: T3ModelSelection) => {
      if (!activeZone?.hostId || !activeZone.targetThreadId) return;
      const hostId = activeZone.hostId;
      const threadId = activeZone.targetThreadId;
      const key = `${hostId}:${threadId}`;
      const nextConfig: T3ThreadConfig = {
        modelSelection,
        runtimeMode: activeThreadRuntimeMode,
        interactionMode: activeThreadInteractionMode,
      };
      const digest = JSON.stringify(nextConfig);
      threadConfigDigestRef.current.set(key, digest);
      pendingThreadConfigRef.current.set(key, { digest, at: Date.now() });
      setThreadConfigByKey((prev) => ({ ...prev, [key]: nextConfig }));
      const ok = clientRef.current?.send({
        type: "configure_thread",
        hostId,
        threadId,
        modelSelection,
      });
      if (!ok) {
        showError("Connection lost — could not update thread model.");
      }
    },
    [
      activeZone?.hostId,
      activeZone?.targetThreadId,
      activeThreadRuntimeMode,
      activeThreadInteractionMode,
      showError,
    ],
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

  const activeComposerLiveAuthor =
    activeSharedDraft &&
    activeSharedDraft.authorName &&
    (activeSharedDraft.text.length > 0 ||
      activeSharedDraft.tentativeVoice.length > 0 ||
      activeSharedDraft.recording) &&
    (activeComposerDisabled || activeSharedDraft.authorId !== selfId)
      ? {
          name: activeSharedDraft.authorName,
          color:
            userColorByName.get(activeSharedDraft.authorName.toLowerCase()) ??
            colorForUser(activeSharedDraft.authorName),
          recording: activeSharedDraft.recording,
        }
      : null;

  const handleSelectStand = useCallback(
    (hit: AgentStandHitData) => {
      if (hit.kind === "media") return;
      const zone = layout.zones.find((z) => z.id === hit.zoneId);
      setActiveStand({
        zoneId: hit.zoneId,
        hostId: hit.hostId,
        threadId: hit.threadId,
        kind: hit.kind,
        agentTitle: zone?.label ?? "Agent",
        agentSubtitle: zone?.subtitle ?? null,
      });
      clientRef.current?.send({
        type: "request_thread_messages",
        hostId: hit.hostId,
        threadId: hit.threadId,
      });
    },
    [layout.zones],
  );

  const handleOpenMediaLightbox = useCallback(
    (items: readonly StandMediaItem[], index: number) => {
      if (items.length === 0) return;
      setMediaLightbox({ items, index: Math.max(0, Math.min(items.length - 1, index)) });
    },
    [],
  );

  const mediaItemsByKey = useMemo(() => {
    const out = new Map<string, readonly StandMediaItem[]>();
    const keys = new Set<string>([
      ...Object.keys(messagesByKey),
      ...Object.keys(activityByKey),
    ]);
    for (const key of keys) {
      const sep = key.indexOf(":");
      if (sep <= 0) continue;
      const hostId = key.slice(0, sep);
      const threadId = key.slice(sep + 1);
      const msgs = messagesByKey[key] ?? [];
      const acts = activityByKey[key] ?? [];
      const items = collectAgentMediaItems(msgs, acts, hostId, threadId).filter(
        (it): it is typeof it & { readonly kind: StandMediaItem["kind"] } => it.kind !== "file",
      );
      if (items.length > 0) {
        out.set(key, items);
      }
    }
    return out;
  }, [messagesByKey, activityByKey]);

  useEffect(() => {
    if (!joined) return;
    for (const zone of layout.zones) {
      if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
      if (!zone.hostId || !zone.threadId) continue;
      const targetThreadId = zone.targetThreadId ?? zone.threadId;
      const key = `${zone.hostId}:${targetThreadId}`;
      const summaryCount = standSummaryByKey.get(key)?.mediaCount;
      let threadCount = 0;
      if (summaryCount !== undefined) {
        threadCount = summaryCount;
      } else {
        const parent = threads.find((t) => t.hostId === zone.hostId && t.id === zone.threadId);
        if (zone.kind === "cubicle" && zone.subagentId) {
          threadCount =
            parent?.subagents.find((s) => s.id === zone.subagentId)?.mediaCount ?? 0;
        } else {
          threadCount = parent?.mediaCount ?? 0;
        }
      }
      if (threadCount <= 0) continue;
      const prevFetched = mediaFetchedCountRef.current.get(key) ?? -1;
      if (prevFetched < threadCount) {
        mediaFetchedCountRef.current.set(key, threadCount);
        clientRef.current?.send({
          type: "request_thread_messages",
          hostId: zone.hostId,
          threadId: targetThreadId,
        });
      }
    }
  }, [joined, layout.zones, threads, standSummaryByKey]);

  const handleCloseStand = useCallback(() => {
    setActiveStand(null);
  }, []);

  const handleSelectStandKind = useCallback((kind: AgentStandKind) => {
    setActiveStand((prev) => (prev ? { ...prev, kind } : null));
  }, []);

  const handleRefreshStand = useCallback(() => {
    if (!activeStand) return;
    clientRef.current?.send({
      type: "request_thread_messages",
      hostId: activeStand.hostId,
      threadId: activeStand.threadId,
    });
  }, [activeStand]);

  useEffect(() => {
    if (!activeStand || !joined) return;
    const exists = threads.some(
      (t) =>
        t.hostId === activeStand.hostId &&
        (t.id === activeStand.threadId ||
          t.subagents.some((s) => s.id === activeStand.threadId)),
    );
    if (!exists) {
      setActiveStand(null);
      return;
    }
    const timer = window.setInterval(() => {
      clientRef.current?.send({
        type: "request_thread_messages",
        hostId: activeStand.hostId,
        threadId: activeStand.threadId,
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeStand, joined, threads]);

  const focusedStand = useMemo(
    () => (activeStand ? { zoneId: activeStand.zoneId, kind: activeStand.kind } : null),
    [activeStand],
  );

  const activeStandKey = activeStand ? `${activeStand.hostId}:${activeStand.threadId}` : null;
  const activeStandAvailableKinds = useMemo((): readonly AgentStandKind[] => {
    if (!activeStand || !activeStandKey) return [];
    const summary = standSummaryByKey.get(activeStandKey);
    if (summary && summary.stands.length > 0) {
      return summary.stands.includes(activeStand.kind)
        ? summary.stands
        : [...summary.stands, activeStand.kind];
    }
    const thread = threads.find(
      (t) => t.hostId === activeStand.hostId && t.id === activeStand.threadId,
    );
    const derived = computeStandKinds({
      mediaCount: thread?.mediaCount ?? 0,
      browserTabCount: Math.max(
        thread?.browserTabCount ?? 0,
        browserTabsByKey[activeStandKey]?.length ?? 0,
      ),
      deviceCount: Math.max(thread?.deviceCount ?? 0, devicesByKey[activeStandKey]?.length ?? 0),
    });
    return derived.includes(activeStand.kind) ? derived : [...derived, activeStand.kind];
  }, [activeStand, activeStandKey, standSummaryByKey, threads, browserTabsByKey, devicesByKey]);

  const handleSendMatchEvent = useCallback(
    (
      furnitureId: string,
      kind: ActiveMiniGame["kind"],
      payload: Record<string, unknown>,
    ) => {
      clientRef.current?.send({
        type: "minigame_event",
        furnitureId,
        kind,
        payload,
      });
    },
    [],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; ok?: boolean } | null;
      if (data?.type === "t3_oauth_result" && data.ok) {
        setOauthAuthorizeUrl(null);
        setShowHostModal(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const ownedConnectedHosts = useMemo(
    () => ownedHosts.filter((h) => h.enabled && h.connected),
    [ownedHosts],
  );

  return (
    <div className="app-shell">
      <div
        className="workspace"
        style={{ "--drawer-w": `${drawerWidth}px` } as CSSProperties}
      >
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
            thrownFurnitureEvents={thrownFurnitureEvents}
            thrownAgentEvents={thrownAgentEvents}
            vehicleTrickEvents={vehicleTrickEvents}
            mopScrubEvents={mopScrubEvents}
            graffitiStrokes={graffitiStrokes}
            buildMode={buildMode}
            buildTool={buildTool}
            sidebarWidth={0}
            serverClockOffsetMs={serverClockOffsetMs}
            weatherSeed={weatherSeed}
            onPlaceFurniture={handlePlaceFurniture}
            onRemoveFurniture={handleRemoveFurniture}
            onInteractFurniture={handleInteractFurniture}
            onOpenJukeboxMenu={handleOpenJukeboxMenu}
            onOpenSprayMenu={handleOpenSprayMenu}
            onOpenRideMenu={handleOpenRideMenu}
            onClearWalkTarget={handleClearWalkTarget}
            onMoveSelf={handleMoveSelf}
            onSitSelf={handleSitSelf}
            onSmokeState={handleSmokeState}
            onPickupFurniture={handlePickupFurniture}
            onThrowFurniture={handleThrowFurniture}
            onPickupAgent={handlePickupAgent}
            onThrowAgent={handleThrowAgent}
            onPaintGraffiti={handlePaintGraffiti}
            onMopScrub={handleMopScrub}
            onPerformTrick={handlePerformTrick}
            onVehicleCrash={handleVehicleCrash}
            onDrinkState={handleDrinkState}
            externalDrinking={holdingDrinkBtn}
            onCancelMiniGame={handleCancelMiniGame}
            onEnterConnectTile={handleEnterConnectTile}
            onSceneReady={handleSceneReady}
            threads={threads}
            standSummaryByKey={standSummaryByKey}
            mediaItemsByKey={mediaItemsByKey}
            focusedStand={focusedStand}
            onSelectStand={handleSelectStand}
            onOpenMediaLightbox={handleOpenMediaLightbox}
            vakhter={vakhter}
            janitorRef={janitorStateRef}
            bubbleAnchorElsRef={bubbleAnchorElsRef}
            onSelectVakhter={() => {
              const boothZone = layout.zones.find((z) => z.kind === "vakhter");
              if (boothZone) {
                setWalkTarget({
                  x: Math.round(boothZone.rect.x + boothZone.rect.w / 2),
                  y: Math.round(boothZone.rect.y + boothZone.rect.h - 14),
                });
              }
              if (vakhter.hostId && vakhter.threadId) {
                clientRef.current?.send({
                  type: "request_thread_messages",
                  hostId: vakhter.hostId,
                  threadId: vakhter.threadId,
                });
              }
            }}
          />

          <WorldBubblesOverlay
            bubbleAnchorElsRef={bubbleAnchorElsRef}
            avatars={Array.from(avatarStore.values())}
            selfId={selfId}
            activeZone={activeZone}
            activeRoom={activeRoom}
            activeMessages={activeMessages}
            activeActivity={activeActivity}
            activeThreadStatus={activeThreadStatus}
            loadingActiveMessages={activeThreadKey !== null && loadingThreadKey === activeThreadKey}
            isActiveRoomOwner={!isInVakhterZone && isActiveRoomOwner}
            activeRoomUnlocked={isInVakhterZone || activeRoomUnlocked}
            activeRoomOffline={!isInVakhterZone && activeRoomOffline}
            canSendSelf={isInAgentZone && !activeComposerDisabled}
            selfDraftText={isInAgentZone ? displayedAgentDraft : draft}
            selfTentativeVoice={isInAgentZone ? displayedAgentTentativeVoice : tentativeVoice}
            selfRecording={isInAgentZone ? displayedAgentRecording : recording}
            draftsByChannel={new Map(Object.entries(sharedDraftsByKey))}
            onSendSelf={() => {
              const combinedText = [
                isInAgentZone ? displayedAgentDraft : draft,
                isInAgentZone ? displayedAgentTentativeVoice : tentativeVoice,
              ]
                .map((s) => s.trim())
                .filter(Boolean)
                .join(" ");
              if (combinedText.length > 0) {
                handleSendMessage(
                  combinedText,
                  "auto",
                  activeComposerDisabled ? [] : [...activeDraftAttachments],
                );
              }
            }}
            onToggleVoice={handleToggleVoice}
            onExpandChat={() => setExpandedChatOpen(true)}
            onToggleRoomLock={
              activeRoom
                ? () => handleToggleRoomLock(activeRoom.hostId, activeRoom.threadId, !activeRoomUnlocked)
                : undefined
            }
            onSettleRoom={
              activeRoom
                ? () => handleSettleRoom(activeRoom.hostId, activeRoom.threadId)
                : undefined
            }
            expandedChatOpen={expandedChatOpen}
          />

          <div className="floating-hud">
            <button
              type="button"
              className="hud-segment"
              onClick={handleTeleportHallway}
              title="Teleport to Hallway"
            >
              <Home size={18} />
              <span>Hallway</span>
            </button>

            <div className="hud-anchor" ref={threadPopoverRef}>
              <button
                type="button"
                className={`hud-segment ${showAddThreadMenu ? "is-active" : ""}`}
                onClick={() => setShowAddThreadMenu((v) => !v)}
              >
                <Layers size={18} />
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
                    <Search size={17} style={{ color: "var(--text-subtle)", flexShrink: 0 }} />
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
                            <Check size={17} style={{ color: "#d4d7df", flexShrink: 0 }} />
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
              <Armchair size={18} />
              <span>Build</span>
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

            <div className="hud-dropdown-wrap" ref={audioMixerRef}>
              <button
                type="button"
                className={`hud-segment is-icon-only ${showAudioMixer ? "is-active" : ""}`}
                onClick={() => setShowAudioMixer((v) => !v)}
                title="Sound mixer"
                aria-label="Sound mixer"
                aria-expanded={showAudioMixer}
              >
                {muted || mixerVolumes.master <= 0.001 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>

              {showAudioMixer && (
                <div
                  className="audio-mixer-popover"
                  role="dialog"
                  aria-label="Sound volume mixer"
                  onWheel={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="audio-mixer-head">
                    <span className="audio-mixer-title">Audio</span>
                    <button
                      type="button"
                      className={`audio-mixer-mute-btn ${muted ? "is-muted" : ""}`}
                      onClick={handleToggleMute}
                      title={muted ? "Unmute all" : "Mute all"}
                    >
                      {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  </div>
                  <div className="audio-mixer-rows">
                    {(
                      [
                        { key: "master", label: "Master", icon: <Volume2 size={16} />, val: mixerVolumes.master },
                        { key: "weather", label: "Rain", icon: <CloudRain size={16} />, val: mixerVolumes.weather },
                        { key: "music", label: "Vinyl", icon: <Disc3 size={16} />, val: mixerVolumes.music },
                        { key: "sfx", label: "Effects", icon: <Sparkles size={16} />, val: mixerVolumes.sfx },
                      ] as const
                    ).map((ch) => (
                      <label key={ch.key} className="audio-mixer-row">
                        <span className="audio-mixer-icon">{ch.icon}</span>
                        <span className="audio-mixer-name">{ch.label}</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(ch.val * 100)}
                          style={{ "--fill": `${Math.round(ch.val * 100)}%` } as CSSProperties}
                          onChange={(e) => handleChangeMixerVolume(ch.key, Number(e.target.value) / 100)}
                        />
                        <span className="audio-mixer-pct">{Math.round(ch.val * 100)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {jukeboxMenu && (() => {
            const jukeboxItem = furniture.find((f) => f.id === jukeboxMenu.furnitureId);
            if (!jukeboxItem) return null;
            const isPlaying = jukeboxItem.lit ?? true;
            const currentTrack = jukeboxItem.track ?? DEFAULT_VINYL_TRACK_ID;
            return (
              <div
                ref={jukeboxPopoverRef}
                className="jukebox-popover"
                style={{ left: jukeboxMenu.x, top: jukeboxMenu.y }}
                role="menu"
                aria-label="Vinyl track picker"
              >
                <div className="jukebox-popover-head">
                  <span className="jukebox-popover-title">
                    <Disc3 size={19} className={isPlaying ? "spin" : ""} />
                    <span>Vinyl</span>
                  </span>
                  {isPlaying && (
                    <button
                      type="button"
                      className="jukebox-stop-btn"
                      onClick={() => handleSelectJukeboxTrack(jukeboxMenu.furnitureId, null)}
                    >
                      <Pause size={15} />
                      <span>Pause</span>
                    </button>
                  )}
                </div>
                <div className="jukebox-track-list">
                  {VINYL_TRACKS.map((track) => {
                    const active = isPlaying && currentTrack === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={`jukebox-track-row ${active ? "is-active" : ""}`}
                        onClick={() => handleSelectJukeboxTrack(jukeboxMenu.furnitureId, track.id)}
                      >
                        {track.id === "new_year" ? (
                          <Snowflake size={17} style={{ color: active ? "#fde047" : "#7dd3fc", flexShrink: 0 }} />
                        ) : (
                          <Music size={17} style={{ color: active ? "#fde047" : "var(--text-subtle)", flexShrink: 0 }} />
                        )}
                        <span className="jukebox-track-info">
                          <span className="jukebox-track-name">{track.title}</span>
                          <span className="jukebox-track-vibe">{track.vibe}</span>
                        </span>
                        {active && <Check size={17} style={{ color: "#fde047", flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {sprayMenu && (
            <div
              ref={sprayPopoverRef}
              className="jukebox-popover spray-popover"
              style={{ left: sprayMenu.x, top: sprayMenu.y }}
              role="menu"
              aria-label="Spray paint color picker"
            >
              <div className="jukebox-popover-head">
                <span className="jukebox-popover-title">
                  <Paintbrush size={18} />
                  <span>Spray Paint</span>
                </span>
                {selfSprayColor && (
                  <button
                    type="button"
                    className="jukebox-stop-btn"
                    onClick={() => handleEquipSpray(null)}
                  >
                    <X size={14} />
                    <span>Put away</span>
                  </button>
                )}
              </div>
              <div className="spray-color-grid">
                {SPRAY_PAINT_COLORS.map((c) => {
                  const active = selfSprayColor?.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`spray-color-btn ${active ? "is-active" : ""}`}
                      onClick={() => handleEquipSpray(c.hex)}
                    >
                      <span className="spray-swatch" style={{ background: c.hex }} />
                      <span>{c.name}</span>
                      {active && <Check size={15} style={{ marginLeft: "auto" }} />}
                    </button>
                  );
                })}
              </div>
              {graffitiStrokes.length > 0 && (
                <button
                  type="button"
                  className="spray-clear-btn"
                  onClick={handleClearGraffiti}
                >
                  <Trash2 size={14} />
                  <span>Wipe office graffiti ({graffitiStrokes.length})</span>
                </button>
              )}
            </div>
          )}

          {rideMenu && (
            <div
              ref={ridePopoverRef}
              className="jukebox-popover ride-popover"
              style={{ left: rideMenu.x, top: rideMenu.y }}
              role="menu"
              aria-label="Rides"
            >
              <div className="jukebox-popover-head">
                <span className="jukebox-popover-title">
                  <Footprints size={18} />
                  <span>Rides</span>
                </span>
                {selfVehicle && (
                  <button
                    type="button"
                    className="jukebox-stop-btn"
                    onClick={() => handleEquipVehicle(null)}
                  >
                    <X size={14} />
                    <span>Get off</span>
                  </button>
                )}
              </div>
              <div className="ride-option-list">
                {(
                  [
                    { id: "rollerblades", label: "Rollerblades" },
                    { id: "skateboard", label: "Skateboard" },
                    { id: "scooter", label: "Scooter" },
                  ] as const
                ).map((ride) => {
                  const active = selfVehicle === ride.id;
                  return (
                    <button
                      key={ride.id}
                      type="button"
                      className={`ride-option-btn ${active ? "is-active" : ""}`}
                      onClick={() => handleEquipVehicle(ride.id)}
                    >
                      <span className="ride-option-icon" aria-hidden="true">
                        {ride.id === "skateboard" ? (
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 13c1.5 1.4 3 2 5 2h8c2 0 3.5-.6 5-2" />
                            <circle cx="7.5" cy="18" r="1.7" />
                            <circle cx="16.5" cy="18" r="1.7" />
                            <path d="M7.5 15v1.3M16.5 15v1.3" />
                          </svg>
                        ) : ride.id === "scooter" ? (
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M13 5h3.5l1.5 11" />
                            <path d="M6.5 17.5h9.5" />
                            <circle cx="6" cy="18" r="2" />
                            <circle cx="18" cy="18" r="2" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M6 5h5v6l5 1.5c1.2.4 2 1.3 2 2.5v1H6V5z" />
                            <circle cx="7.5" cy="19" r="1.4" />
                            <circle cx="12" cy="19" r="1.4" />
                            <circle cx="16.5" cy="19" r="1.4" />
                          </svg>
                        )}
                      </span>
                      <span className="ride-option-label">{ride.label}</span>
                      {active && <Check size={16} className="ride-option-check" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(selfSprayColor || selfHoldingMop || selfVehicle) && !buildMode && !activeMiniGame && (
            <div className="equipped-gear-hud">
              {selfSprayColor && (
                <button
                  type="button"
                  className="equipped-gear-pill"
                  onClick={() => handleEquipSpray(null)}
                  title="Hold LMB on floor or walls to spray"
                >
                  <span className="spray-swatch" style={{ background: selfSprayColor }} />
                  <span>Spray</span>
                  <X size={14} />
                </button>
              )}
              {selfHoldingMop && (
                <button
                  type="button"
                  className="equipped-gear-pill"
                  onClick={() => handleEquipMop(false)}
                  title="Hold LMB to mop floors and erase graffiti"
                >
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 3 9 14" />
                    <path d="M5 15h9l1.5 5H3.5L5 15z" />
                  </svg>
                  <span>Mop</span>
                  <X size={14} />
                </button>
              )}
              {selfVehicle && (
                <button
                  type="button"
                  className="equipped-gear-pill"
                  onClick={() => handleEquipVehicle(null)}
                >
                  <Footprints size={15} />
                  <span>
                    {selfVehicle === "rollerblades"
                      ? "Rollerblades"
                      : selfVehicle === "skateboard"
                        ? "Skateboard"
                        : "Scooter"}
                  </span>
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {mediaLightbox && (
            <MediaLightbox
              items={mediaLightbox.items}
              index={mediaLightbox.index}
              onChangeIndex={(nextIdx) =>
                setMediaLightbox((prev) => (prev ? { ...prev, index: nextIdx } : null))
              }
              onClose={() => setMediaLightbox(null)}
            />
          )}

          {selfDrinkLabel && selfDrinkLabel.sipsLeft > 0 && !buildMode && !activeMiniGame && (
            <button
              type="button"
              className={`drink-can-hud ${holdingDrinkBtn ? "is-sipping" : ""}`}
              onPointerDown={(e) => {
                e.preventDefault();
                setHoldingDrinkBtn(true);
                handleDrinkState(true, selfDrinkLabel.sipsLeft);
              }}
              onPointerUp={() => {
                if (!holdingDrinkBtn) return;
                setHoldingDrinkBtn(false);
                handleDrinkState(false, selfDrinkLabel.sipsLeft);
              }}
              onPointerLeave={() => {
                if (!holdingDrinkBtn) return;
                setHoldingDrinkBtn(false);
                handleDrinkState(false, selfDrinkLabel.sipsLeft);
              }}
              onPointerCancel={() => {
                if (!holdingDrinkBtn) return;
                setHoldingDrinkBtn(false);
                handleDrinkState(false, selfDrinkLabel.sipsLeft);
              }}
              title={`${selfDrinkLabel.name} (hold F or hold can)`}
              aria-label={`Drink ${selfDrinkLabel.name}`}
            >
              <svg viewBox="0 0 44 64" width="44" height="64" aria-hidden="true">
                <defs>
                  <clipPath id="drink-can-clip">
                    {selfDrinkLabel.kind === "coffee" ? (
                      <rect x="6" y="14" width="26" height="42" rx="6" />
                    ) : (
                      <rect x="8" y="10" width="28" height="48" rx="7" />
                    )}
                  </clipPath>
                </defs>
                {selfDrinkLabel.kind === "coffee" ? (
                  <>
                    <path
                      d="M32 22 C40 22 40 40 32 40"
                      fill="none"
                      stroke="rgba(255,255,255,0.42)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <rect
                      x="6"
                      y="14"
                      width="26"
                      height="42"
                      rx="6"
                      fill="rgba(255,255,255,0.06)"
                    />
                    <g clipPath="url(#drink-can-clip)">
                      <rect
                        className="drink-can-liquid"
                        x="5"
                        y={
                          14 +
                          42 *
                            (1 -
                              Math.max(
                                0,
                                Math.min(1, selfDrinkLabel.sipsLeft / Math.max(1, selfDrinkLabel.maxSips)),
                              ))
                        }
                        width="28"
                        height={
                          42 *
                          Math.max(
                            0,
                            Math.min(1, selfDrinkLabel.sipsLeft / Math.max(1, selfDrinkLabel.maxSips)),
                          )
                        }
                        fill={selfDrinkLabel.color}
                      />
                    </g>
                    <rect
                      x="6"
                      y="14"
                      width="26"
                      height="42"
                      rx="6"
                      fill="none"
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="2.2"
                    />
                  </>
                ) : (
                  <>
                    <rect
                      x="14"
                      y="5"
                      width="16"
                      height="4"
                      rx="2"
                      fill="rgba(255,255,255,0.42)"
                    />
                    <rect
                      x="8"
                      y="10"
                      width="28"
                      height="48"
                      rx="7"
                      fill="rgba(255,255,255,0.06)"
                    />
                    <g clipPath="url(#drink-can-clip)">
                      <rect
                        className="drink-can-liquid"
                        x="7"
                        y={
                          10 +
                          48 *
                            (1 -
                              Math.max(
                                0,
                                Math.min(1, selfDrinkLabel.sipsLeft / Math.max(1, selfDrinkLabel.maxSips)),
                              ))
                        }
                        width="30"
                        height={
                          48 *
                          Math.max(
                            0,
                            Math.min(1, selfDrinkLabel.sipsLeft / Math.max(1, selfDrinkLabel.maxSips)),
                          )
                        }
                        fill={selfDrinkLabel.color}
                      />
                    </g>
                    <rect
                      x="8"
                      y="10"
                      width="28"
                      height="48"
                      rx="7"
                      fill="none"
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="2.2"
                    />
                    <line
                      x1="13"
                      y1="16"
                      x2="13"
                      y2="50"
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </>
                )}
              </svg>
            </button>
          )}

          {activeMiniGame && (
            <MiniGameQTE
              game={activeMiniGame}
              soundEngine={soundEngine}
              selfId={selfId}
              seatSlot={selfId ? (avatarStore.get(selfId)?.seatSlot ?? null) : null}
              matchEvents={matchEvents}
              subscribeRealtimeMatchEvent={subscribeRealtimeMatchEvent}
              leaderboard={leaderboard[activeMiniGame.kind] ?? []}
              allLeaderboards={leaderboard}
              onSendMatchEvent={handleSendMatchEvent}
              onFinish={handleFinishMiniGame}
              onClose={handleCancelMiniGame}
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
                  <span className="build-shortcut-hint">Scroll rotate · RMB remove</span>
                  <button
                    type="button"
                    className={`build-delete-btn ${buildTool === "delete" ? "is-active" : ""}`}
                    onClick={() => setBuildTool((curr) => (curr === "delete" ? "sofa" : "delete"))}
                    title="Click furniture to remove"
                  >
                    <Trash2 size={17} />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    className="build-done-btn"
                    onClick={() => setBuildMode(false)}
                  >
                    <Check size={18} />
                    <span>Done</span>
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
          {!buildMode && !activeMiniGame && !expandedChatOpen && (
            <div
              className="floating-bottom-dock"
              onWheel={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {isInAgentZone && activeZone && activeZone.writable && !activeZone.targetThreadId?.startsWith("thread:subagent:") ? (
                <div className="floating-agent-composer">
                  <div className="floating-agent-composer-top">
                    {!isInVakhterZone &&
                    activeZoneHost &&
                    (activeZoneHost.providers.length > 0 || activeThreadModelSelection !== null) ? (
                      <ModelSelectorBar
                        providers={activeZoneHost.providers}
                        selection={activeThreadModelSelection}
                        runtimeMode={activeThreadRuntimeMode}
                        interactionMode={activeThreadInteractionMode}
                        canEditModes={false}
                        disabled={activeComposerDisabled}
                        onChangeSelection={handleConfigureActiveThread}
                      />
                    ) : (
                      <span className="floating-agent-name">{activeZone.label}</span>
                    )}
                    <button
                      type="button"
                      className="floating-expand-btn"
                      onClick={() => setExpandedChatOpen(true)}
                      title="Expand full-screen chat"
                    >
                      <Maximize2 size={15} />
                    </button>
                  </div>
                  <ComposerBar
                    draft={displayedAgentDraft}
                    attachments={activeComposerDisabled ? EMPTY_ATTACHMENTS : activeDraftAttachments}
                    tentativeVoice={displayedAgentTentativeVoice}
                    recording={displayedAgentRecording}
                    disabled={activeComposerDisabled}
                    lockedReason={activeComposerLockedReason}
                    liveAuthor={activeComposerLiveAuthor}
                    onChangeDraft={handleChangeDraft}
                    onChangeAttachments={handleChangeDraftAttachments}
                    onTypingPulse={handleTypingPulse}
                    onToggleVoice={handleToggleVoice}
                    onSend={handleSendMessage}
                  />
                </div>
              ) : (
                <div className="floating-hallway-launcher">
                  {showQuickLaunch && selectedQuickHost && (
                    <div className="quick-launch-sheet">
                      <div className="quick-launch-head">
                        <div className="quick-launch-pills">
                          {selectedQuickHost.projects.map((p) => {
                            const selected = (quickProjectId || selectedQuickHost.projects[0]?.id) === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                className={`ql-project-pill ${selected ? "is-active" : ""}`}
                                onClick={() => {
                                  setQuickProjectId(p.id);
                                  localStorage.setItem(STORAGE_PROJECT_KEY, p.id);
                                }}
                              >
                                {p.name}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            className={`ql-project-pill ${quickProjectId === "__scratch__" ? "is-active" : ""}`}
                            onClick={() => {
                              setQuickProjectId("__scratch__");
                              localStorage.setItem(STORAGE_PROJECT_KEY, "__scratch__");
                            }}
                          >
                            Scratch
                          </button>
                        </div>
                        <button
                          type="button"
                          className={`ql-worktree-toggle ${quickWorktree ? "is-on" : ""}`}
                          disabled={quickProjectId === "__scratch__"}
                          onClick={() => setQuickWorktree((v) => !v)}
                          title="Isolated Git worktree"
                        >
                          <GitBranch size={14} />
                          <span>Worktree</span>
                        </button>
                        <button
                          type="button"
                          className="floating-expand-btn"
                          onClick={() => setShowQuickLaunch(false)}
                          title="Close"
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <ModelSelectorBar
                        providers={selectedQuickHost.providers}
                        selection={quickModelSelection}
                        runtimeMode={quickRuntimeMode}
                        interactionMode={quickInteractionMode}
                        canEditModes
                        disabled={!selectedQuickHost}
                        onChangeSelection={handleChangeQuickModelSelection}
                        onChangeRuntimeMode={handleChangeQuickRuntimeMode}
                        onChangeInteractionMode={handleChangeQuickInteractionMode}
                      />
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
                        onSend={(text, mode, attachments) => {
                          const sent = handleSendMessage(text, mode, attachments);
                          if (sent) setShowQuickLaunch(false);
                          return sent;
                        }}
                      />
                    </div>
                  )}
                  {!showQuickLaunch && (
                    <button
                      type="button"
                      className="floating-new-task-pill"
                      onClick={() => {
                        if (selectedQuickHost) {
                          setShowQuickLaunch(true);
                        } else {
                          setShowHostModal(true);
                        }
                      }}
                    >
                      <Plus size={16} />
                      <span>{selectedQuickHost ? "New Thread" : "Connect T3"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {expandedChatOpen && isInAgentZone && activeZone && (
          <div
            className="fullscreen-chat-backdrop"
            onWheel={(e) => e.stopPropagation()}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setExpandedChatOpen(false);
              }
            }}
          >
            <div className="fullscreen-chat-shell">
              <header className="fullscreen-chat-header">
                <div className="fullscreen-chat-header-inner">
                  <div className="fullscreen-chat-title-group">
                    <ProviderLogo provider={activeZone.provider ?? activeZone.subtitle} size={20} />
                    <span className="fullscreen-chat-title">{activeZone.label}</span>
                  </div>
                  <div className="fullscreen-chat-header-actions">
                    {activeZoneOccupants > 1 && (
                      <span
                        className="fullscreen-chat-occupants"
                        title={`${activeZoneOccupants} people in room`}
                      >
                        <Users size={15} />
                        <span>{activeZoneOccupants}</span>
                      </span>
                    )}
                    {!isInVakhterZone && activeZone.hostId && activeZone.threadId && (
                      <button
                        type="button"
                        className={`fullscreen-chat-action-btn ${activeRoomUnlocked ? "is-unlocked" : "is-locked"} ${isActiveRoomOwner ? "" : "is-readonly"}`}
                        onClick={() => {
                          if (!isActiveRoomOwner || !activeZone.hostId || !activeZone.threadId) return;
                          handleToggleRoomLock(
                            activeZone.hostId,
                            activeZone.threadId,
                            !activeRoomUnlocked,
                          );
                        }}
                        aria-label={activeRoomUnlocked ? "Unlocked room" : "Locked room"}
                        title={
                          isActiveRoomOwner
                            ? activeRoomUnlocked
                              ? "Unlocked — click to lock to owner only"
                              : "Locked — click to allow everyone to send"
                            : activeRoomUnlocked
                              ? "Unlocked — anyone can send"
                              : `Locked by ${activeRoom?.ownerName || "owner"}`
                        }
                      >
                        {activeRoomUnlocked ? <Unlock size={16} /> : <Lock size={16} />}
                      </button>
                    )}
                    {!isInVakhterZone &&
                      isActiveRoomOwner &&
                      activeZone.hostId &&
                      (activeZone.targetThreadId ?? activeZone.threadId) && (
                        <button
                          type="button"
                          className="fullscreen-chat-action-btn"
                          onClick={() =>
                            handleSettleRoom(
                              activeZone.hostId!,
                              (activeZone.targetThreadId ?? activeZone.threadId)!,
                            )
                          }
                          aria-label="Settle room"
                          title={
                            activeZone.kind === "cubicle"
                              ? "Settle this subagent in T3"
                              : "Settle thread in T3 and archive room furniture"
                          }
                        >
                          <CheckCheck size={16} />
                        </button>
                      )}
                    <button
                      type="button"
                      className="fullscreen-chat-close"
                      onClick={() => setExpandedChatOpen(false)}
                      title="Back to office"
                    >
                      <Minimize2 size={15} />
                      <span>Office</span>
                    </button>
                  </div>
                </div>
              </header>
              <div className="fullscreen-chat-body">
                <AgentPanel
                  activeZone={activeZone}
                  occupantCount={activeZoneOccupants}
                  messages={activeMessages}
                  activity={activeActivity}
                  threadStatus={activeThreadStatus}
                  loadingMessages={activeThreadKey !== null && loadingThreadKey === activeThreadKey}
                  isRoomOwner={!isInVakhterZone && isActiveRoomOwner}
                  roomUnlocked={isInVakhterZone || activeRoomUnlocked}
                  roomOffline={!isInVakhterZone && activeRoomOffline}
                  roomOwnerName={activeRoom?.ownerName ?? ""}
                  userColorByName={userColorByName}
                  onReadAloud={handleReadAloud}
                  onSettleRoom={handleSettleRoom}
                  onToggleRoomLock={handleToggleRoomLock}
                  hideFloatingActions
                >
                  {activeZone.writable && !activeZone.targetThreadId?.startsWith("thread:subagent:") ? (
                    <ComposerBar
                      draft={displayedAgentDraft}
                      attachments={activeComposerDisabled ? EMPTY_ATTACHMENTS : activeDraftAttachments}
                      tentativeVoice={displayedAgentTentativeVoice}
                      recording={displayedAgentRecording}
                      disabled={activeComposerDisabled}
                      lockedReason={activeComposerLockedReason}
                      liveAuthor={activeComposerLiveAuthor}
                      headerSlot={
                        !isInVakhterZone &&
                        activeZoneHost &&
                        (activeZoneHost.providers.length > 0 || activeThreadModelSelection !== null) ? (
                          <ModelSelectorBar
                            providers={activeZoneHost.providers}
                            selection={activeThreadModelSelection}
                            runtimeMode={activeThreadRuntimeMode}
                            interactionMode={activeThreadInteractionMode}
                            canEditModes={false}
                            disabled={activeComposerDisabled}
                            onChangeSelection={handleConfigureActiveThread}
                          />
                        ) : undefined
                      }
                      onChangeDraft={handleChangeDraft}
                      onChangeAttachments={handleChangeDraftAttachments}
                      onTypingPulse={handleTypingPulse}
                      onToggleVoice={handleToggleVoice}
                      onSend={handleSendMessage}
                    />
                  ) : null}
                </AgentPanel>
              </div>
            </div>
          </div>
        )}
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
          oauthAuthorizeUrl={oauthAuthorizeUrl}
          onClose={() => {
            setShowHostModal(false);
            setOauthAuthorizeUrl(null);
          }}
          onStartMcpOAuth={(payload) => {
            setOauthAuthorizeUrl(null);
            clientRef.current?.send({
              type: "start_mcp_oauth",
              ...payload,
            });
          }}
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
          onToggleHost={handleToggleHost}
          onRemoveHost={handleRemoveHost}
        />
      )}

      {activeStand && activeStandKey && (
        <AgentStandBoard
          open={true}
          activeKind={activeStand.kind}
          availableKinds={activeStandAvailableKinds}
          agentTitle={activeStand.agentTitle}
          agentSubtitle={activeStand.agentSubtitle}
          hostId={activeStand.hostId}
          threadId={activeStand.threadId}
          messages={messagesByKey[activeStandKey] ?? EMPTY_MESSAGES}
          activity={activityByKey[activeStandKey] ?? EMPTY_ACTIVITY}
          browserTabs={browserTabsByKey[activeStandKey] ?? []}
          devices={devicesByKey[activeStandKey] ?? []}
          onSelectKind={handleSelectStandKind}
          onClose={handleCloseStand}
          onRefresh={handleRefreshStand}
        />
      )}

      <OfficeLoader
        roomName={roomName}
        connected={connected}
        joined={joined}
        sceneReady={sceneReady}
        blockedByJoinModal={
          identityFailed ||
          (identityReady && !joined && (!identity || identity.displayName.trim().length === 0))
        }
      />

      {errorToast && <div className="toast-error">{errorToast}</div>}
    </div>
  );
}
