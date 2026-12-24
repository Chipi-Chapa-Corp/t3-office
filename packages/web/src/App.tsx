import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import {
  Armchair,
  ArrowRight,
  Check,
  CheckCheck,
  CloudRain,
  Disc3,
  GitBranch,
  Home,
  Layers,
  Lock,
  Minimize2,
  Plus,
  Search,
  Sparkles,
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
  WORLD_SCALE,
  type AgentSpeaker,
  type AgentSpeechState,
  type ClientMessage,
  type Meeting,
  type RobotCall,
  type ZoneAsk,
  type AgentStandKind,
  type BoardPicture,
  type BoardRequest,
  type Facing,
  type FrontendBuildInfo,
  type FurnitureKind,
  isMotor,
  type GraffitiPoint,
  type HandsRequest,
  type GraffitiStroke,
  type GraffitiSurface,
  type CatNews,
  type JanitorState,
  type MinigameLeaderboard,
  type OfficeLayout,
  type OfficeRoom,
  type Perch,
  type PlacedFurniture,
  type RoomIdentity,
  type T3ActivityItem,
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
  type UploadAttachmentInput,
  type VakhterStatus,
} from "@t3-office/protocol";
import { ConsentSwitch, AgentSpeechControl } from "./components/AgentSpeechControl.tsx";
import { BuildDock } from "./components/BuildDock.tsx";
import { ProjectPicker } from "./components/ChoiceDialog.tsx";
import type { BoardReader } from "./components/WhiteboardDesk.tsx";
import { type GestureChoice, GestureMenu } from "./components/GestureMenu.tsx";
import { LookButton } from "./components/LookButton.tsx";
import { ProviderLogo } from "./components/ProviderLogos.tsx";
import { MeetingChat, MeetingPlanner } from "./components/MeetingPanel.tsx";
import { RobotAskCard } from "./components/RobotAskCard.tsx";
import { WorldBubblesOverlay } from "./components/WorldBubblesOverlay.tsx";
import { useRobotAsk } from "./lib/useRobotAsk.ts";
import { WorldComposer } from "./components/WorldComposer.tsx";
import type { AgentStandMediaItem } from "./components/AgentStandBoard.tsx";
import { ComposerBar, releaseComposerFocus } from "./components/ComposerBar.tsx";
import type { AgentStandHitData, StandMediaItem } from "./lib/agentStand3d.ts";
import {
  ModelSelectorBar,
  getDefaultModelSelection,
} from "./components/ModelSelectorBar.tsx";
import {
  isMiniGameFurniture,
  type ActiveMiniGame,
  type MiniGameMatchEvent,
} from "./lib/miniGameTypes.ts";
import { OfficeLantern, OfficeLoader } from "./components/OfficeLoader.tsx";
import {
  OfficeScene3D,
  type FurnitureInteractionEvent,
  type SmokePuffEvent,
  type ThrownAgentEvent,
  type ThrownFurnitureEvent,
} from "./components/OfficeScene3D.tsx";
import { AvatarStore } from "./lib/avatarStore.ts";
import { ArcadeStore } from "./lib/arcade/arcadeStore.ts";
import { PageStore } from "./lib/pages/pageStore.ts";
import { BoardStore } from "./lib/whiteboard/boardStore.ts";
import { Switchboard } from "./lib/world/cellar/switchboard.ts";
import { BenchStore } from "./lib/benchStore.ts";
import { ElsewhereStore } from "./lib/elsewhere/chronicle.ts";
import { MotorStore } from "./lib/motoring/motorStore.ts";
import { StreetNews } from "./lib/streetNews.ts";
import { LAST_RIDE_KEY, rideOf, rideUnderFeet } from "./lib/things/ownRide.ts";
import { MailStore } from "./lib/mail/mailStore.ts";
import { GongStore } from "./lib/gong/gongStore.ts";
import { GONG_SOUND, RELEASE_GAIN } from "./lib/gong/gongSound.ts";
import { ReleaseBanner } from "./components/ReleaseBanner.tsx";
import { ThingStore } from "./lib/things/thingStore.ts";
import { ComposerDraft } from "./lib/composerDraft.ts";
import { layoutLookKey, layoutShapeKey } from "./lib/layoutKeys.ts";
import { reuseUnchanged } from "./lib/reuseUnchanged.ts";
import { preloadFurnitureThumbAtlas } from "./lib/furniture3d.ts";
import { AuthRequiredError, BrowserIdentityProvider } from "./lib/identity.ts";
import { rememberOwnLook } from "./lib/people/ownLook.ts";
import { isDiscordActivity, withBasePath } from "./lib/appUrl.ts";
import {
  applyEditableSelectionShortcut,
  isEditableKeyboardEvent,
  isSelectableTextControl,
  shouldIgnoreGlobalVakhterShortcut,
} from "./lib/keyboardShortcuts.ts";
import { getDiscordActivity } from "./lib/discordActivity.ts";
import { announceJoined, leaveAfterHandover, useLiveUpdate } from "./lib/liveUpdate.tsx";
import { useSurvivingState } from "./lib/survivingState.ts";
import { type MicCaptureSession, startBrowserMicCapture } from "./lib/micCapture.ts";
import { isRealtimeMatchPayload, MatchLink } from "./lib/matchLink.ts";
import { toggleReadAloud } from "./lib/readAloud.ts";
import { reachLaunchStage, takeLaunchTimings } from "./lib/launchTimings.ts";
import { joinMessage } from "./lib/earlyJoin.ts";
import { RoomClient } from "./lib/roomClient.ts";
import { releaseAll } from "./lib/releases.ts";
import { refineClockOffset } from "./lib/serverClock.ts";
import { type AudioMixerVolumes, OfficeSoundEngine, startBrowserAudioService } from "./lib/soundEngine.ts";
import { useBackdropDismiss } from "./lib/useBackdropDismiss.ts";

const SOUND_DELAY_MS = 300;

const AgentPanel = lazy(() =>
  import("./components/AgentPanel.tsx").then((m) => ({ default: m.AgentPanel })),
);
const AgentStandBoard = lazy(() =>
  import("./components/AgentStandBoard.tsx").then((m) => ({ default: m.AgentStandBoard })),
);
const HostModal = lazy(() =>
  import("./components/HostModal.tsx").then((m) => ({ default: m.HostModal })),
);
const MiniGameQTE = lazy(() =>
  import("./components/MiniGameQTE.tsx").then((m) => ({ default: m.MiniGameQTE })),
);
const MediaLightbox = lazy(() =>
  import("./components/RoomMediaWall.tsx").then((m) => ({ default: m.MediaLightbox })),
);
const PagesDesk = lazy(() => import("./components/PagesDesk.tsx").then((m) => ({ default: m.PagesDesk })));
const LetterReader = lazy(() => import("./components/LetterReader.tsx").then((m) => ({ default: m.LetterReader })));
const WhiteboardDesk = lazy(() => import("./components/WhiteboardDesk.tsx").then((m) => ({ default: m.WhiteboardDesk })));
const Wardrobe = lazy(() => import("./components/Wardrobe.tsx").then((m) => ({ default: m.Wardrobe })));
const EMPTY_LAYOUT: OfficeLayout = {
  width: 1240,
  height: 2560,
  hallwayRect: { x: 72, y: 2000, w: 896, h: 152 },
  rooms: [],
  zones: [],
  quarters: [],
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
const STORAGE_DRAFT_PREFIX = "t3-office:draft:";
const STORAGE_MODEL_SELECTION_KEY = "t3-office:default-model-selection";
const STORAGE_RUNTIME_MODE_KEY = "t3-office:default-runtime-mode";
const STORAGE_INTERACTION_MODE_KEY = "t3-office:default-interaction-mode";
const EMPTY_MESSAGES: readonly T3Message[] = [];
const EMPTY_ACTIVITY: readonly T3ActivityItem[] = [];
function boardPicture({ image }: BoardPicture): UploadAttachmentInput {
  const [head, base64] = image.split(",") as [string, string];
  const mimeType = head.slice("data:".length, head.indexOf(";"));
  return { name: `whiteboard.${mimeType.split("/")[1]}`, mimeType, base64 };
}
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

function receive<T>(received: RefObject<T>, next: T, publish: (value: T) => void): void {
  const merged = reuseUnchanged(received.current, next);
  if (merged === received.current) return;
  received.current = merged;
  publish(merged);
}

function receiveByKey<T>(
  received: Map<string, T>,
  key: string,
  next: T,
  publish: Dispatch<SetStateAction<Record<string, T>>>,
): void {
  const merged = reuseUnchanged(received.get(key), next);
  if (merged === received.get(key)) return;
  received.set(key, merged);
  publish((prev) => ({ ...prev, [key]: merged }));
}

function deriveRoomTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "New Thread";
  return firstLine.length > 52 ? `${firstLine.slice(0, 51)}…` : firstLine;
}

