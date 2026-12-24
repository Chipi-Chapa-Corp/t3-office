import { z } from "zod";
import { AnswerAskSchema, AsksForYouSchema, RobotCallsSchema, SendRobotBackSchema, SetDoNotDisturbSchema } from "./asks.ts";
import { ConveneMeetingSchema, DismissMeetingSchema, MeetingsSchema, SayAtMeetingSchema } from "./meeting.ts";
import { CatNewsSchema } from "./cat.ts";
import { LookCodeSchema } from "./look.ts";
import { QuarterNameSchema } from "./quarters.ts";
import {
  T3ActivityItemSchema,
  StandMediaSchema,
  T3DeviceSessionSchema,
  T3HostSummarySchema,
  T3InteractionModeSchema,
  T3MessageSchema,
  T3ModelSelectionSchema,
  T3RuntimeModeSchema,
  T3SendModeSchema,
  T3StandSummarySchema,
  T3SubagentNodeSchema,
  T3ThreadConfigSchema,
  T3ThreadStatusSchema,
  T3ThreadSummarySchema,
  UploadAttachmentInputSchema,
} from "./t3.ts";
import { CellarChangedSchema, CellarStateSchema, PullLeverSchema, StayInCellarSchema } from "./cellar.ts";
import { BenchSchema, BenchUpdatedSchema, WorkBenchSchema } from "./benches.ts";
import { ChronicleOpenedSchema, DeedToldSchema, ElsewhereSchema, EnterElsewhereSchema, LeaveElsewhereSchema, RestartElsewhereSchema, TellDeedSchema } from "./elsewhere.ts";
import { FacingSchema } from "./facing.ts";
import { CabJobSchema, CabOrderSchema, StreetReportSchema } from "./streets.ts";
import { ChampionsChangedSchema, ChampionsSchema, PlayRunSchema, RunPlayedSchema, RunSchema, RunStartedSchema, StartRunSchema } from "./arcade/run.ts";
import { reanchorInQuarter } from "./walkable.ts";
import {
  AddBoardFileSchema,
  BoardChangedSchema,
  BoardFileAddedSchema,
  BoardOpenedSchema,
  BoardPicturedSchema,
  BoardPointedSchema,
  ChangeBoardSchema,
  FinishSketchSchema,
  PictureBoardSchema,
  PointOnBoardSchema,
  SketchWantedSchema,
  StepToBoardSchema,
  WatchBoardsSchema,
} from "./whiteboard.ts";
import { LetterOpenedSchema, OpenLetterSchema, RackShownSchema, ThrowLetterAwaySchema, YourEnvelopesSchema } from "./mail.ts";
import { PagePicturedSchema, PagesShownSchema, SharePagesSchema, WatchPagesSchema } from "./pages.ts";
import { CountThingSchema, CourseSchema, DriveThingSchema, FinishThingSchema, KickThingSchema, MakeThingSchema, PutThingSchema, ReturnThingSchema, ShareThingSchema, SignalThingSchema, SnapThingSchema, TakeThingSchema, ThingStateSchema, UseThingSchema, WaterThingsSchema, WearThingSchema, WriteThingSchema, type DriveThing, type ThingRequest, type ThingSignal } from "./things.ts";

export const PointSchema = z.object({
  x: z.number(),
  y: z.number(),
});
export type Point = z.infer<typeof PointSchema>;

export const RectSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});
export type Rect = z.infer<typeof RectSchema>;

export const ZoneKindSchema = z.enum(["hallway", "main_desk", "cubicle", "new_room_door", "vakhter"]);
export type ZoneKind = z.infer<typeof ZoneKindSchema>;

export const OfficeZoneSchema = z.object({
  id: z.string(),
  kind: ZoneKindSchema,
  rect: RectSchema,
  roomId: z.string().nullable(),
  hostId: z.string().nullable(),
  threadId: z.string().nullable(),
  targetThreadId: z.string().nullable(),
  subagentId: z.string().nullable(),
  label: z.string(),
  subtitle: z.string().nullable(),
  status: T3ThreadStatusSchema.nullable(),
  writable: z.boolean(),
  accentColor: z.string(),
  provider: z.string().nullable().default(null),
  agentSeat: PointSchema.nullable(),
});
export type OfficeZone = z.infer<typeof OfficeZoneSchema>;

export const OfficeRoomSchema = z.object({
  id: z.string(),
  hostId: z.string(),
  threadId: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  title: z.string(),
  status: T3ThreadStatusSchema,
  ownerName: z.string().default(""),
  ownerUserId: z.string().nullable().default(null),
  ownerColor: z.string().default("#38bdf8"),
  unlocked: z.boolean().default(false),
  isPrivate: z.boolean().default(false),
  hostEnabled: z.boolean().default(true),
  rect: RectSchema,
  doorRect: RectSchema,
  mainDeskZoneId: z.string(),
  cubicleZoneIds: z.array(z.string()),
});
export type OfficeRoom = z.infer<typeof OfficeRoomSchema>;

export const JanitorRoomSchema = z.object({
  id: z.string(),
  rect: RectSchema,
  doorRect: RectSchema,
  bedRect: RectSchema,
  mopSpot: z.object({ x: z.number(), y: z.number() }),
  label: z.string(),
});
export type JanitorRoom = z.infer<typeof JanitorRoomSchema>;

export const JanitorPhaseSchema = z.enum([
  "sleeping",
  "waking",
  "grabbing_mop",
  "patrolling",
  "scrubbing",
  "returning_mop",
  "returning_bed",
  "lying_down",
  "unconscious",
  "recovering",
]);
export type JanitorPhase = z.infer<typeof JanitorPhaseSchema>;

export const JANITOR_ID = "npc:janitor";
export const JANITOR_KNOCKOUT_MS = 60_000;
export const JANITOR_FALL_MS = 700;
export const JANITOR_RECOVER_MS = 2_600;
export const JANITOR_LIE_DOWN_MS = 10_000;
export const JANITOR_GET_UP_MS = 7_200;