export function App() {
  const avatarStore = useMemo(() => new AvatarStore(), []);
  const boardStore = useMemo(() => {
    const tell = (request: BoardRequest) => clientRef.current?.send(request);
    return new BoardStore(tell, async (wanted) => {
      const { sketchBoard } = await import("./lib/whiteboard/sketchBoard.ts");
      tell({ type: "finish_sketch", sketch: wanted.id, result: await sketchBoard(wanted) });
    });
  }, []);
  const pageStore = useMemo(() => new PageStore((request) => clientRef.current?.send(request)), []);
  const mailStore = useMemo(() => new MailStore((request) => clientRef.current?.send(request)), []);
  const gongStore = useMemo(() => new GongStore(() => soundEngine.play(GONG_SOUND, { gain: RELEASE_GAIN })), []);
  const isReadingLetter = useSyncExternalStore(mailStore.subscribe, () => mailStore.letter !== null);
  const [openBoard, setOpenBoard] = useState<string | null>(null);
  const switchboard = useMemo(() => new Switchboard((request) => clientRef.current?.send(request)), []);
  const serverClockOffsetRef = useRef(0);
  const thingStore = useMemo(() => new ThingStore(() => Date.now() + serverClockOffsetRef.current), []);
  const motorStore = useMemo(() => new MotorStore(() => Date.now() + serverClockOffsetRef.current), []);
  const arcadeStore = useMemo(() => new ArcadeStore((request) => clientRef.current?.send(request)), []);
  const streetNews = useMemo(() => new StreetNews(), []);
  const benchStore = useMemo(() => new BenchStore((request) => clientRef.current?.send(request), () => Date.now() + serverClockOffsetRef.current), []);
  const elsewhereStore = useMemo(() => new ElsewhereStore((request) => clientRef.current?.send(request)), []);
  const soundEngine = useMemo(() => new OfficeSoundEngine(), []);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [graphicsLife, setGraphicsLife] = useState(0);
  const [areGraphicsLost, setGraphicsLost] = useState(false);
  const [identityReady, setIdentityReady] = useState(false);
  const [identityFailed, setIdentityFailed] = useState<string | null>(null);
  const [authLoginPrompt, setAuthLoginPrompt] = useState<{
    readonly loginUrl: string;
    readonly errorMessage: string | null;
  } | null>(null);
  const [identity, setIdentity] = useState<RoomIdentity | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [selfLook, setSelfLook] = useState<string | null>(null);
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [isNewToWardrobe, setNewToWardrobe] = useState(false);
  const [isPlaying, setPlaying] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [selfActiveZoneId, setSelfActiveZoneId] = useState<string | null>(null);
  const [activeZoneOccupants, setActiveZoneOccupants] = useState(0);
  const [roomName, setRoomName] = useState("T3 Office");
  const [publicOrigin, setPublicOrigin] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [weatherSeed, setWeatherSeed] = useState(1);
  const [layout, setLayout] = useState<OfficeLayout>(EMPTY_LAYOUT);
  const [layoutKey, setLayoutKey] = useState(() => layoutShapeKey(EMPTY_LAYOUT));
  const [hosts, setHosts] = useState<T3HostSummary[]>([]);
  const [threads, setThreads] = useState<T3ThreadSummary[]>([]);
  const [availableThreads, setAvailableThreads] = useState<T3ThreadSummary[]>([]);
  const [furniture, setFurniture] = useState<PlacedFurniture[]>([]);
  const [vakhter, setVakhter] = useState<VakhterStatus>(() => createDefaultVakhterStatus(false));
  const [robotCalls, setRobotCalls] = useState<readonly RobotCall[]>([]);
  const robotCallsRef = useRef<readonly RobotCall[]>([]);
  const [meetings, setMeetings] = useState<readonly Meeting[]>([]);
  const meetingsRef = useRef<readonly Meeting[]>([]);
  const [bellTableId, setBellTableId] = useState<string | null>(null);
  const [asks, setAsks] = useState<readonly ZoneAsk[]>([]);
  const [doNotDisturb, setDoNotDisturb] = useState(false);
  const [agentSpeech, setAgentSpeech] = useState<AgentSpeechState | null>(null);
  const janitorStateRef = useRef<JanitorState | null>(null);
  const catNewsRef = useRef<CatNews | null>(null);
  const [messagesByKey, setMessagesByKey] = useState<Record<string, T3Message[]>>({});
  const [activityByKey, setActivityByKey] = useState<Record<string, T3ActivityItem[]>>({});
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
  const mediaRequestedCountRef = useRef<Map<string, number>>(new Map());
  const [mediaItemsByKey, setMediaItemsByKey] = useState<ReadonlyMap<string, readonly AgentStandMediaItem[]>>(new Map());
  const [threadStatusByKey, setThreadStatusByKey] = useState<
    Record<string, T3ThreadStatus | null>
  >({});
  const [threadConfigByKey, setThreadConfigByKey] = useState<
    Record<string, T3ThreadConfig | null>
  >({});
  const [loadingThreadKey, setLoadingThreadKey] = useState<string | null>(null);

  const composerDraft = useMemo(() => new ComposerDraft(), []);
  const draftStorageKeyRef = useRef<string>("");
  const canWriteActiveZoneRef = useRef<boolean>(false);
  const [attachmentsByKey, setAttachmentsByKey] = useSurvivingState<
    Record<string, UploadAttachmentInput[]>
  >("draft-attachments", {});
  const [avatarColorMap, setAvatarColorMap] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  const [recording, setRecording] = useState(false);
  const [isSelfTyping, setIsSelfTyping] = useState(false);
  const [isSelfSpeaking, setIsSelfSpeaking] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [showAudioMixer, setShowAudioMixer] = useSurvivingState("audio-mixer", false);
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
  const [selfHoldingMop, setSelfHoldingMop] = useState(false);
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
  const [showAddThreadMenu, setShowAddThreadMenu] = useSurvivingState("thread-menu", false);
  const [threadFilter, setThreadFilter] = useSurvivingState("thread-filter", "");
  const [buildMode, setBuildMode] = useSurvivingState("build-mode", false);
  const [buildTool, setBuildTool] = useSurvivingState<FurnitureKind | "delete">("build-tool", "sofa");
  const handleToggleBuildDelete = useCallback(
    () => setBuildTool((curr) => (curr === "delete" ? "sofa" : "delete")),
    [],
  );
  const handleCloseBuildMode = useCallback(() => setBuildMode(false), []);
  const [expandedChatOpen, setExpandedChatOpen] = useSurvivingState("expanded-chat", false);
  const expandedChatBackdropDismiss = useBackdropDismiss(() => setExpandedChatOpen(false));
  const [showQuickLaunch, setShowQuickLaunch] = useSurvivingState("quick-launch", false);
  const [composerZoneId, setComposerZoneId] = useSurvivingState<string | null>("composer-zone", null);
  const bubbleAnchorElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const [preferredProjectId, setQuickProjectId] = useState<string>(
    () => localStorage.getItem(STORAGE_PROJECT_KEY) ?? "",
  );
  const [quickWorktree, setQuickWorktree] = useSurvivingState("quick-worktree", false);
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
  const [matchLink] = useState(() => new MatchLink((message) => clientRef.current?.send(message)));
  const [frontendBuild, setFrontendBuild] = useState<FrontendBuildInfo | null>(null);

  useLiveUpdate(
    frontendBuild,
    Boolean(activeMiniGame || openBoard || activeStand || mediaLightbox || walkTarget) ||
      showHostModal ||
      recording ||
      holdingDrinkBtn,
  );
  const micRef = useRef<MicCaptureSession | null>(null);
  const threadPopoverRef = useRef<HTMLDivElement | null>(null);
  const recordingRef = useRef(false);
  const voiceFinalizingRef = useRef(false);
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
  const receivedHostsRef = useRef(hosts);
  const receivedThreadsRef = useRef(threads);
  const receivedAvailableThreadsRef = useRef(availableThreads);
  const receivedFurnitureRef = useRef(furniture);
  const receivedVakhterRef = useRef(vakhter);
  const furnitureRef = useRef(furniture);
  furnitureRef.current = furniture;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const nameInputRef = useRef(nameInput);
  nameInputRef.current = nameInput;
  const receivedMessagesRef = useRef(new Map<string, T3Message[]>());
  const receivedActivityRef = useRef(new Map<string, T3ActivityItem[]>());
  const receivedDevicesRef = useRef(new Map<string, T3DeviceSession[]>());
  const threadConfigDigestRef = useRef(new Map<string, string>());
  const pendingThreadConfigRef = useRef(new Map<string, { digest: string; at: number }>());
  const avatarColorsDigestRef = useRef("");
  const lastSentDraftRef = useRef<{ text: string; sentAt: number } | null>(null);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
    setGraphicsLost(false);
    boardStore.startSketching();
  }, [boardStore]);

  const startPlaying = useCallback(() => {
    setPlaying(true);
    const timings = takeLaunchTimings(serverClockOffsetRef.current);
    if (timings) clientRef.current?.send({ type: "launch_timings", timings });
  }, []);

  const noticeWardrobe = useCallback(() => clientRef.current?.send({ type: "wardrobe_noticed" }), []);

  const showError = useCallback((message: string) => {
    setErrorToast(message);
    window.setTimeout(() => {
      setErrorToast((curr) => (curr === message ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    if (!sceneReady) return;
    startBrowserAudioService();
    const unlockOnGesture = () => {
      soundEngine.unlock();
    };
    window.addEventListener("pointerdown", unlockOnGesture, { capture: true, passive: true });
    window.addEventListener("keydown", unlockOnGesture, { capture: true, passive: true });
    const afterPaint = window.setTimeout(() => {
      soundEngine.warmUp();
      if (navigator.userActivation?.hasBeenActive) soundEngine.unlock();
    }, SOUND_DELAY_MS);
    return () => {
      window.clearTimeout(afterPaint);
      window.removeEventListener("pointerdown", unlockOnGesture, true);
      window.removeEventListener("keydown", unlockOnGesture, true);
      soundEngine.dispose();
    };
  }, [soundEngine, sceneReady]);

  useEffect(() => {
    const playingJukebox = furniture.find((item) => item.kind === "jukebox" && (item.lit ?? true));
    soundEngine.setJukebox(
      playingJukebox
        ? {
            track: playingJukebox.track ?? DEFAULT_VINYL_TRACK_ID,
            at: { x: playingJukebox.x * WORLD_SCALE, z: playingJukebox.y * WORLD_SCALE },
          }
        : null,
    );
  }, [furniture, soundEngine]);

  useEffect(() => {
    soundEngine.setLayout(layout);
  }, [layout, soundEngine]);

  useEffect(() => {
    const enterAs = (id: RoomIdentity) => {
      reachLaunchStage("identity");
      setIdentity(id);
      if (id.displayName.length > 0) {
        setNameInput(id.displayName);
      }
      setIdentityReady(true);
    };
    const remembered = identityProvider.rememberedIdentity();
    if (remembered) enterAs(remembered);
    void identityProvider
      .resolveIdentity()
      .then((id) => {
        if (remembered && remembered.externalUserId !== id.externalUserId) {
          window.location.reload();
          return;
        }
        if (!remembered) enterAs(id);
        clientRef.current?.connect();
      })
      .catch((err: unknown) => {
        if (err instanceof AuthRequiredError) {
          setAuthLoginPrompt({
            loginUrl: err.loginUrl,
            errorMessage: err.reason === "not_in_guild"
              ? "Доступ только для участников Discord-сервера с ботом T3 Office."
              : err.reason
                ? "Не удалось войти через Discord. Попробуй ещё раз."
                : null,
          });
          return;
        }
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : "Sign-in failed. Check the office configuration and try again.";
        if (clientRef.current?.connected) showError(message);
        else setIdentityFailed(message);
      });
  }, []);

  useEffect(() => {
    if (!connected || joined || !identityReady || !identity) return;
    if (identity.displayName.trim().length === 0) return;
    clientRef.current?.send(joinMessage(identity, matchLink.resumeFrom));
  }, [connected, joined, identityReady, identity, matchLink]);

  useEffect(() => {
    if (!sceneReady) return;
    preloadFurnitureThumbAtlas();
  }, [sceneReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBuildMode(false);
        setShowAddThreadMenu(false);
        setShowQuickLaunch(false);
        setComposerZoneId(null);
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
    if (selfLook !== null) rememberOwnLook(selfLook);
  }, [selfLook]);

  useEffect(() => {
    if (!identityReady) return;
    const syncUiFromAvatarStore = () => {
      const sid = selfIdRef.current;
      const self = sid ? avatarStore.get(sid) : null;
      if (self) setSelfLook(self.look);
      setDoNotDisturb(self?.doNotDisturb ?? false);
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
      const nextMop = Boolean(self?.holdingMop);
      setSelfHoldingMop((prev) => (prev === nextMop ? prev : nextMop));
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

    const refineServerClock = (serverTimeMs: number): void => {
      const offset = refineClockOffset(serverClockOffsetRef.current, serverTimeMs, Date.now());
      serverClockOffsetRef.current = offset;
      setServerClockOffsetMs(offset);
    };

    const client = new RoomClient({
      onOpen: () => setConnected(true),
      onClose: () => {
        matchLink.onDisconnected();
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
          const nextKey = layoutShapeKey(msg.layout);
          layoutKeyRef.current = nextKey;
          statusKeyRef.current = layoutLookKey(msg.layout);
          setLayout(msg.layout);
          setLayoutKey(nextKey);
          avatarStore.setAll(msg.avatars);
          thingStore.setAll(msg.things.filter(({ id }) => !isMotor(id)));
          motorStore.setAll(msg.things);
          arcadeStore.setAll(msg.runs, msg.champions);
          boardStore.join(msg.selfId);
          switchboard.hear(msg.cellar);
          pageStore.join();
          benchStore.setAll(msg.benches, msg.selfId);
          elsewhereStore.settle(msg.avatars.find(({ id }) => id === msg.selfId)?.elsewhere ?? null);
          mailStore.join(msg.selfId);
          syncUiFromAvatarStore();
          setNewToWardrobe(msg.isNewToWardrobe);
          receive(receivedHostsRef, msg.hosts, setHosts);
          receive(receivedThreadsRef, msg.threads, setThreads);
          receive(receivedAvailableThreadsRef, msg.availableThreads, setAvailableThreads);
          receive(receivedFurnitureRef, msg.furniture, setFurniture);
          if (msg.vakhter) receive(receivedVakhterRef, msg.vakhter, setVakhter);
          if (msg.janitor) {
            janitorStateRef.current = msg.janitor;
          }
          setAgentSpeech(msg.agentSpeech);
          if (msg.graffiti) {
            setGraffitiStrokes(msg.graffiti);
          }
          if (msg.leaderboard) {
            setLeaderboard(msg.leaderboard);
          }
          if (msg.frontendBuild) {
            setFrontendBuild(msg.frontendBuild);
          }
          matchLink.onJoined(msg.serverTimeMs);
          setJoined(true);
          announceJoined();
          return;
        }
        if (msg.type === "cellar_changed") {
          switchboard.hear(msg.cellar);
          return;
        }
        if (msg.type === "run_started" || msg.type === "run_played" || msg.type === "champions_changed") {
          arcadeStore.hear(msg);
          return;
        }
        if (msg.type === "board_opened" || msg.type === "board_changed" || msg.type === "board_file_added" || msg.type === "board_pointed" || msg.type === "board_pictured" || msg.type === "sketch_wanted") {
          boardStore.hear(msg);
          return;
        }
        if (msg.type === "chronicle_opened" || msg.type === "deed_told") {
          elsewhereStore.hear(msg);
          return;
        }
        if (msg.type === "pages_shown" || msg.type === "page_pictured") {
          pageStore.hear(msg);
          return;
        }
        if (msg.type === "street_asked") {
          const report = streetNews.report();
          if (report) clientRef.current?.send({ type: "street_report", report });
          return;
        }
        if (msg.type === "street_reported") {
          streetNews.hear(msg.report);
          return;
        }
        if (msg.type === "bench_updated") {
          benchStore.hear(msg.bench);
          return;
        }
        if (msg.type === "rack_shown" || msg.type === "your_envelopes" || msg.type === "letter_opened") {
          mailStore.hear(msg);
          return;
        }
        if (msg.type === "latest_release" || msg.type === "release_announced") {
          gongStore.hear(msg);
          return;
        }
        if (msg.type === "thing_updated") {
          (isMotor(msg.thing.id) ? motorStore : thingStore).update(msg.thing);
          return;
        }
        if (msg.type === "gestured") {
          avatarStore.noteGesture(msg);
          return;
        }
        if (msg.type === "voice_levels") {
          avatarStore.hear(msg.levels);
          return;
        }
        if (msg.type === "thing_driven") {
          motorStore.hear(msg);
          return;
        }
        if (msg.type === "thing_signalled") {
          thingStore.hearSignal(msg);
          return;
        }
        if (msg.type === "things_went_home") {
          thingStore.forget(msg.ids);
          motorStore.forget(msg.ids);
          return;
        }
        if (msg.type === "leaderboard_sync") {
          setLeaderboard(msg.leaderboard);
          return;
        }
        if (msg.type === "frontend_update") {
          setFrontendBuild(msg.build);
          return;
        }
        if (msg.type === "minigame_delivered") {
          matchLink.onDelivered(msg.deliveryId);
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
        if (msg.type === "state_sync") {
          if (typeof msg.serverTimeMs === "number") {
            refineServerClock(msg.serverTimeMs);
          }
          if (typeof msg.weatherSeed === "number") {
            setWeatherSeed((prev) => (prev === msg.weatherSeed ? prev : msg.weatherSeed!));
          }
          const nextKey = layoutShapeKey(msg.layout);
          const nextStatusKey = layoutLookKey(msg.layout);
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
          receive(receivedHostsRef, msg.hosts, setHosts);
          receive(receivedThreadsRef, msg.threads, setThreads);
          receive(receivedAvailableThreadsRef, msg.availableThreads, setAvailableThreads);
          receive(receivedFurnitureRef, msg.furniture, setFurniture);
          if (msg.vakhter) receive(receivedVakhterRef, msg.vakhter, setVakhter);
          if (msg.janitor) {
            janitorStateRef.current = msg.janitor;
          }
          return;
        }
        if (msg.type === "cat_plan") {
          refineServerClock(msg.serverTimeMs);
          catNewsRef.current = msg.news;
          return;
        }
        if (msg.type === "janitor_updated") {
          refineServerClock(msg.serverTimeMs);
          janitorStateRef.current = msg.janitor;
          return;
        }
        if (msg.type === "vakhter_state") {
          receive(receivedVakhterRef, msg.state, setVakhter);
          return;
        }
        if (msg.type === "robot_calls") {
          robotCallsRef.current = msg.calls;
          setRobotCalls(msg.calls);
          return;
        }
        if (msg.type === "meetings") {
          const called = msg.meetings.find(({ id, convenerId }) => convenerId === selfIdRef.current && !meetingsRef.current.some((known) => known.id === id));
          if (called) setBellTableId(called.tableId);
          const ended = meetingsRef.current.filter(({ id }) => !msg.meetings.some((meeting) => meeting.id === id));
          setBellTableId((open) => (ended.some(({ tableId }) => tableId === open) ? null : open));
          meetingsRef.current = msg.meetings;
          setMeetings(msg.meetings);
          return;
        }
        if (msg.type === "asks_for_you") {
          setAsks(msg.asks);
          return;
        }
        if (msg.type === "agent_speech_state") {
          setAgentSpeech(msg.state);
          return;
        }
        if (msg.type === "furniture_sync") {
          receive(receivedFurnitureRef, msg.furniture, setFurniture);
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
          const known = avatarStore.get(msg.avatar.id);
          avatarStore.upsert(msg.avatar);
          if (
            msg.avatar.id === selfIdRef.current ||
            known?.activeZoneId !== msg.avatar.activeZoneId ||
            known.name !== msg.avatar.name ||
            known.color !== msg.avatar.color
          ) {
            syncUiFromAvatarStore();
          }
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
          if (msg.media && msg.media.length > (mediaFetchedCountRef.current.get(key) ?? 0)) {
            const items = msg.media.map((item) => ({ ...item, id: item.url, url: withBasePath(item.url) }));
            mediaFetchedCountRef.current.set(key, items.length);
            setMediaItemsByKey((prev) => new Map(prev).set(key, items));
          }
          receiveByKey(receivedMessagesRef.current, key, msg.messages, setMessagesByKey);
          receiveByKey(receivedActivityRef.current, key, msg.activity, setActivityByKey);
          receiveByKey(receivedDevicesRef.current, key, msg.devices, setDevicesByKey);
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
            voiceFinalizingRef.current = false;
            recordingRef.current = false;
            setRecording(false);
            composerDraft.setTentativeVoice("");
            return;
          }
          if (msg.final) {
            voiceFinalizingRef.current = false;
            const base = voiceBaseDraftRef.current.trim();
            const added = msg.committed.trim();
            const finalText =
              base.length > 0 && added.length > 0 ? `${base} ${added}` : base || added;
            const shouldAutoSend = autoSendVoiceOnFinalRef.current;
            autoSendVoiceOnFinalRef.current = false;
            composerDraft.setTentativeVoice("");
            recordingRef.current = false;
            setRecording(false);
            if (shouldAutoSend && finalText.length > 0) {
              const sent = handleSendMessageRef.current(finalText, "auto", [
                ...activeDraftAttachmentsRef.current,
              ]);
              if (sent) {
                releaseComposerFocus();
                composerDraft.setText("");
                handleChangeDraftAttachmentsRef.current([]);
                voiceBaseDraftRef.current = "";
              } else {
                composerDraft.setText(finalText);
              }
            } else {
              composerDraft.setText(finalText);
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
              composerDraft.setText(base.length > 0 ? `${base} ${committed}` : committed);
            }
            composerDraft.setTentativeVoice(msg.tentative);
          }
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
          if (!matchLink.accept(msg)) return;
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
          if (isRealtimeMatchPayload(msg.payload)) {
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
            if (composerDraft.read().text.trim().length === 0) composerDraft.setText(pending.text);
          }
          showError(msg.message);
        }
      },
    });
    clientRef.current = client;
    if (!isDiscordActivity() || identityProvider.rememberedIdentity()) client.connect();
    return () => {
      micRef.current?.stop();
      client.mute();
      leaveAfterHandover(() => client.close());
    };
  }, [avatarStore, showError, identityReady, matchLink]);

  const myNameLower = (identity?.displayName || nameInput).trim().toLowerCase();

  const hasIdMatchedHost = useMemo(
    () => selfId !== null && hosts.some((h) => h.ownerUserId === selfId),
    [hosts, selfId],
  );

  const isOwnedHost = useCallback(
    (host: T3HostSummary): boolean => {
      if (host.ownerUserId) {
        return selfId !== null && host.ownerUserId === selfId;
      }
      return myNameLower.length > 0 && host.ownerName.trim().toLowerCase() === myNameLower;
    },
    [selfId, myNameLower],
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

  const resolvedVakhterTarget = useMemo(() => {
    const byHost = vakhter.threadsByHost ?? {};
    if (ownHost && byHost[ownHost.id]) {
      return { hostId: ownHost.id, threadId: byHost[ownHost.id]! };
    }
    if (vakhter.hostId && vakhter.threadId) {
      return { hostId: vakhter.hostId, threadId: vakhter.threadId };
    }
    const firstEntry = Object.entries(byHost)[0];
    if (firstEntry) {
      return { hostId: firstEntry[0], threadId: firstEntry[1] };
    }
    return { hostId: ownHost?.id ?? vakhter.hostId, threadId: vakhter.threadId };
  }, [ownHost, vakhter.hostId, vakhter.threadId, vakhter.threadsByHost]);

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
      hostId: resolvedVakhterTarget.hostId,
      threadId: resolvedVakhterTarget.threadId,
      targetThreadId: resolvedVakhterTarget.threadId,
      subtitle: vakhter.connected
        ? `${vakhter.recording ? "🔴 запись · " : ""}${vakhter.channelName ?? "Будка Вахтёра"}`
        : vakhter.enabled
          ? "Будка Вахтёра"
          : "Бот не настроен",
      status,
    };
  }, [layout, selfActiveZoneId, vakhter, resolvedVakhterTarget]);

  const isInVakhterZone = activeZone?.kind === "vakhter";
  const isInAgentZone =
    activeZone !== null &&
    (activeZone.kind === "main_desk" || activeZone.kind === "cubicle" || activeZone.kind === "vakhter");

  const activeThreadKey =
    isInAgentZone && activeZone.hostId && activeZone.targetThreadId
      ? `${activeZone.hostId}:${activeZone.targetThreadId}`
      : null;

  const sendToOffice = useCallback((message: ClientMessage) => clientRef.current?.send(message) ?? false, []);
  const [lampZoneId, setLampZoneId] = useState<string | null>(null);
  const isAskedAtLamp = asks.some(({ zoneId }) => zoneId === lampZoneId);
  const robotAsk = useRobotAsk(asks, robotCalls, selfId, isAskedAtLamp ? lampZoneId : selfActiveZoneId, sendToOffice);
  const askingZone = layout.zones.find(({ id }) => id === robotAsk?.zoneId) ?? null;
  const repliedZone = robotAsk?.isAnsweringInWords ? askingZone : null;

  const activeChannelKey = repliedZone && robotAsk ? `ask:${robotAsk.ask.id}` : isInVakhterZone ? "vakhter" : activeThreadKey;
  const draftStorageKey = `${STORAGE_DRAFT_PREFIX}${activeChannelKey ?? "hallway"}`;

  draftStorageKeyRef.current = draftStorageKey;

  useEffect(() => {
    composerDraft.setTentativeVoice("");
    const saved = localStorage.getItem(draftStorageKey) ?? "";
    composerDraft.setText(saved);
  }, [draftStorageKey]);

  const handleChangeDraft = useCallback(
    (next: string) => {
      composerDraft.setTentativeVoice("");
      voiceBaseDraftRef.current = next;
      if (voiceFinalizingRef.current) {
        ignoreVoiceTranscriptsRef.current = true;
        voiceFinalizingRef.current = false;
        clientRef.current?.send({ type: "voice_stop", abort: true });
      }
      composerDraft.setText(next);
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
    soundEngine.cue("key");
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
    if (!receivedMessagesRef.current.has(key)) {
      setLoadingThreadKey(key);
    }
    const fetchThread = () => {
      clientRef.current?.send({
        type: "request_thread_messages",
        hostId,
        threadId,
        knownMediaCount: mediaFetchedCountRef.current.get(key),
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
    clientRef.current?.send(joinMessage(nextIdentity));
  };

  const handleMoveSelf = useCallback(
    (x: number, y: number, facing: Facing, elev: number, floor: number, perch: Perch | null) => {
      clientRef.current?.send({ type: "move", x, y, facing, elev, floor, perch });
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
    setOpenBoard(null);
  }, []);
  const stepBackFromBoard = useCallback(() => setOpenBoard(null), []);

  const handleInteractFurniture = useCallback(
    (furnitureId: string) => {
      const target = furnitureRef.current.find((f) => f.id === furnitureId);
      if (target?.kind === "whiteboard") {
        setOpenBoard(furnitureId);
        return;
      }
      clientRef.current?.send({ type: "interact_furniture", furnitureId });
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

  const isBoardThere = openBoard === null || furniture.some(({ id }) => id === openBoard);
  useEffect(() => {
    if (!isBoardThere) setOpenBoard(null);
  }, [isBoardThere]);
  useEffect(() => {
    if (openBoard && joined) boardStore.step(openBoard);
  }, [openBoard, joined, boardStore]);
  useEffect(() => {
    if (openBoard) return () => boardStore.leave();
  }, [openBoard, boardStore]);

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
      matchLink.send({
        type: "report_game_result",
        furnitureId,
        score,
        won,
        summary,
      });
    },
    [matchLink],
  );

  const handleTeleportHallway = useCallback(() => {
    const h = layoutRef.current.hallwayRect;
    setWalkTarget({
      x: Math.round(h.x + Math.min(220, h.w / 2)),
      y: Math.round(h.y + h.h / 2),
    });
  }, []);

  const handleVisitSpeaker = useCallback(({ zoneId }: Pick<AgentSpeaker, "zoneId">) => {
    const desk = layoutRef.current.zones.find((zone) => zone.id === zoneId);
    if (!desk?.agentSeat) return;
    const { rect, agentSeat } = desk;
    setWalkTarget({
      x: Math.round(agentSeat.x),
      y: Math.round(2 * rect.y + rect.h - agentSeat.y),
    });
  }, []);

  const openThreadFromLetter = useCallback(
    (hostId: string, threadId: string) => {
      const desk = layoutRef.current.zones.find((zone) => zone.hostId === hostId && zone.targetThreadId === threadId);
      if (!desk) return;
      handleVisitSpeaker({ zoneId: desk.id });
      setExpandedChatOpen(true);
    },
    [handleVisitSpeaker, setExpandedChatOpen],
  );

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

  const handlePaintGraffiti = useCallback(
    (payload: {
      readonly strokeId: string;
      readonly surface: GraffitiSurface;
      readonly nx: number;
      readonly ny: number;
      readonly nz: number;
      readonly points: readonly GraffitiPoint[];
    }) => {
      clientRef.current?.send({
        type: "paint_graffiti",
        strokeId: payload.strokeId,
        surface: payload.surface,
        nx: payload.nx,
        ny: payload.ny,
        nz: payload.nz,
        points: [...payload.points],
      });
    },
    [],
  );

  const handleEquipMop = useCallback((active: boolean) => {
    clientRef.current?.send({ type: "equip_mop", active });
  }, []);

  const handleMopScrub = useCallback((x: number, y: number, radius?: number) => {
    clientRef.current?.send({ type: "mop_scrub", x, y, radius });
  }, []);

  const handleGesture = useCallback((choice: GestureChoice) => {
    clientRef.current?.send(choice);
  }, []);

  const handleCrash = useCallback(() => {
    clientRef.current?.send({ type: "vehicle_crash" });
  }, []);

  const handleChangeLook = useCallback((look: string) => clientRef.current?.send({ type: "change_look", look }), []);

  const handleThing = useCallback((request: HandsRequest) => {
    const ride = rideOf(request);
    if (ride) localStorage.setItem(LAST_RIDE_KEY, ride);
    if (request.type === "work_bench") benchStore.work(request.id, request.work);
    else clientRef.current?.send(request);
  }, []);

  const handleHitByCar = useCallback((fallsForward: boolean) => {
    clientRef.current?.send({ type: "hit_by_car", fallsForward });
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
    (messageId: string, text: string) =>
      toggleReadAloud(messageId, text, {
        followVolume: (follower) => soundEngine.followMasterVolume(follower),
        onError: showError,
      }),
    [showError, soundEngine],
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
        const self = selfIdRef.current ? avatarStore.get(selfIdRef.current) : null;
        const request = self && rideUnderFeet(self, thingStore.heldBy(self.id), localStorage.getItem(LAST_RIDE_KEY));
        if (!request) return;
        e.preventDefault();
        thingStore.expect(request, self.id);
        handleThing(request);
      }
    };
    window.addEventListener("keydown", onGlobalVakhterKey, true);
    return () => window.removeEventListener("keydown", onGlobalVakhterKey, true);
  }, [joined, soundEngine, avatarStore, thingStore, handleThing]);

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
    if (!showAudioMixer) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!audioMixerRef.current?.contains(event.target as Node)) setShowAudioMixer(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowAudioMixer(false);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [showAudioMixer]);

  const selectedQuickHost = t3Online ? ownHost : null;
  const quickProject = preferredProjectId === "__scratch__"
    ? undefined
    : selectedQuickHost?.projects.find((project) => project.id === preferredProjectId) ??
      selectedQuickHost?.projects[0];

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

  const handleToggleVoice = useCallback((autoSendOnStop = false) => {
    soundEngine.unlock();
    if (recordingRef.current) {
      autoSendVoiceOnFinalRef.current = autoSendOnStop;
      voiceFinalizingRef.current = true;
      recordingRef.current = false;
      setRecording(false);
      stopSpeakingState();
      micRef.current?.stop();
      micRef.current = null;
      clientRef.current?.send({ type: "voice_stop" });
      return;
    }

    const voiceZone = repliedZone ?? activeZone;
    const hostId =
      voiceZone?.hostId ??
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
    voiceBaseDraftRef.current = composerDraft.read().text;
    composerDraft.setTentativeVoice("");

    const useDiscordVoice = isDiscordActivity() || identity?.voiceSource === "discord";
    clientRef.current?.send({
      type: "voice_start",
      zoneId: voiceZone?.id ?? null,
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
  }, [activeZone, repliedZone, selectedQuickHost, hosts, identity?.voiceSource, showError, soundEngine, stopSpeakingState, syncExpressingState]);

  const stopVoiceForSend = useCallback(
    (client: RoomClient) => {
      autoSendVoiceOnFinalRef.current = false;
      const hadVoice = recordingRef.current || voiceFinalizingRef.current || Boolean(micRef.current);
      if (hadVoice) {
        ignoreVoiceTranscriptsRef.current = true;
        voiceFinalizingRef.current = false;
        recordingRef.current = false;
        setRecording(false);
        stopSpeakingState();
        micRef.current?.stop();
        micRef.current = null;
        client.send({ type: "voice_stop", abort: true });
      }
      voiceBaseDraftRef.current = "";
      composerDraft.setTentativeVoice("");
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

      if (repliedZone && robotAsk) {
        if (!robotAsk.answerInWords(text)) {
          showError("Connection lost — message kept in draft. Retry in a second.");
          return false;
        }
        stopVoiceForSend(client);
        lastSentDraftRef.current = { text, sentAt: Date.now() };
        localStorage.removeItem(draftStorageKey);
        return true;
      }

      if (isInVakhterZone) {
        const ok = client.send({
          type: "send_vakhter_message",
          text,
          attachments,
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
          attachments,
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
      const isScratch = !quickProject;
      const ok = client.send({
        type: "launch_thread",
        hostId: selectedQuickHost.id,
        projectId: quickProject?.id ?? null,
        title: deriveRoomTitle(text),
        message: text,
        attachments,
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
      repliedZone,
      robotAsk,
      isInVakhterZone,
      isInAgentZone,
      activeZone,
      selectedQuickHost,
      quickProject,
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

  const isOwnRoom = useCallback(
    ({ hostId, ownerUserId, ownerName }: OfficeRoom): boolean => {
      if (ownedHostIds.has(hostId)) return true;
      if (ownerUserId) {
        if (ownerUserId === selfId) return true;
        if (hasIdMatchedHost) return false;
      }
      const myName = (identity?.displayName || nameInput).trim().toLowerCase();
      return myName.length > 0 && ownerName.trim().toLowerCase() === myName;
    },
    [ownedHostIds, selfId, hasIdMatchedHost, identity, nameInput],
  );
  const isActiveRoomOwner = activeRoom !== null && isOwnRoom(activeRoom);

  const roomOf = (furnitureId: string): OfficeRoom | null => {
    const item = furniture.find(({ id }) => id === furnitureId);
    return layout.rooms.find(({ rect }) => item && item.x >= rect.x && item.x <= rect.x + rect.w && item.y >= rect.y && item.y <= rect.y + rect.h) ?? null;
  };
  const openBoardRoom = openBoard ? roomOf(openBoard) : null;
  const boardLockedReason =
    !openBoardRoom || (openBoardRoom.hostEnabled && (openBoardRoom.unlocked || isOwnRoom(openBoardRoom)))
      ? null
      : `${openBoardRoom.isPrivate ? "Private room" : "Locked"}: only ${openBoardRoom.ownerName} draws here`;
  const boardReaders = useMemo(
    () =>
      layout.rooms
        .filter((room) => room.hostEnabled && (room.unlocked || isOwnRoom(room)))
        .toSorted((a, b) => Number(b.id === openBoardRoom?.id) - Number(a.id === openBoardRoom?.id))
        .map(({ hostId, threadId, title }) => ({ hostId, threadId, title })),
    [layout.rooms, isOwnRoom, openBoardRoom?.id],
  );
  const handleSendBoard = useCallback(
    ({ hostId, threadId }: BoardReader, words: string, board: string): boolean => {
      const text = `${words}\n\n(The drawing hangs on whiteboard ${board} in the office: office_whiteboard_look returns its Excalidraw elements, office_whiteboard_draw draws on it.)`;
      const isSent = clientRef.current?.send({ type: "send_message", hostId, threadId, text, mode: "auto", attachments: [boardPicture(boardStore.pictureOn(board)!)] }) ?? false;
      if (!isSent) showError("Connection lost. Try again in a second.");
      return isSent;
    },
    [showError, boardStore],
  );
  const boardAtHand = useSyncExternalStore(boardStore.subscribe, () => {
    const inked = furniture.filter(({ id, kind }) => kind === "whiteboard" && !boardStore.isBlank(id));
    return (inked.find(({ id }) => activeRoom && roomOf(id)?.id === activeRoom.id) ?? inked[0])?.id ?? null;
  });

  const vakhterReady = useMemo(
    () => hosts.some((h) => h.enabled && h.connected),
    [hosts],
  );
  const sceneVakhter = useMemo<VakhterStatus>(
    () =>
      vakhter.phase === "offline" && vakhterReady
        ? { ...vakhter, phase: "idle" }
        : vakhter,
    [vakhter, vakhterReady],
  );

  const canWriteRoom = useCallback(
    ({ hostId, hostEnabled, ownerUserId, unlocked, isPrivate }: OfficeRoom) =>
      hostEnabled && (ownedHostIds.has(hostId) || ownerUserId === selfId || (unlocked && !isPrivate)),
    [ownedHostIds, selfId],
  );
  const writableRobots = useMemo(() => {
    const rooms = new Set(layout.rooms.filter(canWriteRoom).map(({ id }) => id));
    return layout.zones.filter(({ kind, roomId, targetThreadId, writable }) => kind !== "vakhter" && targetThreadId && writable && roomId && rooms.has(roomId));
  }, [canWriteRoom, layout]);
  const bellMeeting = meetings.find(({ tableId }) => tableId === bellTableId);

  const activeRoomUnlocked = activeRoom?.unlocked ?? false;
  const activeRoomOffline = activeRoom ? !activeRoom.hostEnabled : false;
  const canWriteActiveZone = isInVakhterZone
    ? vakhterReady
    : !isInAgentZone || (!activeRoomOffline && (isActiveRoomOwner || activeRoomUnlocked));
  canWriteActiveZoneRef.current = canWriteActiveZone;
  const isLoadingActiveMessages =
    activeThreadKey !== null &&
    loadingThreadKey === activeThreadKey &&
    (isActiveRoomOwner || !activeRoom?.isPrivate);

  const activeComposerDisabled = isInVakhterZone
    ? !canWriteActiveZone
    : !activeZone?.hostId || !activeZone.targetThreadId || !canWriteActiveZone;
  const activeComposerLockedReason = !canWriteActiveZone
    ? activeRoomOffline
      ? `${activeRoom?.ownerName || "Owner"}'s T3 is turned off`
      : isInVakhterZone
        ? "No connected T3 host available"
        : activeRoom?.isPrivate
          ? `Private room — only ${activeRoom.ownerName || "the owner"} can read it`
          : `Locked by ${activeRoom?.ownerName || "owner"} — view only`
    : null;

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

  const handleExpandChat = useCallback(() => setExpandedChatOpen(true), []);

  const handleSelectVakhter = useCallback(() => {
    const boothZone = layout.zones.find((z) => z.kind === "vakhter");
    if (boothZone) {
      if (selfActiveZoneId !== boothZone.id) {
        setWalkTarget({
          x: Math.round(boothZone.rect.x + boothZone.rect.w / 2),
          y: Math.round(boothZone.rect.y + boothZone.rect.h - 14),
        });
      }
      setComposerZoneId(boothZone.id);
    }
    if (resolvedVakhterTarget.hostId && resolvedVakhterTarget.threadId) {
      clientRef.current?.send({
        type: "request_thread_messages",
        hostId: resolvedVakhterTarget.hostId,
        threadId: resolvedVakhterTarget.threadId,
      });
    }
  }, [layout.zones, resolvedVakhterTarget, selfActiveZoneId, setComposerZoneId]);

  const handleOpenMediaLightbox = useCallback(
    (items: readonly StandMediaItem[], index: number) => {
      if (items.length === 0) return;
      setMediaLightbox({ items, index: Math.max(0, Math.min(items.length - 1, index)) });
    },
    [],
  );

  useEffect(() => {
    if (!joined) return;
    for (const zone of layout.zones) {
      if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
      if (!zone.hostId || !zone.threadId) continue;
      const targetThreadId = zone.targetThreadId ?? zone.threadId;
      const key = `${zone.hostId}:${targetThreadId}`;
      const summaryCount = standSummaryByKey.get(key)?.mediaCount;
      const parent = threads.find((t) => t.hostId === zone.hostId && t.id === zone.threadId);
      const threadCount = zone.kind === "cubicle" && zone.subagentId
        ? parent?.subagents.find((s) => s.id === zone.subagentId)?.mediaCount
        : parent?.mediaCount;
      const count = Math.max(summaryCount ?? 0, threadCount ?? 0);
      const loaded = mediaFetchedCountRef.current.get(key) ?? 0;
      if (count > loaded && count !== mediaRequestedCountRef.current.get(key)) {
        const sent = clientRef.current?.send({
          type: "request_thread_messages",
          hostId: zone.hostId,
          threadId: targetThreadId,
          knownMediaCount: loaded,
        });
        if (sent) mediaRequestedCountRef.current.set(key, count);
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
        knownMediaCount: mediaFetchedCountRef.current.get(`${activeStand.hostId}:${activeStand.threadId}`),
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
      browserTabCount: thread?.browserTabCount ?? 0,
      deviceCount: Math.max(thread?.deviceCount ?? 0, devicesByKey[activeStandKey]?.length ?? 0),
    });
    return derived.includes(activeStand.kind) ? derived : [...derived, activeStand.kind];
  }, [activeStand, activeStandKey, standSummaryByKey, threads, devicesByKey]);

  const handleSendMatchEvent = useCallback(
    (
      furnitureId: string,
      kind: ActiveMiniGame["kind"],
      payload: Record<string, unknown>,
    ) => {
      matchLink.send({
        type: "minigame_event",
        furnitureId,
        kind,
        payload,
      });
    },
    [matchLink],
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

  const registerBubble = useCallback((key: string) => (element: HTMLElement | null) => {
    if (element) bubbleAnchorElsRef.current.set(key, element);
    else bubbleAnchorElsRef.current.delete(key);
  }, []);

  const registerComposer = useCallback((element: HTMLDivElement | null) => {
    if (!selfId) return;
    const key = `avatar:${selfId}`;
    if (element) bubbleAnchorElsRef.current.set(key, element);
    else bubbleAnchorElsRef.current.delete(key);
  }, [selfId]);

  const activeZoneId = activeZone?.id ?? null;
  const hasBeenInZoneRef = useRef(false);
  useEffect(() => {
    hasBeenInZoneRef.current ||= activeZoneId !== null;
    if (hasBeenInZoneRef.current) {
      setComposerZoneId((zoneId) => (zoneId === activeZoneId ? zoneId : null));
    }
  }, [activeZoneId, setComposerZoneId]);

  const threadComposer = !repliedZone && isInAgentZone && activeZone.writable &&
    !activeZone.targetThreadId?.startsWith("thread:subagent:");
  const threadComposerOpen = threadComposer && composerZoneId === activeZoneId;
  const threadSettings = threadComposer && !isInVakhterZone && activeZoneHost &&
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
    ) : null;
  const quickComposer = !repliedZone && !threadComposer && showQuickLaunch && selectedQuickHost;
  const composer = (
    <ComposerBar
      autoFocus={threadComposerOpen || Boolean(quickComposer) || repliedZone !== null}
      draft={composerDraft}
      attachments={threadComposer && activeComposerDisabled ? EMPTY_ATTACHMENTS : activeDraftAttachments}
      recording={recording}
      disabled={threadComposer && activeComposerDisabled}
      lockedReason={threadComposer ? activeComposerLockedReason : null}
      headerSlot={expandedChatOpen ? threadSettings : null}
      onChangeDraft={handleChangeDraft}
      onChangeAttachments={handleChangeDraftAttachments}
      onAttachBoard={
        boardAtHand
          ? () => {
              const picture = boardPicture(boardStore.pictureOn(boardAtHand)!);
              handleChangeDraftAttachments((prev) => [...prev, picture].slice(0, 8));
            }
          : null
      }
      onTypingPulse={handleTypingPulse}
      onToggleVoice={handleToggleVoice}
      onSend={(text, mode, attachments) => {
        const sent = handleSendMessage(text, mode, attachments);
        if (sent) {
          setShowQuickLaunch(false);
          if (!expandedChatOpen) setComposerZoneId(null);
        }
        return sent;
      }}
    />
  );

  const blockedByJoinModal =
    Boolean(authLoginPrompt) ||
    Boolean(identityFailed) ||
    (identityReady && !joined && (!identity || identity.displayName.trim().length === 0));

  return (
    <div className="app-shell">
      <div className="workspace">
        <div className="stage-container">
          <OfficeScene3D
            key={graphicsLife}
            onGraphicsLost={() => setGraphicsLost(true)}
            onGraphicsReturned={() => {
              releaseAll();
              setGraphicsLife((life) => life + 1);
            }}
            needsCursor={
              buildMode ||
              showAddThreadMenu ||
              showQuickLaunch ||
              showHostModal ||
              showWardrobe ||
              threadComposerOpen ||
              expandedChatOpen ||
              Boolean(openBoard || isReadingLetter || activeMiniGame || activeStand || mediaLightbox)
            }
            onUseMirror={() => setShowWardrobe(true)}
            onChangeLook={handleChangeLook}
            layout={layout}
            layoutKey={layoutKey}
            covered={!joined && !blockedByJoinModal}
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
            mopScrubEvents={mopScrubEvents}
            graffitiStrokes={graffitiStrokes}
            buildMode={buildMode}
            buildTool={buildTool}
            sidebarWidth={0}
            behindBlur={expandedChatOpen && isInAgentZone}
            serverClockOffsetMs={serverClockOffsetMs}
            weatherSeed={weatherSeed}
            onPlaceFurniture={handlePlaceFurniture}
            onRemoveFurniture={handleRemoveFurniture}
            onInteractFurniture={handleInteractFurniture}
            onRingBell={setBellTableId}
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
            onCrash={handleCrash}
            onHitByCar={handleHitByCar}
            thingStore={thingStore}
            motorStore={motorStore}
            arcadeStore={arcadeStore}
            boardStore={boardStore}
            pageStore={pageStore}
            mailStore={mailStore}
            gongStore={gongStore}
            openBoard={openBoard}
            benchStore={benchStore}
            switchboard={switchboard}
            elsewhereStore={elsewhereStore}
            streetNews={streetNews}
            onThing={handleThing}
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
            vakhter={sceneVakhter}
            catNewsRef={catNewsRef}
            send={sendToOffice}
            janitorRef={janitorStateRef}
            robotCallsRef={robotCallsRef}
            meetingsRef={meetingsRef}
            onPressLamp={setLampZoneId}
            bubbleAnchorElsRef={bubbleAnchorElsRef}
            onSelectVakhter={handleSelectVakhter}
          />

          {!isReadingLetter && <WorldBubblesOverlay
            bubbleAnchorElsRef={bubbleAnchorElsRef}
            activeZone={activeZone}
            activeRoom={activeRoom}
            activeMessages={activeMessages}
            activeActivity={activeActivity}
            activeThreadStatus={activeThreadStatus}
            loadingActiveMessages={isLoadingActiveMessages}
            isActiveRoomOwner={!isInVakhterZone && isActiveRoomOwner}
            activeRoomUnlocked={isInVakhterZone || activeRoomUnlocked}
            activeRoomOffline={!isInVakhterZone && activeRoomOffline}
            onExpandChat={handleExpandChat}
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
            robotAskCard={
              robotAsk && askingZone ? <RobotAskCard ask={robotAsk} zone={askingZone} anchor={registerBubble} /> : null
            }
            expandedChatOpen={expandedChatOpen}
            speaker={agentSpeech?.speaker ?? null}
            onVisitSpeaker={handleVisitSpeaker}
          />}

          <div className="floating-hud">
            <button
              type="button"
              className="hud-segment"
              onClick={handleTeleportHallway}
              aria-label="Hallway"
              title="Teleport to Hallway"
            >
              <Home size={18} />
              <span>Hallway</span>
            </button>

            <div className="hud-anchor" ref={threadPopoverRef}>
              <button
                type="button"
                className={`hud-segment ${showAddThreadMenu ? "is-active" : ""}`}
                aria-label="Threads"
                aria-expanded={showAddThreadMenu}
                title="Threads"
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
              aria-label="Build"
              aria-pressed={buildMode}
              title="Build"
              onMouseEnter={preloadFurnitureThumbAtlas}
              onClick={() => {
                preloadFurnitureThumbAtlas();
                setBuildMode((v) => !v);
              }}
            >
              <Armchair size={18} />
              <span>Build</span>
            </button>

            <GestureMenu isDisabled={!isPlaying} onGesture={handleGesture} />

            <LookButton
              isInviting={isPlaying && isNewToWardrobe}
              onInvited={noticeWardrobe}
              isDisabled={selfLook === null}
              onOpen={() => setShowWardrobe(true)}
            />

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

            {agentSpeech && agentSpeech.allowedHostIds.length > 0 && vakhter.connected && (
              <AgentSpeechControl
                state={agentSpeech}
                onSetPaused={(paused) =>
                  clientRef.current?.send({ type: "set_agent_speech_paused", paused })
                }
                onVisitSpeaker={handleVisitSpeaker}
              />
            )}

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
                  <ConsentSwitch
                    label="Let robots come to me"
                    hint="When they wait for an answer"
                    allowed={!doNotDisturb}
                    onChange={(allowed) => sendToOffice({ type: "set_do_not_disturb", active: !allowed })}
                  />
                  {agentSpeech && ownHost && vakhter.enabled && (
                    <ConsentSwitch
                      label="Let my agents speak in the call"
                      hint="Experimental"
                      allowed={agentSpeech.allowedHostIds.includes(ownHost.id)}
                      onChange={(allowed) =>
                        clientRef.current?.send({
                          type: "set_agent_speech_allowed",
                          hostId: ownHost.id,
                          allowed,
                        })
                      }
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {selfHoldingMop && !buildMode && !activeMiniGame && (
            <div className="equipped-gear-hud">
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
            </div>
          )}

          {mediaLightbox && (
            <Suspense fallback={null}>
              <MediaLightbox
                items={mediaLightbox.items}
                index={mediaLightbox.index}
                onChangeIndex={(nextIdx) =>
                  setMediaLightbox((prev) => (prev ? { ...prev, index: nextIdx } : null))
                }
                onClose={() => setMediaLightbox(null)}
              />
            </Suspense>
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
            <Suspense fallback={null}>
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
            </Suspense>
          )}

          {buildMode && (
            <BuildDock
              buildTool={buildTool}
              onSelectTool={setBuildTool}
              onToggleDelete={handleToggleBuildDelete}
              onDone={handleCloseBuildMode}
            />
          )}
          {!buildMode && !activeMiniGame && !openBoard && !isReadingLetter && !expandedChatOpen && (
            <div className={threadComposerOpen || quickComposer || repliedZone ? "world-bubbles-layer composer-layer" : "floating-bottom-dock"}>
              {repliedZone && robotAsk ? (
                <WorldComposer
                  key={robotAsk.ask.id}
                  anchor={registerComposer}
                  project={`Answer ${repliedZone.label}`}
                  model={undefined}
                  settings={null}
                  onClose={robotAsk.stopWords}
                >
                  {composer}
                </WorldComposer>
              ) : threadComposerOpen ? (
                <WorldComposer
                  key={activeZone.id}
                  anchor={registerComposer}
                  project={isInVakhterZone ? activeZone.label : activeThreadSummary?.projectName || activeZone.label}
                  model={activeThreadModelSelection?.model}
                  settings={threadSettings}
                  onExpand={() => setExpandedChatOpen(true)}
                  onClose={() => setComposerZoneId(null)}
                >
                  {composer}
                </WorldComposer>
              ) : quickComposer ? (
                <WorldComposer
                  anchor={registerComposer}
                  project={
                    <ProjectPicker
                      projects={selectedQuickHost.projects}
                      selected={quickProject}
                      onSelect={(id) => {
                        setQuickProjectId(id);
                        localStorage.setItem(STORAGE_PROJECT_KEY, id);
                      }}
                    />
                  }
                  model={quickModelSelection?.model}
                  onClose={() => setShowQuickLaunch(false)}
                  settings={
                    <>
                      <button
                        type="button"
                        className="ql-worktree-toggle"
                        aria-pressed={quickWorktree && Boolean(quickProject)}
                        disabled={!quickProject}
                        onClick={() => setQuickWorktree((value) => !value)}
                        title="Isolated Git worktree"
                      >
                        <GitBranch size={18} />
                        Worktree
                      </button>
                      <ModelSelectorBar
                        providers={selectedQuickHost.providers}
                        selection={quickModelSelection}
                        runtimeMode={quickRuntimeMode}
                        interactionMode={quickInteractionMode}
                        canEditModes
                        onChangeSelection={handleChangeQuickModelSelection}
                        onChangeRuntimeMode={handleChangeQuickRuntimeMode}
                        onChangeInteractionMode={handleChangeQuickInteractionMode}
                      />
                    </>
                  }
                >
                  {composer}
                </WorldComposer>
              ) : threadComposer ? (
                <button
                  type="button"
                  className="floating-new-task-pill"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => setComposerZoneId(activeZoneId)}
                >
                  <Plus size={16} />
                  New Message
                </button>
              ) : (
                <button
                  type="button"
                  className="floating-new-task-pill"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => selectedQuickHost ? setShowQuickLaunch(true) : setShowHostModal(true)}
                >
                  <Plus size={16} />
                  {selectedQuickHost ? "New Thread" : "Connect T3"}
                </button>
              )}
            </div>
          )}
        </div>

        {bellTableId && !bellMeeting && (
          <MeetingPlanner tableId={bellTableId} robots={writableRobots} send={sendToOffice} onClose={() => setBellTableId(null)} />
        )}
        {bellMeeting && (
          <MeetingChat
            meeting={bellMeeting}
            canSpeak={bellMeeting.robots.every(({ zoneId }) => writableRobots.some(({ id }) => id === zoneId))}
            send={sendToOffice}
            onClose={() => setBellTableId(null)}
          />
        )}

        {expandedChatOpen && isInAgentZone && activeZone && (
          <div
            className="fullscreen-chat-backdrop"
            onWheel={(e) => e.stopPropagation()}
            {...expandedChatBackdropDismiss}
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
                              : activeRoom?.isPrivate
                                ? "Private: only you can read it. Click to open it to everyone"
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
                <Suspense fallback={null}>
                  <AgentPanel
                    activeZone={activeZone}
                    occupantCount={activeZoneOccupants}
                    messages={activeMessages}
                    activity={activeActivity}
                    threadStatus={activeThreadStatus}
                    loadingMessages={isLoadingActiveMessages}
                    isRoomOwner={!isInVakhterZone && isActiveRoomOwner}
                    roomUnlocked={isInVakhterZone || activeRoomUnlocked}
                    roomPrivate={activeRoom?.isPrivate ?? false}
                    roomOffline={!isInVakhterZone && activeRoomOffline}
                    roomOwnerName={activeRoom?.ownerName ?? ""}
                    userColorByName={userColorByName}
                    onReadAloud={handleReadAloud}
                    onSettleRoom={handleSettleRoom}
                    onToggleRoomLock={handleToggleRoomLock}
                    hideFloatingActions
                  >
                    {threadComposer && composer}
                  </AgentPanel>
                </Suspense>
              </div>
            </div>
          </div>
        )}
      </div>

      {authLoginPrompt && (
        <div className="join-overlay">
          <div className="modal" role="dialog" aria-label="Discord sign-in">
            <h1 className="brand">
              <OfficeLantern />
              {roomName}
            </h1>
            <p className="modal-subtitle">
              {authLoginPrompt.errorMessage ??
                "Вход только для участников Discord-сервера с ботом T3 Office."}
            </p>
            <div className="modal-footer">
              <a className="btn primary" href={withBasePath(authLoginPrompt.loginUrl)}>
                Войти через Discord
              </a>
            </div>
          </div>
        </div>
      )}

      {identityFailed && (
        <div className="join-overlay">
          <div className="modal" role="alert">
            <p className="modal-subtitle">{identityFailed}</p>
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
            <h1 className="brand">
              <OfficeLantern />
              {roomName}
            </h1>
            <div className="field">
              <label htmlFor="join-display-name">Display name</label>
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
              {connected ? <>Enter office <ArrowRight size={20} /></> : "Connecting…"}
            </button>
          </form>
        </div>
      )}

      {isReadingLetter && (
        <Suspense fallback={null}>
          <LetterReader store={mailStore} onOpenThread={openThreadFromLetter} />
        </Suspense>
      )}

      {openBoard && (
        <Suspense fallback={null}>
          <WhiteboardDesk
            key={openBoard}
            board={openBoard}
            store={boardStore}
            people={avatarStore}
            lockedReason={boardLockedReason}
            readers={boardReaders}
            onSend={handleSendBoard}
            onClose={stepBackFromBoard}
          />
        </Suspense>
      )}

      {showWardrobe && selfLook !== null && (
        <Suspense fallback={null}>
          <Wardrobe
            lookCode={selfLook}
            onChange={handleChangeLook}
            onClose={() => setShowWardrobe(false)}
          />
        </Suspense>
      )}

      {showHostModal && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {activeStand?.kind === "browser" && (
        <Suspense fallback={null}>
          <PagesDesk key={activeStandKey} thread={activeStand} store={pageStore} onClose={handleCloseStand} />
        </Suspense>
      )}

      {activeStand && activeStand.kind !== "browser" && activeStandKey && (
        <Suspense fallback={null}>
          <AgentStandBoard
            open={true}
            activeKind={activeStand.kind}
            availableKinds={activeStandAvailableKinds}
            agentTitle={activeStand.agentTitle}
            agentSubtitle={activeStand.agentSubtitle}
            hostId={activeStand.hostId}
            threadId={activeStand.threadId}
            media={mediaItemsByKey.get(activeStandKey) ?? []}
            devices={devicesByKey[activeStandKey] ?? []}
            onSelectKind={handleSelectStandKind}
            onClose={handleCloseStand}
            onRefresh={handleRefreshStand}
          />
        </Suspense>
      )}

      <OfficeLoader
        roomName={roomName}
        connected={connected}
        joined={joined}
        sceneReady={sceneReady}
        onFinished={startPlaying}
        blockedByJoinModal={blockedByJoinModal}
      />

      <ReleaseBanner store={gongStore} />
      {errorToast && <div className="toast-error">{errorToast}</div>}
      {areGraphicsLost && (
        <div className="toast-error" role="status">
          The graphics card restarted. The picture comes back by itself within two minutes.
        </div>
      )}
    </div>
  );
}