export const JanitorKnockoutSchema = z.object({
  angle: z.number(),
  impactAt: z.number(),
  settledAt: z.number(),
  wakeAt: z.number(),
});
export type JanitorKnockout = z.infer<typeof JanitorKnockoutSchema>;

export const JanitorStateSchema = z.object({
  x: z.number(),
  y: z.number(),
  angle: z.number(),
  phase: JanitorPhaseSchema,
  holdingMop: z.boolean(),
  scrubTargetX: z.number().nullable(),
  scrubTargetY: z.number().nullable(),
  sleepRemainingMs: z.number(),
  targetRoomTitle: z.string().nullable(),
  knockout: JanitorKnockoutSchema.nullable(),
  droppedMop: z.object({ x: z.number(), y: z.number(), angle: z.number() }).nullable(),
});
export type JanitorState = z.infer<typeof JanitorStateSchema>;

export const OfficeLayoutSchema = z.object({
  width: z.number(),
  height: z.number(),
  hallwayRect: RectSchema,
  rooms: z.array(OfficeRoomSchema),
  zones: z.array(OfficeZoneSchema),
  newRoomDoor: OfficeZoneSchema,
  janitorRoom: JanitorRoomSchema.optional(),
  quarters: z.array(QuarterNameSchema).readonly(),
});
export type OfficeLayout= z.infer<typeof OfficeLayoutSchema>;

export const VoiceSourceKindSchema = z.enum(["browser", "discord"]);
export type VoiceSourceKind = z.infer<typeof VoiceSourceKindSchema>;

export const VakhterPhaseSchema = z.enum([
  "offline",
  "idle",
  "listening",
  "thinking",
  "speaking",
  "error",
]);
export type VakhterPhase = z.infer<typeof VakhterPhaseSchema>;

export const VakhterStatusSchema = z.object({
  enabled: z.boolean(),
  connected: z.boolean(),
  phase: VakhterPhaseSchema,
  channelName: z.string().nullable(),
  guildId: z.string().nullable(),
  hostId: z.string().nullable(),
  threadId: z.string().nullable(),
  threadsByHost: z.record(z.string(), z.string()).optional(),
  activeSpeakers: z.array(z.string()),
  activeTranscript: z.string(),
  lastCommand: z.string().nullable(),
  lastReply: z.string().nullable(),
  lastError: z.string().nullable(),
  recording: z.boolean(),
  updatedAt: z.number(),
});
export type VakhterStatus = z.infer<typeof VakhterStatusSchema>;

export function createDefaultVakhterStatus(enabled = false): VakhterStatus {
  return {
    enabled,
    connected: false,
    phase: "offline",
    channelName: null,
    guildId: null,
    hostId: null,
    threadId: null,
    activeSpeakers: [],
    activeTranscript: "",
    lastCommand: null,
    lastReply: null,
    lastError: null,
    recording: false,
    updatedAt: Date.now(),
  };
}

export const AgentSpeakerSchema = z.object({
  name: z.string(),
  zoneId: z.string(),
});
export type AgentSpeaker = z.infer<typeof AgentSpeakerSchema>;

export const AgentSpeechStateSchema = z.object({
  allowedHostIds: z.array(z.string()),
  paused: z.boolean(),
  speaker: AgentSpeakerSchema.nullable(),
  waiting: z.number().int().nonnegative(),
  waitingSeconds: z.number().nonnegative(),
});
export type AgentSpeechState = z.infer<typeof AgentSpeechStateSchema>;

export function getVakhterBoothRect(hallwayRect: Rect): Rect {
  return {
    x: hallwayRect.x + 14,
    y: hallwayRect.y + 4,
    w: 56,
    h: 40,
  };
}

export const WORLD_SCALE = 0.04;
const ROAD_OUTER_SIDEWALK_OFFSET_WORLD = 9.4 + 5.6 + 1.55;

interface RoadFrame {
  readonly qCX: number;
  readonly qCZ: number;
  readonly qW: number;
  readonly qD: number;
  readonly outerHalfW: number;
  readonly outerHalfD: number;
}

const roadFrames = new WeakMap<OfficeLayout, RoadFrame>();

function getExteriorRoadFrameWorld(layout: OfficeLayout): RoadFrame {
  const known = roadFrames.get(layout);
  if (known) return known;
  const frame = computeExteriorRoadFrameWorld(layout);
  roadFrames.set(layout, frame);
  return frame;
}

function computeExteriorRoadFrameWorld(layout: OfficeLayout): RoadFrame {
  const h = layout.hallwayRect;
  const d = layout.newRoomDoor.rect;
  let bMinX = h.x * WORLD_SCALE;
  let bMaxX = Math.max(h.x + h.w, d.x + d.w) * WORLD_SCALE;
  let bMinZ = h.y * WORLD_SCALE;
  let bMaxZ = (h.y + h.h) * WORLD_SCALE;
  for (const room of layout.rooms) {
    const r = room.rect;
    bMinX = Math.min(bMinX, r.x * WORLD_SCALE);
    bMaxX = Math.max(bMaxX, (r.x + r.w) * WORLD_SCALE);
    bMinZ = Math.min(bMinZ, r.y * WORLD_SCALE);
    bMaxZ = Math.max(bMaxZ, (r.y + r.h) * WORLD_SCALE);
  }
  if (layout.janitorRoom) {
    const r = layout.janitorRoom.rect;
    bMinX = Math.min(bMinX, r.x * WORLD_SCALE);
    bMaxX = Math.max(bMaxX, (r.x + r.w) * WORLD_SCALE);
    bMinZ = Math.min(bMinZ, r.y * WORLD_SCALE);
    bMaxZ = Math.max(bMaxZ, (r.y + r.h) * WORLD_SCALE);
  }
  const occW = Math.max(8, Math.max(4, bMaxX - bMinX));
  const occD = Math.max(8, Math.max(4, bMaxZ - bMinZ));
  const occCX = (bMinX + bMaxX) / 2;
  const occCZ = (bMinZ + bMaxZ) / 2;
  const qCX = Math.round(occCX / 4) * 4;
  const qCZ = Math.round(occCZ / 4) * 4;
  const qW = Math.ceil((occW + Math.abs(qCX - occCX) * 2) / 12) * 12;
  const qD = Math.ceil((occD + Math.abs(qCZ - occCZ) * 2) / 12) * 12;
  return {
    qCX,
    qCZ,
    qW,
    qD,
    outerHalfW: qW / 2 + ROAD_OUTER_SIDEWALK_OFFSET_WORLD,
    outerHalfD: qD / 2 + ROAD_OUTER_SIDEWALK_OFFSET_WORLD,
  };
}

export function getOfficeFootprint(layout: OfficeLayout): { readonly width: number; readonly depth: number; readonly centerX: number; readonly centerZ: number } {
  const { qW, qD, qCX, qCZ } = getExteriorRoadFrameWorld(layout);
  return { width: qW, depth: qD, centerX: qCX, centerZ: qCZ };
}

export function getSkateparkBounds(layout: OfficeLayout): Rect {
  const frame = getExteriorRoadFrameWorld(layout);
  const parkW = 680;
  const parkH = 600;
  const westSidewalkEdgeWorld = frame.qCX - frame.outerHalfW;
  const parkRightX = Math.round((westSidewalkEdgeWorld - 2.0) / WORLD_SCALE);
  const hallCY = layout.hallwayRect.y + layout.hallwayRect.h / 2;
  return {
    x: parkRightX - parkW,
    y: Math.round(hallCY - parkH / 2),
    w: parkW,
    h: parkH,
  };
}

const TOWN_REACH_WORLD = { north: 43, south: 33, east: 10, westOfSkatepark: 28.6 } as const;

export function getOfficeExteriorBounds(layout: OfficeLayout): Rect {
  const frame = getExteriorRoadFrameWorld(layout);
  const minX = getSkateparkBounds(layout).x - Math.round(TOWN_REACH_WORLD.westOfSkatepark / WORLD_SCALE);
  const maxX = Math.round((frame.qCX + frame.outerHalfW + TOWN_REACH_WORLD.east) / WORLD_SCALE);
  const minY = Math.round((frame.qCZ - frame.outerHalfD - TOWN_REACH_WORLD.north) / WORLD_SCALE);
  const maxY = Math.round((frame.qCZ + frame.outerHalfD + TOWN_REACH_WORLD.south) / WORLD_SCALE);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function reanchorPointInRect(
  x: number,
  y: number,
  prevRect: Rect,
  nextRect: Rect,
  pad = 8,
): { readonly x: number; readonly y: number } | null {
  if (
    nextRect.x === prevRect.x &&
    nextRect.y === prevRect.y &&
    nextRect.w === prevRect.w &&
    nextRect.h === prevRect.h
  ) {
    return null;
  }
  const targetX =
    nextRect.w === prevRect.w
      ? x + (nextRect.x - prevRect.x)
      : nextRect.x + ((x - prevRect.x) / Math.max(1, prevRect.w)) * nextRect.w;
  const targetY =
    nextRect.h === prevRect.h
      ? y + (nextRect.y - prevRect.y)
      : nextRect.y + ((y - prevRect.y) / Math.max(1, prevRect.h)) * nextRect.h;
  const clampedX =
    nextRect.w === prevRect.w
      ? targetX
      : Math.max(nextRect.x + pad, Math.min(nextRect.x + nextRect.w - pad, targetX));
  const clampedY =
    nextRect.h === prevRect.h
      ? targetY
      : Math.max(nextRect.y + pad, Math.min(nextRect.y + nextRect.h - pad, targetY));
  const nx = Math.round(clampedX);
  const ny = Math.round(clampedY);
  if (nx === x && ny === y) return null;
  return { x: nx, y: ny };
}

export function reanchorPointForLayoutShift(
  x: number,
  y: number,
  prevLayout: OfficeLayout,
  nextLayout: OfficeLayout,
  nextRoomById?: ReadonlyMap<string, OfficeRoom>,
  pad = 8,
): { readonly x: number; readonly y: number } | null {
  if (prevLayout.rooms.length === 0) return null;
  for (const prevRoom of prevLayout.rooms) {
    const r = prevRoom.rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      const nextRoom = nextRoomById
        ? nextRoomById.get(prevRoom.id)
        : nextLayout.rooms.find((room) => room.id === prevRoom.id);
      if (!nextRoom) return null;
      return reanchorPointInRect(x, y, r, nextRoom.rect, pad);
    }
  }
  const h = prevLayout.hallwayRect;
  const nh = nextLayout.hallwayRect;
  if (
    (nh.x !== h.x || nh.y !== h.y) &&
    x >= h.x &&
    x <= h.x + h.w &&
    y >= h.y &&
    y <= h.y + h.h
  ) {
    const nx = Math.round(x + (nh.x - h.x));
    const ny = Math.round(y + (nh.y - h.y));
    if (nx === x && ny === y) return null;
    return { x: nx, y: ny };
  }
  const d = prevLayout.newRoomDoor.rect;
  const nd = nextLayout.newRoomDoor.rect;
  if (
    (nd.x !== d.x || nd.y !== d.y) &&
    x >= d.x &&
    x <= d.x + d.w &&
    y >= d.y &&
    y <= d.y + d.h
  ) {
    const nx = Math.round(x + (nd.x - d.x));
    const ny = Math.round(y + (nd.y - d.y));
    if (nx === x && ny === y) return null;
    return { x: nx, y: ny };
  }
  return reanchorInQuarter(x, y, prevLayout, nextLayout);
}

export const FurnitureKindSchema = z.enum([
  "sofa",
  "armchair",
  "beanbag",
  "lounge_bench",
  "meeting_table",
  "coffee_table",
  "plant",
  "bookshelf",
  "espresso_bar",
  "arcade",
  "slot_machine",
  "floor_lamp",
  "table_lamp",
  "neon_sign",
  "jukebox",
  "whiteboard",
  "ping_pong",
  "aquarium",
  "fireplace",
  "chess_table",
  "vending_machine",
  "synth_station",
  "spray_rack",
  "ride_rack",
  "mop_bucket",
]);
export type FurnitureKind = z.infer<typeof FurnitureKindSchema>;

export const GestureSchema = z.enum(["wave", "clap", "highFive", "thumbsUp"]);
export type Gesture = z.infer<typeof GestureSchema>;
export const HAND_WAITS_MS = 8_000;
export const StanceSchema = z.enum(["dance", "floor"]);
export type Stance = z.infer<typeof StanceSchema>;

export const CHAIR_STUN_DURATION_MS = 2_000;
export const AGENT_DIZZY_DURATION_MS = 2_600;
export const CAR_KNOCKDOWN_MS = 2_600;
export const CAR_FLIGHT_MS = 2_200;

export const SPRAY_PAINT_COLORS = [
  { id: "red", name: "Crimson", hex: "#ef4444" },
  { id: "blue", name: "Electric", hex: "#38bdf8" },
  { id: "green", name: "Neon Lime", hex: "#4ade80" },
  { id: "yellow", name: "Solar", hex: "#facc15" },
  { id: "magenta", name: "Magenta", hex: "#e879f9" },
] as const;

export const paintOfCan = (id: string) => SPRAY_PAINT_COLORS.find((paint) => id.startsWith(`spray_${paint.id}:`));

export const GraffitiSurfaceSchema = z.enum(["floor", "wall"]);
export type GraffitiSurface = z.infer<typeof GraffitiSurfaceSchema>;

export const GraffitiPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});
export type GraffitiPoint = z.infer<typeof GraffitiPointSchema>;

export const GraffitiStrokeSchema = z.object({
  id: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  color: z.string(),
  radius: z.number().min(0.04).max(0.6).default(0.14),
  surface: GraffitiSurfaceSchema,
  nx: z.number(),
  ny: z.number(),
  nz: z.number(),
  points: z.array(GraffitiPointSchema).min(1).max(160),
  timestamp: z.number(),
});
export type GraffitiStroke = z.infer<typeof GraffitiStrokeSchema>;

export const FrontendBuildInfoSchema = z.object({
  buildId: z.string(),
  entryJs: z.string(),
  earlyJs: z.string(),
  cssFiles: z.array(z.string()),
  startFiles: z.array(z.string()),
});
export type FrontendBuildInfo = z.infer<typeof FrontendBuildInfoSchema>;

export const LeaderboardEntrySchema = z.object({
  playerName: z.string(),
  wins: z.number().int().nonnegative(),
  bestScore: z.number().int().nonnegative(),
  gamesPlayed: z.number().int().nonnegative(),
  lastSummary: z.string(),
  updatedAt: z.number(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const MinigameLeaderboardSchema = z.record(z.string(), z.array(LeaderboardEntrySchema));
export type MinigameLeaderboard = z.infer<typeof MinigameLeaderboardSchema>;

export const FURNITURE_FOOTPRINTS: Record<
  FurnitureKind,
  { readonly w: number; readonly h: number }
> = {
  sofa: { w: 68, h: 24 },
  armchair: { w: 26, h: 24 },
  beanbag: { w: 24, h: 24 },
  lounge_bench: { w: 52, h: 21 },
  meeting_table: { w: 48, h: 48 },
  coffee_table: { w: 36, h: 24 },
  plant: { w: 20, h: 20 },
  bookshelf: { w: 36, h: 13 },
  espresso_bar: { w: 40, h: 20 },
  arcade: { w: 24, h: 24 },
  slot_machine: { w: 20, h: 22 },
  floor_lamp: { w: 10, h: 12 },
  table_lamp: { w: 14, h: 14 },
  neon_sign: { w: 18, h: 14 },
  jukebox: { w: 30, h: 16 },
  whiteboard: { w: 38, h: 12 },
  ping_pong: { w: 58, h: 34 },
  aquarium: { w: 36, h: 16 },
  fireplace: { w: 34, h: 16 },
  chess_table: { w: 22, h: 24 },
  vending_machine: { w: 24, h: 20 },
  synth_station: { w: 28, h: 15 },
  spray_rack: { w: 28, h: 16 },
  ride_rack: { w: 34, h: 16 },
  mop_bucket: { w: 26, h: 20 },
};

export function getFurnitureHalfExtents(
  kind: FurnitureKind,
  rotation: number,
): { readonly hw: number; readonly hh: number } {
  const fp = FURNITURE_FOOTPRINTS[kind];
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  return {
    hw: (fp.w * c + fp.h * s) / 2,
    hh: (fp.w * s + fp.h * c) / 2,
  };
}

export const FurnitureAnchorSchema = z.discriminatedUnion("area", [
  z.object({
    area: z.literal("room"),
    roomId: z.string(),
    rx: z.number(),
    ry: z.number(),
    edgeX: z.enum(["left", "right"]).optional(),
    edgeY: z.enum(["top", "bottom"]).optional(),
    offsetX: z.number().optional(),
    offsetY: z.number().optional(),
  }),
  z.object({
    area: z.literal("hallway"),
    ox: z.number(),
    oy: z.number(),
  }),
  z.object({
    area: z.literal("patio"),
    rx: z.number(),
    ry: z.number(),
  }),
]);
export type FurnitureAnchor = z.infer<typeof FurnitureAnchorSchema>;

export const VINYL_TRACKS = [
  { id: "new_year", title: "New Year Bells", vibe: "Festive / New Year" },
  { id: "lofi_chill", title: "Chill Lo-Fi", vibe: "Lo-Fi Beats" },
  { id: "november_snow", title: "November Snow", vibe: "Winter Tape" },
  { id: "bossa_cafe", title: "Bossa Cafe", vibe: "Bossa Nova" },
  { id: "jazz_blues", title: "Midnight Blues", vibe: "Jazz Lounge" },
  { id: "synth_drive", title: "Midnight Drive", vibe: "Synthwave" },
  { id: "snowfall_piano", title: "Snowfall", vibe: "Soft Piano" },
  { id: "funk_jam", title: "Raspberry Jam", vibe: "Funk Groove" },
  { id: "acoustic_cider", title: "Apple Cider", vibe: "Cozy Acoustic" },
  { id: "retro_arcade", title: "Pixel Adventure", vibe: "Chiptune" },
] as const;

export type VinylTrackId = (typeof VINYL_TRACKS)[number]["id"];
export const DEFAULT_VINYL_TRACK_ID: VinylTrackId = "lofi_chill";

export const VinylTrackIdSchema = z.enum([
  "new_year",
  "lofi_chill",
  "november_snow",
  "bossa_cafe",
  "jazz_blues",
  "synth_drive",
  "snowfall_piano",
  "funk_jam",
  "acoustic_cider",
  "retro_arcade",
]);

export const PlacedFurnitureSchema = z.object({
  id: z.string(),
  kind: FurnitureKindSchema,
  x: z.number(),
  y: z.number(),
  rotation: z.number(),
  lit: z.boolean().default(true),
  track: VinylTrackIdSchema.optional(),
  anchor: FurnitureAnchorSchema.optional(),
});
export type PlacedFurniture = z.infer<typeof PlacedFurnitureSchema>;

export const HeldDrinkSchema = z.object({
  kind: z.enum(["soda", "coffee"]),
  name: z.string(),
  color: z.string(),
  sipsLeft: z.number().int().nonnegative(),
});
export type HeldDrink = z.infer<typeof HeldDrinkSchema>;

export const ComposerDraftStateSchema = z.object({
  channelKey: z.string(),
  authorId: z.string().nullable(),
  authorName: z.string().nullable(),
  text: z.string(),
  tentativeVoice: z.string(),
  recording: z.boolean(),
  updatedAt: z.number(),
});
export type ComposerDraftState = z.infer<typeof ComposerDraftStateSchema>;

export const PerchSchema = z.object({
  vehicle: z.string().regex(/^[a-z_]+[-:][a-z0-9_-]{1,64}$/),
  ahead: z.number().min(-6).max(6),
  side: z.number().min(-2).max(2),
});
export type Perch = z.infer<typeof PerchSchema>;

export const AvatarStateSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  look: LookCodeSchema.default(""),
  x: z.number(),
  y: z.number(),
  elev: z.number().default(0),
  perch: PerchSchema.nullable().default(null),
  floor: z.number().int().nonnegative().default(0),
  elsewhere: ElsewhereSchema.nullable().default(null),
  facing: FacingSchema,
  activeZoneId: z.string().nullable(),
  holdingPtt: z.boolean(),
  smoking: z.boolean(),
  typing: z.boolean().default(false),
  drinking: z.boolean().default(false),
  heldDrink: HeldDrinkSchema.nullable().default(null),
  sittingOnId: z.string().nullable().default(null),
  seatSlot: z.number().int().nonnegative().nullable().default(null),
  seatRotation: z.number().nullable().default(null),
  stance: StanceSchema.nullable().default(null),
  atBoard: z.string().nullable().default(null),
  isReading: z.boolean().default(false),
  carriedFurnitureKind: FurnitureKindSchema.nullable().default(null),
  carriedAgentZoneId: z.string().nullable().default(null),
  holdingMop: z.boolean().default(false),
  stunnedUntil: z.number().nullable().default(null),
  fallsForward: z.boolean().default(false),
  doNotDisturb: z.boolean().default(false),
  voiceSource: VoiceSourceKindSchema,
  personalT3HostId: z.string().nullable(),
});
export type AvatarState = z.infer<typeof AvatarStateSchema>;

export const LaunchTimingsSchema = z.object({
  activity: z.boolean(),
  platform: z.string().max(32).nullable(),
  sinceLaunchIdMs: z.number().int().nullable(),
  sinceInstanceIdMs: z.number().int().nullable(),
  cachedScripts: z.boolean(),
  renderer: z.string().max(160),
  cores: z.number().int(),
  pageRequestedMs: z.number().int(),
  pageSentMs: z.number().int().nullable(),
  pageAnsweredMs: z.number().int(),
  pageMs: z.number().int(),
  scriptsMs: z.number().int(),
  stages: z
    .object({
      script: z.number().int(),
      identity: z.number().int(),
      connected: z.number().int(),
      joined: z.number().int(),
      models: z.number().int(),
      graphics: z.number().int(),
      world: z.number().int(),
      shaders: z.number().int(),
      firstFrame: z.number().int(),
      playable: z.number().int(),
    })
    .partial(),
  longFrames: z
    .array(z.object({ at: z.number().int(), ms: z.number().int(), scripts: z.array(z.string().max(120)).max(3) }))
    .max(20),
});
export type LaunchTimings = z.infer<typeof LaunchTimingsSchema>;

export const PageFaultSchema = z.object({
  what: z.string().max(160),
  log: z.string().max(2000),
  renderer: z.string().max(160),
});
export type PageFault = z.infer<typeof PageFaultSchema>;

export const ClientMessageSchema = z.discriminatedUnion("type", [
  TakeThingSchema,
  UseThingSchema,
  WearThingSchema,
  WriteThingSchema,
  SnapThingSchema,
  FinishThingSchema,
  WaterThingsSchema,
  ReturnThingSchema,
  PutThingSchema,
  KickThingSchema,
  CountThingSchema,
  DriveThingSchema,
  MakeThingSchema,
  ShareThingSchema,
  SignalThingSchema,
  StartRunSchema,
  PlayRunSchema,
  WatchBoardsSchema,
  StepToBoardSchema,
  ChangeBoardSchema,
  AddBoardFileSchema,
  PointOnBoardSchema,
  PictureBoardSchema,
  FinishSketchSchema,
  OpenLetterSchema,
  ThrowLetterAwaySchema,
  WatchPagesSchema,
  SharePagesSchema,
  AnswerAskSchema,
  SendRobotBackSchema,
  SetDoNotDisturbSchema,
  PullLeverSchema,
  StayInCellarSchema,
  ConveneMeetingSchema,
  SayAtMeetingSchema,
  DismissMeetingSchema,
  WorkBenchSchema,
  EnterElsewhereSchema,
  LeaveElsewhereSchema,
  TellDeedSchema,
  RestartElsewhereSchema,
  z.object({
    type: z.literal("launch_timings"),
    timings: LaunchTimingsSchema,
  }),
  z.object({
    type: z.literal("join"),
    name: z.string().min(1).max(32),
    color: z.string().optional(),
    voiceSource: VoiceSourceKindSchema.optional(),
    externalUserId: z.string().optional(),
    resumeMinigamesFrom: z.number().optional(),
  }),
  z.object({
    type: z.literal("change_look"),
    look: LookCodeSchema,
  }),
  z.object({ type: z.literal("wardrobe_noticed") }),
  z.object({
    type: z.literal("move"),
    x: z.number(),
    y: z.number(),
    facing: FacingSchema,
    elev: z.number().min(0).max(12).optional(),
    perch: PerchSchema.nullable().optional(),
    floor: z.number().int().nonnegative().optional(),
  }),
  z.object({ type: z.literal("street_report"), report: StreetReportSchema }),
  z.object({ type: z.literal("order_cab"), order: CabOrderSchema }),
  z.object({
    type: z.literal("smoke_state"),
    inhaling: z.boolean(),
    intensity: z.number().min(0).max(1).optional(),
  }),
  z.object({
    type: z.literal("typing_state"),
    typing: z.boolean(),
  }),
  z.object({
    type: z.literal("composer_draft"),
    channelKey: z.string().min(1).max(256),
    text: z.string().max(16_000),
    tentativeVoice: z.string().max(4_000).optional(),
    recording: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("pickup_furniture"),
    furnitureId: z.string().min(1),
  }),
  z.object({
    type: z.literal("throw_furniture"),
    targetX: z.number(),
    targetY: z.number(),
  }),
  z.object({
    type: z.literal("pickup_agent"),
    zoneId: z.string().min(1),
  }),
  z.object({
    type: z.literal("throw_agent"),
    targetX: z.number(),
    targetY: z.number(),
  }),
  z.object({
    type: z.literal("paint_graffiti"),
    strokeId: z.string().min(1).max(64),
    radius: z.number().min(0.04).max(0.6).optional(),
    surface: GraffitiSurfaceSchema,
    nx: z.number(),
    ny: z.number(),
    nz: z.number(),
    points: z.array(GraffitiPointSchema).min(1).max(160),
  }),
  z.object({
    type: z.literal("clear_graffiti"),
  }),
  z.object({
    type: z.literal("equip_mop"),
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("mop_scrub"),
    x: z.number(),
    y: z.number(),
    radius: z.number().min(8).max(80).optional(),
  }),
  z.object({
    type: z.literal("gesture"),
    gesture: GestureSchema,
  }),
  z.object({
    type: z.literal("pet_cat"),
    isPetting: z.boolean(),
  }),
  z.object({
    type: z.literal("carry_cat"),
    isCarrying: z.boolean(),
  }),
  z.object({
    type: z.literal("take_stance"),
    stance: StanceSchema,
  }),
  z.object({
    type: z.literal("vehicle_crash"),
  }),
  z.object({
    type: z.literal("hit_by_car"),
    fallsForward: z.boolean(),
  }),
  z.object({
    type: z.literal("vakhter_toggle"),
  }),
  z.object({
    type: z.literal("set_agent_speech_allowed"),
    hostId: z.string().min(1),
    allowed: z.boolean(),
  }),
  z.object({
    type: z.literal("set_agent_speech_paused"),
    paused: z.boolean(),
  }),
  z.object({
    type: z.literal("toggle_host"),
    hostId: z.string().min(1),
    enabled: z.boolean(),
  }),
  z.object({
    type: z.literal("sit"),
    furnitureId: z.string().nullable(),
    seatSlot: z.number().int().nonnegative().nullable().optional(),
    x: z.number(),
    y: z.number(),
    rotation: z.number().nullable(),
  }),
  z.object({
    type: z.literal("set_personal_t3"),
    hostId: z.string().nullable(),
  }),
  z.object({
    type: z.literal("voice_start"),
    zoneId: z.string().nullable(),
    hostId: z.string().nullable().optional(),
    source: VoiceSourceKindSchema.optional(),
  }),
  z.object({
    type: z.literal("voice_stop"),
    abort: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("send_message"),
    hostId: z.string(),
    threadId: z.string(),
    text: z.string(),
    mode: T3SendModeSchema,
    attachments: z.array(UploadAttachmentInputSchema).max(8).optional(),
  }),
  z.object({
    type: z.literal("send_vakhter_message"),
    text: z.string().max(16_000),
    attachments: z.array(UploadAttachmentInputSchema).max(8).optional(),
  }),
  z.object({
    type: z.literal("launch_thread"),
    hostId: z.string(),
    projectId: z.string().nullable().optional(),
    title: z.string().min(1).max(160),
    message: z.string().optional(),
    attachments: z.array(UploadAttachmentInputSchema).max(8).optional(),
    scratch: z.boolean().optional(),
    worktree: z.boolean().optional(),
    modelSelection: T3ModelSelectionSchema.optional(),
    runtimeMode: T3RuntimeModeSchema.optional(),
    interactionMode: T3InteractionModeSchema.optional(),
  }),
  z.object({
    type: z.literal("configure_thread"),
    hostId: z.string().min(1),
    threadId: z.string().min(1),
    modelSelection: T3ModelSelectionSchema,
  }),
  z.object({
    type: z.literal("request_thread_messages"),
    knownMediaCount: z.number().int().nonnegative().optional(),
    hostId: z.string(),
    threadId: z.string(),
  }),
  z.object({
    type: z.literal("start_mcp_oauth"),
    mcpUrl: z.string().min(1).max(512),
    name: z.string().max(64).optional(),
    ownerName: z.string().min(1).max(32),
  }),
  z.object({
    type: z.literal("register_pairing_link"),
    pairingInput: z.string().min(1),
    name: z.string().max(64).optional(),
    ownerName: z.string().min(1).max(32),
    targetHostId: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal("register_direct_host"),
    name: z.string().min(1).max(64),
    baseUrl: z.string().url(),
    token: z.string().min(1),
    ownerName: z.string().min(1).max(32),
  }),
  z.object({
    type: z.literal("remove_host"),
    hostId: z.string(),
  }),
  z.object({
    type: z.literal("refresh_hosts"),
  }),
  z.object({
    type: z.literal("pin_thread"),
    hostId: z.string(),
    threadId: z.string(),
  }),
  z.object({
    type: z.literal("unpin_thread"),
    hostId: z.string(),
    threadId: z.string(),
  }),
  z.object({
    type: z.literal("settle_thread"),
    hostId: z.string(),
    threadId: z.string(),
  }),
  z.object({
    type: z.literal("set_room_lock"),
    hostId: z.string().min(1),
    threadId: z.string().min(1),
    unlocked: z.boolean(),
  }),
  z.object({
    type: z.literal("place_furniture"),
    kind: FurnitureKindSchema,
    x: z.number(),
    y: z.number(),
    rotation: z.number(),
  }),
  z.object({
    type: z.literal("remove_furniture"),
    id: z.string(),
  }),
  z.object({
    type: z.literal("interact_furniture"),
    furnitureId: z.string().min(1),
    track: VinylTrackIdSchema.nullable().optional(),
  }),
  z.object({
    type: z.literal("sip_drink"),
  }),
  z.object({
    type: z.literal("drink_state"),
    active: z.boolean(),
    sipsLeft: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("report_game_result"),
    furnitureId: z.string().min(1),
    score: z.number().int().nonnegative(),
    won: z.boolean(),
    summary: z.string().min(1).max(120),
    deliveryId: z.string().min(1).max(64).optional(),
  }),
  z.object({
    type: z.literal("minigame_event"),
    furnitureId: z.string().min(1),
    kind: FurnitureKindSchema,
    payload: z.record(z.unknown()),
    deliveryId: z.string().min(1).max(64).optional(),
  }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type HandsRequest = Extract<ClientMessage, { type: (ThingRequest | ThingSignal | DriveThing)["type"] | "clear_graffiti" | "interact_furniture" | "work_bench" }>;

export const MinigameEventMessageSchema = z.object({
  type: z.literal("minigame_event"),
  furnitureId: z.string(),
  kind: FurnitureKindSchema,
  actorId: z.string(),
  actorName: z.string(),
  payload: z.record(z.unknown()),
  timestamp: z.number(),
  deliveryId: z.string().optional(),
});
export type MinigameEventMessage = z.infer<typeof MinigameEventMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion("type", [
  RunStartedSchema,
  RunPlayedSchema,
  ChampionsChangedSchema,
  PagesShownSchema,
  PagePicturedSchema,
  BoardOpenedSchema,
  BoardChangedSchema,
  BoardFileAddedSchema,
  BoardPointedSchema,
  BoardPicturedSchema,
  SketchWantedSchema,
  RackShownSchema,
  YourEnvelopesSchema,
  LetterOpenedSchema,
  RobotCallsSchema,
  AsksForYouSchema,
  CellarChangedSchema,
  MeetingsSchema,
  BenchUpdatedSchema,
  ChronicleOpenedSchema,
  DeedToldSchema,
  z.object({ type: z.literal("street_asked") }),
  z.object({ type: z.literal("street_reported"), report: StreetReportSchema }),
  z.object({ type: z.literal("cab_ordered"), job: CabJobSchema }),
  z.object({
    type: z.literal("thing_updated"),
    thing: ThingStateSchema,
  }),
  z.object({
    type: z.literal("things_went_home"),
    ids: z.array(z.string()),
  }),
  z.object({
    type: z.literal("thing_signalled"),
    id: z.string(),
    signal: z.number(),
  }),
  z.object({
    type: z.literal("thing_driven"),
    id: z.string(),
    isSouth: z.boolean(),
    course: CourseSchema,
  }),
  z.object({
    type: z.literal("welcome"),
    selfId: z.string(),
    roomName: z.string(),
    publicOrigin: z.string().nullable().optional(),
    serverTimeMs: z.number().optional(),
    weatherSeed: z.number().int().optional(),
    layout: OfficeLayoutSchema,
    avatars: z.array(AvatarStateSchema),
    hosts: z.array(T3HostSummarySchema),
    threads: z.array(T3ThreadSummarySchema),
    availableThreads: z.array(T3ThreadSummarySchema),
    furniture: z.array(PlacedFurnitureSchema),
    things: z.array(ThingStateSchema),
    runs: z.array(RunSchema),
    champions: ChampionsSchema,
    cellar: CellarStateSchema,
    benches: z.array(BenchSchema),
    vakhter: VakhterStatusSchema.optional(),
    agentSpeech: AgentSpeechStateSchema,
    janitor: JanitorStateSchema.optional(),
    composerDrafts: z.array(ComposerDraftStateSchema).optional(),
    graffiti: z.array(GraffitiStrokeSchema).optional(),
    leaderboard: MinigameLeaderboardSchema.optional(),
    frontendBuild: FrontendBuildInfoSchema.nullable().optional(),
    isNewToWardrobe: z.boolean(),
  }),
  z.object({
    type: z.literal("state_sync"),
    serverTimeMs: z.number().optional(),
    weatherSeed: z.number().int().optional(),
    layout: OfficeLayoutSchema,
    avatars: z.array(AvatarStateSchema),
    hosts: z.array(T3HostSummarySchema),
    threads: z.array(T3ThreadSummarySchema),
    availableThreads: z.array(T3ThreadSummarySchema),
    furniture: z.array(PlacedFurnitureSchema),
    vakhter: VakhterStatusSchema.optional(),
    janitor: JanitorStateSchema.optional(),
  }),
  z.object({
    type: z.literal("vakhter_state"),
    state: VakhterStatusSchema,
  }),
  z.object({
    type: z.literal("agent_speech_state"),
    state: AgentSpeechStateSchema,
  }),
  z.object({
    type: z.literal("cat_plan"),
    serverTimeMs: z.number(),
    news: CatNewsSchema,
  }),
  z.object({
    type: z.literal("janitor_updated"),
    serverTimeMs: z.number(),
    janitor: JanitorStateSchema,
  }),
  z.object({
    type: z.literal("furniture_sync"),
    furniture: z.array(PlacedFurnitureSchema),
  }),
  z.object({
    type: z.literal("furniture_interaction"),
    furnitureId: z.string(),
    kind: FurnitureKindSchema,
    actorId: z.string(),
    actorName: z.string(),
    reels: z.array(z.string()).optional(),
    outcome: z.enum(["jackpot", "win", "lose", "toggle_on", "toggle_off", "effect"]),
    label: z.string(),
    lit: z.boolean().optional(),
    track: VinylTrackIdSchema.nullable().optional(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("avatar_updated"),
    avatar: AvatarStateSchema,
  }),
  z.object({
    type: z.literal("avatar_left"),
    avatarId: z.string(),
  }),
  z.object({
    type: z.literal("smoke_puff"),
    avatarId: z.string(),
    x: z.number(),
    y: z.number(),
    intensity: z.number(),
  }),
  z.object({
    type: z.literal("voice_status"),
    speakerId: z.string(),
    active: z.boolean(),
    targetHostId: z.string().nullable(),
    targetZoneId: z.string().nullable(),
  }),
  z.object({
    type: z.literal("voice_levels"),
    levels: z.record(z.string(), z.number().min(0).max(1)),
  }),
  z.object({
    type: z.literal("voice_transcript"),
    committed: z.string(),
    tentative: z.string(),
    final: z.boolean(),
    hostId: z.string(),
    error: z.string().nullable(),
  }),
  z.object({
    type: z.literal("composer_draft"),
    draft: ComposerDraftStateSchema,
  }),
  z.object({
    type: z.literal("thread_messages"),
    media: z.array(StandMediaSchema).optional(),
    hostId: z.string(),
    threadId: z.string(),
    messages: z.array(T3MessageSchema),
    subagents: z.array(T3SubagentNodeSchema),
    activity: z.array(T3ActivityItemSchema).default([]),
    devices: z.array(T3DeviceSessionSchema).default([]),
    standSummary: T3StandSummarySchema.optional(),
    threadStatus: T3ThreadStatusSchema.nullable().default(null),
    threadConfig: T3ThreadConfigSchema.nullable().default(null),
  }),
  z.object({
    type: z.literal("thread_created"),
    hostId: z.string(),
    threadId: z.string(),
    roomId: z.string(),
  }),
  z.object({
    type: z.literal("mcp_oauth_ready"),
    authorizeUrl: z.string().url(),
    state: z.string().min(1),
  }),
  MinigameEventMessageSchema,
  z.object({
    type: z.literal("minigame_delivered"),
    deliveryId: z.string(),
  }),
  z.object({
    type: z.literal("furniture_thrown"),
    id: z.string(),
    throwerId: z.string(),
    throwerName: z.string(),
    kind: FurnitureKindSchema,
    fromX: z.number(),
    fromY: z.number(),
    toX: z.number(),
    toY: z.number(),
    hitAvatarId: z.string().nullable(),
    hitAvatarName: z.string().nullable(),
    stunDurationMs: z.number().int().nonnegative(),
    flightMs: z.number().int().positive(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("agent_thrown"),
    id: z.string(),
    zoneId: z.string(),
    provider: z.string().nullable(),
    throwerId: z.string(),
    throwerName: z.string(),
    fromX: z.number(),
    fromY: z.number(),
    toX: z.number(),
    toY: z.number(),
    hitAvatarId: z.string().nullable(),
    hitAvatarName: z.string().nullable(),
    stunDurationMs: z.number().int().nonnegative(),
    flightMs: z.number().int().positive(),
    dizzyMs: z.number().int().positive(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("graffiti_stroke"),
    stroke: GraffitiStrokeSchema,
  }),
  z.object({
    type: z.literal("graffiti_sync"),
    strokes: z.array(GraffitiStrokeSchema),
  }),
  z.object({
    type: z.literal("mop_scrub_fx"),
    id: z.string(),
    avatarId: z.string(),
    avatarName: z.string(),
    x: z.number(),
    y: z.number(),
    erasedCount: z.number().int().nonnegative(),
    timestamp: z.number(),
  }),
  z.object({
    type: z.literal("gestured"),
    avatarId: z.string(),
    gesture: GestureSchema,
    partnerId: z.string().nullable(),
    at: z.number(),
  }),
  z.object({
    type: z.literal("frontend_update"),
    build: FrontendBuildInfoSchema,
  }),
  z.object({
    type: z.literal("leaderboard_sync"),
    leaderboard: MinigameLeaderboardSchema,
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
  }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
