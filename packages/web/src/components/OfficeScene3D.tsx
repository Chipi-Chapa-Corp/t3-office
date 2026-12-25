import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createProductionAtmospherePipeline } from "../lib/atmosphereEngine.ts";
import type { Motoring } from "../lib/motoring/motoring.ts";
import type { MotorStore } from "../lib/motoring/motorStore.ts";
import type { MotorHome } from "../lib/motoring/models.ts";
import { reachLaunchStage } from "../lib/launchTimings.ts";
import { pageValue, setPageValue } from "../lib/pageState.ts";
import { watchGraphics } from "../lib/graphicsReturn.ts";
import { whenGpuFinishes } from "../lib/shaderPrograms.ts";
import {
  isMachine,
  isTownSeat,
  CAR_KNOCKDOWN_MS,
  FURNITURE_FOOTPRINTS,
  MODEL_SOLIDS,
  buildOfficeColliders,
  buildOfficeNavGrid,
  BODY_SLAB,
  placeSolids,
  isPointWalkable,
  randomOf,
  reanchorPointForLayoutShift,
  JANITOR_ID,
  type AgentStandKind,
  type AvatarState,
  type Collider,
  type Facing,
  type FurnitureKind,
  type GraffitiPoint,
  type GraffitiStroke,
  type GraffitiSurface,
  type CatNews,
  type ClientMessage,
  type JanitorState,
  type OfficeLayout,
  type Perch,
  type Meeting,
  type RobotCall,
  type OfficeNavGrid,
  type PlacedFurniture,
  type PlacedObject,
  type Rect,
  type T3StandSummary,
  type T3ThreadSummary,
  type VakhterStatus,
  type VinylTrackId,
  type HandsRequest,
  paintOfCan,
  DAY_SECONDS,
  NOON_AZIMUTH,
  daylightAt,
  weatherAt,
} from "@t3-office/protocol";
import {
  type AgentStandHitData,
  type AgentStandMeshHandle,
  type AgentStandPlacement,
  type StandMediaItem,
  computeStandPositions,
  createAgentStandMesh,
  readStandHitFromObject,
  resolveZoneStands,
} from "../lib/agentStand3d.ts";
import type { AvatarStore } from "../lib/avatarStore.ts";
import {
  keepInWorld,
  SITTABLE_FURNITURE,
  furnitureForLayout,
  isPointInsideBuilding,
  pickAvailableSeatSlot,
  resolveCircleCollisions,
  sampleColliderSupportY,
} from "../lib/collisions.ts";
import { ColliderField } from "../lib/colliderField.ts";
import { createGraffitiStrokeObject } from "../lib/graffiti3d.ts";
import {
  aimAtJanitor,
  createDroppedMop,
  createJanitorBodyAnimator,
  isBodyWithinReach,
  stepDroppedMop,
  type JanitorBodyAnimator,
} from "../lib/janitorKnockout3d.ts";
import { type HeldMopVisuals, MOP_MAX_REACH_LAYOUT, createHeldMopVisuals } from "../lib/mopRig3d.ts";
import {
  buildSkateparkColliders,
  buildSkateparkMesh,
  getSkateparkWorldRect,
  sampleSkateparkSurface,
} from "../lib/skatepark3d.ts";
import type { DoorActorProximity } from "../lib/doorSwing.ts";
import { type GroundWorld, type OfficeFloors, sampleFloorOf, sampleFloorUnder, sampleFloorUnderway, sampleGroundHeight, sampleGroundUnderRamps } from "../lib/physics/groundHeight.ts";
import {
  type DepartingAgent,
  type Passenger,
  type Sitter,
  bookSeat,
  findChairSpot,
  findSpotBesideChair,
  findSpotBesideDesk,
  getWaitingSpot,
  leaveChair,
  mirrorDeskWorker,
  moveSeats,
  readBodyPose,
  shareQueuedVehicles,
  stepAlighting,
  stepBoarding,
  stepDeskHop,
  takeChair,
} from "../lib/agentRide3d.ts";
import {
  NO_DETOUR,
  type WalkPoint,
  type WalkSurroundings,
  findWalkRoute,
  getRouteLength,
  getWalkerLimbs,
  poseWalk,
  stepWalk,
} from "../lib/agentWalk3d.ts";
import { findBellOn } from "../lib/tableBell.ts";
import { listErrands } from "../lib/robotErrands.ts";
import { RobotVisits } from "../lib/robotVisits.ts";
import {
  BUS,
  type HiredVehicle,
  type VehicleRide,
  describeRide,
  findHiddenEntryZ,
  getKerbSpot,
  stepVehicleRides,
} from "../lib/vehicleRide.ts";
import { type Gait, createGait, hangArms, planArmSwing, swingArms, turnToward } from "../lib/gait3d.ts";
import { CLEARS_CAR_AT, findImpact, getSlideShare, type Push } from "../lib/carHit.ts";
import type { MovingPose, RoadVehicle } from "../lib/driving.ts";
import { GET_UP_MS, getFallYaw, layDown, makeRoomForBody, stepFallen } from "../lib/knockdown3d.ts";
import { SIDES, type Side } from "../lib/people/anatomy.ts";
import { purr, PURRS_WITHIN } from "../lib/cat/purr.ts";
import { Zaplatka } from "../lib/cat/zaplatka.ts";
import { type Bystander, elbowsAround } from "../lib/people/bystanders.ts";
import { Circles, type Stander } from "../lib/people/circles.ts";
import { Crowd, type Person } from "../lib/people/crowd.ts";
import { Vakhter } from "../lib/vakhter/vakhter.ts";
import { dancerFrom, ownBeat } from "../lib/people/dancing.ts";
import { orderFigure } from "../lib/people/figures.ts";
import { Gesturing } from "../lib/people/gesturing.ts";
import { Idle } from "../lib/people/idle.ts";
import { bearerBodyOf, gaitBodyOf } from "../lib/people/skeleton.ts";
import { Cradling } from "../lib/people/cradling.ts";
import { Petting } from "../lib/people/petting.ts";
import { Standing } from "../lib/people/stance.ts";
import { Bedtime } from "../lib/janitor/bedtime.ts";
import { JANITOR_LOOK } from "../lib/people/uniforms.ts";
import {
  type FurnitureAnimNodes,
  type FurnitureLightSpec,
  applyFurnitureLightState,
  createFurnitureMesh,
  freezeStaticFurniture,
  getFurnitureBaseY,
  syncFurnitureMeshTransform,
} from "../lib/furniture3d.ts";
import { EDGE_MARGIN, type MapPoint, PLAYER_COLLISION_RADIUS, movePlayer } from "../lib/playerMotion.ts";
import { ParticlePool3D } from "../lib/particlePool3d.ts";
import { bendLegs, headDrop, lowerOnto, sitOnFurniture } from "../lib/sitting3d.ts";
import { Seating } from "../lib/people/seating.ts";
import { shouldIgnoreSceneKeyDown } from "../lib/keyboardShortcuts.ts";
import { CLAP, COIN, DRINKS } from "../lib/things/thingSounds.ts";
import { findAcousticRooms } from "../lib/world/acousticRooms.ts";
import { ANY_PITCH, isDownIn } from "../lib/world/cellar/cellarPlan.ts";
import { kitUniforms } from "../lib/world/kitBatch.ts";
import { scopeOf } from "../lib/world/lookout.ts";
import { layoutShapeKey } from "../lib/layoutKeys.ts";
import { KEPT_DRAFTING, orderBlueprint } from "../lib/world/kit.ts";
import { type Foothold, GROUND_FLOOR, SAME_STOREY } from "../lib/world/floors.ts";
import { Neighbourhood } from "../lib/world/neighbourhood.ts";
import { snipHair } from "../lib/world/snip.ts";
import { collideFurnishing } from "../lib/world/solids.ts";
import { createWorldSwatches } from "../lib/world/swatches.ts";
import { WATER_Y } from "../lib/world/parkLayout.ts";
import { inQuad, type Placement } from "../lib/world/plan.ts";
import { BURNER, HEARD_FROM, HONK, QUACK, TOWER_BELL, TRAM_BELL } from "../lib/world/townSounds.ts";
import { type MouseMode, ORBIT_FOV, type PointerAim, Viewpoint } from "../lib/world/viewpoint.ts";
import type { ArcadeStore } from "../lib/arcade/arcadeStore.ts";
import type { BenchStore } from "../lib/benchStore.ts";
import type { Switchboard } from "../lib/world/cellar/switchboard.ts";
import type { StreetNews } from "../lib/streetNews.ts";
import { Controls } from "../lib/arcade/controls.ts";
import { Barber } from "../lib/world/barber.ts";
import { serviceAt } from "../lib/world/services.ts";
import { LOOKS_AT_SHEET } from "../lib/world/cabs/cabOffers.ts";
import { PageBoards } from "../lib/pages/pageBoards.ts";
import type { PageStore } from "../lib/pages/pageStore.ts";
import type { MailCorner } from "../lib/mail/mailCorner.ts";
import type { MailStore } from "../lib/mail/mailStore.ts";
import { Gongs } from "../lib/gong/gongs.ts";
import type { GongStore } from "../lib/gong/gongStore.ts";
import type { BoardStore } from "../lib/whiteboard/boardStore.ts";
import { stepAlongBoard, Whiteboards } from "../lib/whiteboard/whiteboards.ts";
import { type Carrier, slideOnto, type Seated, type TownSeat } from "../lib/world/seats.ts";
import type { Spot } from "../lib/world/townPlan.ts";
import { RoofWalk } from "../lib/world/vehicles/roofWalk.ts";
import { SHOULDERS } from "../lib/world/streets/hazards.ts";
import { FLEET } from "../lib/world/vehicles/catalog.ts";
import { TOP as BALLOON_TOP } from "../lib/world/balloonFlight.ts";
import { LONGEST_GAP } from "../lib/world/streets/liveStreets.ts";
import { STILL } from "../lib/world/sways.ts";
import { TownClock } from "../lib/world/townClock.ts";
import { EDGE, WorldStage } from "../lib/world/worldStage.ts";
import type { ElsewhereStore } from "../lib/elsewhere/chronicle.ts";
import { ElsewhereGate } from "../lib/elsewhere/gate.ts";
import type { Visitor } from "../lib/venues/livingVenue.ts";
import { type Cover, Rainfall } from "../lib/weather/rainfall.ts";
import { gazeInRain } from "../lib/weather/rainGaze.ts";
import { type Banner, type Car, type Outside, UPRIGHT, type You } from "../lib/eggs/egg.ts";
import { EggOverlay } from "./EggOverlay.tsx";
import { FirstPersonHud } from "./FirstPersonHud.tsx";
import { NotePad } from "./NotePad.tsx";
import { TelescopeView } from "./TelescopeView.tsx";
import { ThingHintLabel } from "./ThingHintLabel.tsx";
import { isRack, stockDesks, stockRacks } from "../lib/things/racks.ts";
import { ThingAreas } from "../lib/things/areas.ts";
import { FULL_SPEED, pedal, rollBicycle, walkWith } from "../lib/things/cycling.ts";
import { FLAT, PUSHED_SPEED, type Pushed } from "../lib/things/skating.ts";
import type { BearerBody } from "../lib/things/bearerBody.ts";
import { flyOverTheBar, partAfterHit, slip } from "../lib/things/crash.ts";
import type { HandsWorld, ThingHint } from "../lib/things/thingHands.ts";
import { chooseLift, choosePress, chooseTag, type Offer } from "../lib/offers/offer.ts";
import { hintToUse } from "../lib/offers/furniture.ts";
import { offersAround } from "../lib/offers/offers.ts";
import { Things } from "../lib/things/things.ts";
import type { ThingStore } from "../lib/things/thingStore.ts";
import {
  cloneModel,
  disposeObjectSafe,
  ensureFurnitureModel,
  onFurnitureModelReady,
  getModelLoadProgress,
  onModelsReady,
  preloadOfficeModels,
  startBackgroundFurniturePreload,
  prioritizeFurnitureModels,
} from "../lib/modelLoader.ts";
import {
  type AnimatedAgentRig,
  type BuiltOfficeWorld,
  type DissolvingCubicleSnapshot,
  type DissolvingRoomSnapshot,
  WORLD_SCALE,
  type WorldLabelAnchor,
  buildDissolvingCubicleSnapshot,
  buildDissolvingRoomSnapshot,
  buildOfficeWorld3D,
  createDepartingAgentMesh,
  getRigChair,
  createSoftShadowTexture,
  detectAgentBrand,
  getMonitorScreenMaterial,
  getTaskStatusColor,
  roomLabelText,
  stepAnimatedDoubleDoor,
  subagentLabelText,
  toLayoutX,
  toLayoutY,
  toWorldX,
  toWorldZ,
} from "../lib/office3dBuilder.ts";
import {
  SHADOW_BOUND,
  SHADOW_MAP_SIZE,
  type ShadowQualityTier,
  createShadowSyncState,
  getShadowMapSizeForTier,
  invalidateShadowSyncState,
  stepShadowSync,
} from "../lib/shadowSync.ts";
import { CameraView } from "../lib/render/cameraView.ts";
import { LampVolume } from "../lib/render/lampVolume.ts";
import { QualityGovernor } from "../lib/render/qualityGovernor.ts";
import { SceneRenderer } from "../lib/render/gl/sceneRenderer.ts";
import { RenderGraph } from "../lib/render/renderGraph.ts";
import { type SoundName, SOUNDS } from "../lib/audio/sounds.ts";
import type { DeskKey } from "../lib/deskRhythm.ts";
import { ShaderGate } from "../lib/render/shaderGate.ts";
import { reportFirstFrame } from "../lib/firstFrame.ts";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";
import { strikeSteel } from "../lib/steelSound.ts";

export interface SmokePuffEvent {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly intensity: number;
}

export interface FurnitureInteractionEvent {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly actorId: string;
  readonly actorName: string;
  readonly reels?: readonly string[];
  readonly outcome: "jackpot" | "win" | "lose" | "toggle_on" | "toggle_off" | "effect";
  readonly label: string;
  readonly lit?: boolean;
  readonly track?: VinylTrackId | null;
  readonly timestamp: number;
}

export type AtmosphereMode = "auto" | "day" | "dusk" | "night";

export interface ThrownFurnitureEvent {
  readonly id: string;
  readonly throwerId: string;
  readonly throwerName: string;
  readonly kind: FurnitureKind;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly hitAvatarId: string | null;
  readonly hitAvatarName: string | null;
  readonly stunDurationMs: number;
  readonly flightMs: number;
  readonly timestamp: number;
}

export interface ThrownAgentEvent {
  readonly id: string;
  readonly zoneId: string;
  readonly provider: string | null;
  readonly throwerId: string;
  readonly throwerName: string;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly hitAvatarId: string | null;
  readonly hitAvatarName: string | null;
  readonly stunDurationMs: number;
  readonly flightMs: number;
  readonly dizzyMs: number;
  readonly timestamp: number;
}

export interface MopScrubEvent {
  readonly id: string;
  readonly avatarId: string;
  readonly x: number;
  readonly y: number;
  readonly erasedCount: number;
  readonly timestamp: number;
}

export interface OfficeScene3DProps {
  readonly needsCursor: boolean;
  readonly onUseMirror: () => void;
  readonly onChangeLook: (look: string) => void;
  readonly layout: OfficeLayout;
  readonly layoutKey: string;
  readonly avatarStore: AvatarStore;
  readonly soundEngine: OfficeSoundEngine;
  readonly selfId: string | null;
  readonly activeZoneId: string | null;
  readonly isSelfTyping: boolean;
  readonly isSelfTalking: boolean;
  readonly walkTarget: { x: number; y: number } | null;
  readonly smokePuffs: readonly SmokePuffEvent[];
  readonly furniture: readonly PlacedFurniture[];
  readonly furnitureInteractions: readonly FurnitureInteractionEvent[];
  readonly thrownFurnitureEvents?: readonly ThrownFurnitureEvent[];
  readonly thrownAgentEvents?: readonly ThrownAgentEvent[];
  readonly mopScrubEvents?: readonly MopScrubEvent[];
  readonly graffitiStrokes?: readonly GraffitiStroke[];
  readonly atmosphereMode?: AtmosphereMode;
  readonly serverClockOffsetMs?: number;
  readonly behindBlur: boolean;
  readonly weatherSeed?: number;
  readonly buildMode: boolean;
  readonly buildTool: FurnitureKind | "delete";
  readonly onPlaceFurniture: (kind: FurnitureKind, x: number, y: number, rotation: number) => void;
  readonly onRemoveFurniture: (id: string) => void;
  readonly onInteractFurniture: (furnitureId: string) => void;
  readonly onRingBell: (tableId: string) => void;
  readonly onClearWalkTarget: () => void;
  readonly onMoveSelf: (x: number, y: number, facing: Facing, elev: number, floor: number, perch: Perch | null) => void;
  readonly onSitSelf: (
    furnitureId: string | null,
    x: number,
    y: number,
    rotation: number | null,
    seatSlot?: number | null,
  ) => void;
  readonly onSmokeState: (inhaling: boolean, intensity?: number) => void;
  readonly onPickupFurniture?: (furnitureId: string) => void;
  readonly onThrowFurniture?: (targetX: number, targetY: number) => void;
  readonly onPickupAgent?: (zoneId: string) => void;
  readonly onThrowAgent?: (targetX: number, targetY: number) => void;
  readonly onPaintGraffiti?: (payload: {
    readonly strokeId: string;
    readonly surface: GraffitiSurface;
    readonly nx: number;
    readonly ny: number;
    readonly nz: number;
    readonly points: readonly GraffitiPoint[];
  }) => void;
  readonly onMopScrub?: (x: number, y: number, radius?: number) => void;
  readonly onCrash: () => void;
  readonly onHitByCar: (fallsForward: boolean) => void;
  readonly thingStore: ThingStore;
  readonly arcadeStore: ArcadeStore;
  readonly motorStore: MotorStore;
  readonly boardStore: BoardStore;
  readonly pageStore: PageStore;
  readonly mailStore: MailStore;
  readonly gongStore: GongStore;
  readonly openBoard: string | null;
  readonly benchStore: BenchStore;
  readonly switchboard: Switchboard;
  readonly elsewhereStore: ElsewhereStore;
  readonly streetNews: StreetNews;
  readonly onThing: (request: HandsRequest) => void;
  readonly onDrinkState?: (active: boolean, sipsLeft: number) => void;
  readonly externalDrinking?: boolean;
  readonly onCancelMiniGame?: () => void;
  readonly onEnterConnectTile: () => void;
  readonly covered: boolean;
  readonly onSceneReady?: () => void;
  readonly onGraphicsLost: () => void;
  readonly onGraphicsReturned: () => void;
  readonly threads?: readonly T3ThreadSummary[];
  readonly standSummaryByKey?: ReadonlyMap<string, T3StandSummary>;
  readonly mediaItemsByKey?: ReadonlyMap<string, readonly StandMediaItem[]>;
  readonly focusedStand?: { readonly zoneId: string; readonly kind: AgentStandKind } | null;
  readonly onSelectStand?: (hit: AgentStandHitData) => void;
  readonly onOpenMediaLightbox?: (items: readonly StandMediaItem[], index: number) => void;
  readonly vakhter?: VakhterStatus;
  readonly catNewsRef: { readonly current: CatNews | null };
  readonly send: (message: ClientMessage) => void;
  readonly janitorRef?: { readonly current: JanitorState | null };
  readonly robotCallsRef: { readonly current: readonly RobotCall[] };
  readonly meetingsRef: { readonly current: readonly Meeting[] };
  readonly onPressLamp: (zoneId: string) => void;
  readonly onSelectVakhter?: () => void;
  readonly bubbleAnchorElsRef?: { readonly current: Map<string, HTMLElement> };
}

interface PaintableSpot {
  readonly surface: GraffitiSurface;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly point: GraffitiPoint;
}

interface SprayStroke extends Omit<PaintableSpot, "point"> {
  readonly strokeId: string;
  readonly points: GraffitiPoint[];
  readonly isByKey: boolean;
  lastSentCount: number;
  lastSentAt: number;
  lastSoundAt: number;
}

interface PlayerMeshRig {
  readonly root: THREE.Group;
  readonly person: Person;
  readonly idle: Idle;
  readonly gesturing: Gesturing;
  readonly standing: Standing;
  readonly petting: Petting;
  readonly cradling: Cradling;
  readonly seating: Seating;
  freeSides: readonly Side[];
  readonly bodyPivot: THREE.Object3D;
  readonly headPivot: THREE.Object3D;
  readonly leftLeg: THREE.Object3D;
  readonly rightLeg: THREE.Object3D;
  readonly leftKnee: THREE.Object3D;
  readonly rightKnee: THREE.Object3D;
  readonly gait: Gait;
  readonly bearer: BearerBody;
  readonly leftArm: THREE.Object3D;
  readonly rightArm: THREE.Object3D;
  readonly leftElbow: THREE.Object3D;
  readonly rightElbow: THREE.Object3D;
  readonly leftHandAttach: THREE.Object3D;
  readonly rightHandAttach: THREE.Object3D;
  readonly mop: HeldMopVisuals;
  mopScrubUntil: number;
  mopTargetWorldX: number | null;
  mopTargetWorldZ: number | null;
  readonly cigarette: THREE.Group;
  readonly emberMat: THREE.MeshStandardMaterial;
  cigLightIntensity: number;
  readonly drinkGroup: THREE.Group;
  readonly drinkBodyMat: THREE.MeshStandardMaterial;
  readonly drinkRim: THREE.Mesh;
  readonly carryMount: THREE.Group;
  carriedKind: FurnitureKind | null;
  carriedAgentZoneId: string | null;
  readonly stunStarsGroup: THREE.Group;
  readonly pttRing: THREE.Mesh;
  readonly selfRing: THREE.Mesh;
  readonly color: string;
  wasDrinking: boolean;
  lastSipSoundAt: number;
  targetX: number;
  targetZ: number;
  riddenId: string | null;
  lastX: number;
  lastZ: number;
  lastShoutAt: number;
  leftLead: number;
  running: number;
  fallen: number;
  currentYaw: number;
  floorY: number;
  isWading: boolean;
}

const DELETE_RING_GEO = new THREE.RingGeometry(0.46, 0.54, 32);
const DELETE_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0xef4444,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});

const CYCLIST_CRASH_SPEED = 200;
const THING_HINT_EVERY_MS = 100;
const SEAT_HINT_MS = 6_000;
const AROUND_CROSSHAIR = [0, -0.07, 0.07] as const;
const SPARKS = [0xfff3b0, 0xffc14d, 0xff8a3d];
const STUN_STAR_GEO = new THREE.OctahedronGeometry(0.085, 0);
const STUN_STAR_MAT = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

const THROW_AIM_RING_GEO = new THREE.RingGeometry(0.32, 0.42, 28);
const THROW_AIM_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0xf59e0b,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
});

interface ActiveThrownFurniture {
  readonly id: string;
  readonly mesh: THREE.Group;
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
  readonly durationSec: number;
  readonly hitPlayer: boolean;
  age: number;
}

interface DissolvingRoomEntry {
  readonly roomId: string;
  readonly rect: Rect;
  readonly snapshot: DissolvingRoomSnapshot;
  readonly floors: OfficeFloors | null;
  readonly cx: number;
  readonly cz: number;
  readonly halfW: number;
  readonly halfD: number;
  dissolving: boolean;
  dissolveAge: number;
  readonly dissolveDuration: number;
  lastSparkAt: number;
}

interface DissolvingCubicleEntry {
  readonly zoneId: string;
  readonly snapshot: DissolvingCubicleSnapshot;
  delay: number;
  dissolving: boolean;
  age: number;
  readonly duration: number;
  lastParticleAt: number;
}

interface MaterializingZoneEntry {
  age: number;
  readonly duration: number;
  lastSparkAt: number;
}

interface ArrivingAgent extends Passenger {
  readonly zoneId: string;
  doorWaypointIndex: number;
  enteredRoom: boolean;
  readonly accentHex: number;
}

interface LabelRenderState {
  visible: boolean;
  x: number;
  y: number;
}

interface ActiveFurnitureFx {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly outcome: FurnitureInteractionEvent["outcome"];
  readonly reels: readonly string[];
  readonly label: string;
  readonly el: HTMLDivElement;
  readonly reelEls: readonly HTMLSpanElement[];
  readonly labelEl: HTMLDivElement | null;
  age: number;
  readonly duration: number;
  nextTickAt: number;
  tickStep: number;
  revealedReels: number;
  resultTriggered: boolean;
  lastSteamAt: number;
}

const SLOT_SYMBOLS = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣"] as const;
const BLURRED_RESOLUTION = 0.5;
const ALT_LABEL_FADE_MS = 150;
const PLAYER_SHADOW_GEO = new THREE.PlaneGeometry(1.18, 1.18);
const PLAYER_PTT_RING_GEO = new THREE.RingGeometry(0.56, 0.68, 24);
const PLAYER_SELF_RING_COLOR = 0xf5c86b;
const PLAYER_SELF_RING_GEO = new THREE.RingGeometry(0.38, 0.61, 64, 8);
const ringColors = new THREE.BufferAttribute(new Float32Array(PLAYER_SELF_RING_GEO.attributes.position!.count * 4), 4);
for (let i = 0; i < ringColors.count; i++) {
  const radius = Math.hypot(PLAYER_SELF_RING_GEO.attributes.position!.getX(i), PLAYER_SELF_RING_GEO.attributes.position!.getY(i));
  ringColors.setXYZW(i, 1, 1, 1, Math.exp(-(((radius - 0.495) / 0.055) ** 2)));
}
PLAYER_SELF_RING_GEO.setAttribute("color", ringColors);
const CIG_PAPER_GEO = new THREE.CylinderGeometry(0.0065, 0.0065, 0.082, 8);
const CIG_FILTER_GEO = new THREE.CylinderGeometry(0.0068, 0.0068, 0.024, 8);
const CIG_EMBER_GEO = new THREE.CylinderGeometry(0.0068, 0.0062, 0.014, 8);
const CIG_PAPER_MAT = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
const CIG_FILTER_MAT = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 });
const DRINK_CAN_GEO = new THREE.CylinderGeometry(0.026, 0.024, 0.105, 10);
const DRINK_RIM_GEO = new THREE.CylinderGeometry(0.025, 0.025, 0.012, 10);
const DRINK_RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.85, roughness: 0.22 });
const SCRATCH_SHOUT_COLOR = new THREE.Color();
const SCRATCH_CAM = new THREE.Vector3();
const SCRATCH_CAM_LOOK = new THREE.Vector3();
const SCRATCH_MOP_RIGHT = new THREE.Vector3();
const SCRATCH_MOP_LEFT = new THREE.Vector3();
const SCRATCH_MOP_TARGET = new THREE.Vector3();
const SCRATCH_SPOT = new THREE.Vector3();
const SCRATCH_FOOD = new THREE.Vector3();
const SCRATCH_ASIDE = new THREE.Vector3();
const LEAPS_ASIDE = 6;
const SIPS_WITHIN = 7;
const CLAP_LOUDNESS = { clap: 0.7, palms: 1.4, pat: 0.35 } as const;

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

const SHARED_GHOST_MAT = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
const SHARED_GHOST_RING_GEO = new THREE.RingGeometry(0.68, 0.78, 32);
const SHARED_GHOST_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
const SHARED_GHOST_SHAFT_GEO = new THREE.BoxGeometry(0.07, 0.025, 0.36);
const SHARED_GHOST_CONE_GEO = new THREE.ConeGeometry(0.16, 0.38, 8);
const SHARED_GHOST_CONE_MAT = new THREE.MeshBasicMaterial({
  color: 0x7dd3fc,
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
});
const SUN_AZIMUTH = { day: NOON_AZIMUTH, dusk: 2.95, night: -0.9 } as const;
const PEERING_HAZE = 3;
const FLOOR_LAG = 0.12;
const HOURS = { day: 0, dusk: 0.26, night: 0.42 } as const;
const BASE_CAM_DIST = Math.hypot(12.2, 15.8, 14.8);
const MAX_ARRIVING_AGENTS = BUS.seats.length * 2;
const MAX_ARRIVAL_SPEED = 5.9;
const UNHURRIED_ARRIVAL_SEC = 6;
const CHAIR_COLLISION_RANGE = 3;
const AGENT_BODY_RADIUS = 9;
const SIDE_SWITCH = 0.4;
const SCENE_VIEW_KEY = "scene-view";

interface SceneView {
  readonly targetX: number;
  readonly targetZ: number;
  readonly followsSelf: boolean;
  readonly yaw: number;
  readonly pitch: number;
  readonly zoom: number;
  readonly selfAngle: number;
}

const DEFAULT_CAM_YAW = Math.atan2(12.2, 14.8);
const DEFAULT_CAM_PITCH = Math.atan2(15.8, Math.hypot(12.2, 14.8));
const SHRUB_DRAG = 0.65;
const BOARD_STRIDE = 36;
const COVERED_STEP_MS = 100;
const BELOW_STREET = -0.42;
const NO_DRIFT = { x: 0, z: 0 } as const;
const WALL_EAVES = 0.35;
const RUSTLE_EVERY_MS = 150;
const TELLS_EVERY_MS = 55;
const TELLS_RIDE_EVERY_MS = 1000;
const ROOF_PACE = 0.35;
const STANDING_RADIUS = SHOULDERS / WORLD_SCALE;
const UNMOVED: Pick<TownSeat, "moved" | "rose"> = { moved: [0, 0], rose: 0 };
const CABIN_LAMP = { height: 2.2, color: 0xffd9a0, reach: 5, strength: 2.2 } as const;
const HEADINGS: Readonly<Record<string, number>> = { KeyW: Math.PI, ArrowUp: Math.PI, KeyS: 0, ArrowDown: 0, KeyA: -Math.PI / 2, ArrowLeft: -Math.PI / 2, KeyD: Math.PI / 2, ArrowRight: Math.PI / 2 };
const SHRUB_LEAVES = [0x5f8f3a, 0x8fae4c, 0x3f6a2c] as const;
let lastGhostTintValid: boolean | null = null;

const DESK_KEY_SOUNDS: Readonly<Record<DeskKey, SoundName>> = {
  key: "key",
  space: "keyWide",
  enter: "keyWide",
  mouse: "mouse",
};
const ROBOT_STEP_GAIN = 0.6;
const NO_COLLIDERS: readonly Collider[] = [];
const DOOR_AJAR_RAD = 0.1;

function findClosest<Point extends WalkPoint>(points: readonly Point[], x: number, z: number): Point | null {
  let closest: Point | null = null;
  let closestDistance = Infinity;
  for (const point of points) {
    const distance = Math.hypot(point.x - x, point.z - z);
    if (distance < closestDistance) {
      closest = point;
      closestDistance = distance;
    }
  }
  return closest;
}

function isInRoomRect({ rect }: OfficeLayout["rooms"][number], point: WalkPoint): boolean {
  const x = toLayoutX(point.x);
  const y = toLayoutY(point.z);
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function setGhostTint(_ghost: THREE.Group, valid: boolean): void {
  if (lastGhostTintValid === valid) return;
  lastGhostTintValid = valid;
  SHARED_GHOST_MAT.color.setHex(valid ? 0xffffff : 0xef4444);
  SHARED_GHOST_MAT.opacity = valid ? 0.42 : 0.56;
}

function createCigaretteAttach(): {
  group: THREE.Group;
  emberMat: THREE.MeshStandardMaterial;
} {
  const cig = new THREE.Group();
  const paper = new THREE.Mesh(CIG_PAPER_GEO, CIG_PAPER_MAT);
  paper.userData.sharedGeometry = true;
  paper.userData.sharedMaterial = true;
  paper.rotation.x = Math.PI / 2;
  paper.position.set(0, 0, 0.041);
  const filter = new THREE.Mesh(CIG_FILTER_GEO, CIG_FILTER_MAT);
  filter.userData.sharedGeometry = true;
  filter.userData.sharedMaterial = true;
  filter.rotation.x = Math.PI / 2;
  filter.position.set(0, 0, 0.012);
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5511,
    emissiveIntensity: 1.4,
  });
  const ember = new THREE.Mesh(CIG_EMBER_GEO, emberMat);
  ember.userData.sharedGeometry = true;
  ember.rotation.x = Math.PI / 2;
  ember.position.set(0, 0, 0.086);
  cig.add(paper, filter, ember);
  cig.position.set(-0.022, -0.012, 0.042);
  cig.rotation.set(0.08, Math.PI - 0.25, 0);
  cig.visible = false;
  return { group: cig, emberMat };
}

function createPlayerRig(
  avatar: AvatarState,
  isSelf: boolean,
  shadowTex: THREE.CanvasTexture,
  crowd: Crowd,
): PlayerMeshRig {
  const root = new THREE.Group();

  const shadowDisc = new THREE.Mesh(
    PLAYER_SHADOW_GEO,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowDisc.userData.sharedGeometry = true;
  shadowDisc.userData.floorDecal = true;
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.014;
  shadowDisc.userData.sharedMaterial = false;
  root.add(shadowDisc);

  const color = new THREE.Color(avatar.color);
  const pttRing = new THREE.Mesh(
    PLAYER_PTT_RING_GEO,
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  pttRing.userData.sharedGeometry = true;
  pttRing.userData.floorDecal = true;
  pttRing.rotation.x = -Math.PI / 2;
  pttRing.position.y = 0.026;
  pttRing.visible = avatar.holdingPtt;
  root.add(pttRing);

  const selfRing = new THREE.Mesh(
    PLAYER_SELF_RING_GEO,
    new THREE.MeshBasicMaterial({
      color: isSelf ? PLAYER_SELF_RING_COLOR : color,
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isSelf ? 0.36 : 0.2,
      depthWrite: false,
    }),
  );
  selfRing.userData.sharedGeometry = true;
  selfRing.userData.floorDecal = true;
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.022;
  root.add(selfRing);

  const { group: cigarette, emberMat } = createCigaretteAttach();

  const drinkGroup = new THREE.Group();
  const drinkBodyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.52,
  });
  const drinkCan = new THREE.Mesh(DRINK_CAN_GEO, drinkBodyMat);
  drinkCan.userData.sharedGeometry = true;
  const drinkRim = new THREE.Mesh(DRINK_RIM_GEO, DRINK_RIM_MAT);
  drinkRim.userData.sharedGeometry = true;
  drinkRim.userData.sharedMaterial = true;
  drinkRim.position.y = 0.056;
  drinkGroup.add(drinkCan, drinkRim);
  drinkGroup.position.set(0, 0, 0.015);
  drinkGroup.rotation.set(Math.PI / 2, 0, 0);
  drinkGroup.visible = false;

  const measure = () => {
    const body = gaitBodyOf(root, skeleton);
    return { gait: createGait(body), bearer: bearerBodyOf(body, skeleton) };
  };
  const person = crowd.enter(avatar.look, () => Object.assign(rig, measure()));
  const { skeleton } = person;
  root.add(skeleton.root);

  const mop = createHeldMopVisuals();

  skeleton.rightHand.add(cigarette);
  skeleton.leftHand.add(drinkGroup);
  skeleton.body.add(mop.root);

  const carryMount = new THREE.Group();
  carryMount.position.set(0, 1.56, 0.14);
  skeleton.spine.add(carryMount);

  const stunStarsGroup = new THREE.Group();
  stunStarsGroup.position.set(0, 2.08, 0);
  for (let i = 0; i < 3; i += 1) {
    const star = new THREE.Mesh(STUN_STAR_GEO, STUN_STAR_MAT);
    star.userData.sharedGeometry = true;
    star.userData.sharedMaterial = true;
    const ang = (i * Math.PI * 2) / 3;
    star.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
    stunStarsGroup.add(star);
  }
  stunStarsGroup.visible = false;
  root.add(stunStarsGroup);

  const wx = toWorldX(avatar.x);
  const wz = toWorldZ(avatar.y);
  root.position.set(wx, 0, wz);

  const initYaw =
    avatar.facing === "up"
      ? Math.PI
      : avatar.facing === "left"
        ? -Math.PI / 2
        : avatar.facing === "right"
          ? Math.PI / 2
          : 0;
  skeleton.body.rotation.y = initYaw;

  const rig: PlayerMeshRig = {
    root,
    person,
    idle: new Idle(avatar.id, avatar.look),
    gesturing: new Gesturing(),
    standing: new Standing(dancerFrom(randomOf(avatar.id))),
    petting: new Petting(),
    cradling: new Cradling(),
    seating: new Seating(),
    freeSides: SIDES,
    bodyPivot: skeleton.body,
    headPivot: skeleton.head,
    leftLeg: skeleton.leftLeg,
    rightLeg: skeleton.rightLeg,
    leftKnee: skeleton.leftKnee,
    rightKnee: skeleton.rightKnee,
    ...measure(),
    leftArm: skeleton.leftArm,
    rightArm: skeleton.rightArm,
    leftElbow: skeleton.leftElbow,
    rightElbow: skeleton.rightElbow,
    leftHandAttach: skeleton.leftHand,
    rightHandAttach: skeleton.rightHand,
    mop,
    mopScrubUntil: 0,
    mopTargetWorldX: null,
    mopTargetWorldZ: null,
    cigarette,
    emberMat,
    cigLightIntensity: 0,
    drinkGroup,
    drinkBodyMat,
    drinkRim,
    carryMount,
    carriedKind: null,
    carriedAgentZoneId: null,
    stunStarsGroup,
    pttRing,
    selfRing,
    color: avatar.color,
    wasDrinking: false,
    lastSipSoundAt: 0,
    targetX: wx,
    targetZ: wz,
    lastX: wx,
    lastZ: wz,
    riddenId: null,
    lastShoutAt: 0,
    leftLead: 0,
    running: 0,
    fallen: 0,
    currentYaw: initYaw,
    floorY: 0,
    isWading: false,
  };
  return rig;
}

function dismissPlayerRig(scene: THREE.Scene, rig: PlayerMeshRig): void {
  rig.person.leave();
  scene.remove(rig.root);
  disposeObjectSafe(rig.root);
}

const LOCK_ICON_SVG =
  '<svg class="world-tag-lock" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

function setRoomLabelContent(el: HTMLDivElement, title: string, locked: boolean): void {
  const key = `${locked ? "1" : "0"}:${title}`;
  if (el.dataset.labelKey === key) return;
  el.dataset.labelKey = key;
  el.textContent = "";
  if (locked) {
    const iconWrap = document.createElement("span");
    iconWrap.className = "world-tag-lock-wrap";
    iconWrap.innerHTML = LOCK_ICON_SVG;
    el.appendChild(iconWrap);
  }
  const span = document.createElement("span");
  span.textContent = title;
  el.appendChild(span);
}

function describePerson({ name, doNotDisturb }: AvatarState): string {
  return doNotDisturb ? `${name} 🌙` : name;
}

function setPlayerLabelContent(
  el: HTMLDivElement,
  name: string,
  color: string,
  isSelf: boolean,
): void {
  const nextClass = `world-tag world-tag-player ${isSelf ? "is-self" : ""}`;
  if (el.className !== nextClass) {
    el.className = nextClass;
  }
  const key = `${name}:${color}`;
  if (el.dataset.labelKey === key) return;
  el.dataset.labelKey = key;
  el.textContent = "";
  const dot = document.createElement("span");
  dot.className = "world-tag-dot";
  dot.style.background = color;
  const text = document.createElement("span");
  text.textContent = name;
  el.append(dot, text);
}

function createLabelElement(anchor: WorldLabelAnchor): HTMLDivElement {
  const el = document.createElement("div");
  if (anchor.kind === "room") {
    el.className = "world-tag world-tag-room";
    if (anchor.color) {
      el.style.setProperty("--owner-accent", anchor.color);
    }
    setRoomLabelContent(el, anchor.text, Boolean(anchor.locked));
  } else if (anchor.kind === "subagent") {
    el.className = `world-tag world-tag-subagent ${anchor.statusClass ?? "is-idle"}`;
    el.textContent = anchor.text;
    el.style.setProperty("--status-accent", anchor.color ?? "#71717a");
  } else {
    el.className = "world-tag world-tag-portal";
    el.textContent = anchor.text;
  }
  return el;
}

export const OfficeScene3D = memo(function OfficeScene3D(props: OfficeScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);
  const altLabelsFollowUntilRef = useRef(0);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const rimRef = useRef<THREE.DirectionalLight | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);
  const worldRef = useRef<BuiltOfficeWorld | null>(null);
  const skateparkRef = useRef<{ readonly key: string; readonly mesh: THREE.Group } | null>(null);
  const exteriorRef = useRef<Neighbourhood | null>(null);
  const [isPlanned, setPlanned] = useState(false);
  const isPlannedRef = useRef(isPlanned);
  isPlannedRef.current = isPlanned;
  const [roofWalk] = useState(() => new RoofWalk());
  const toldRef = useRef({ at: 0, ride: "[null,0]" });
  const tellWhereIAm = () => {
    if (!localPosRef.current!.sittingOnId) tellMove(skateparkAirRef.current.airY);
  };
  const tellAboutRide = () => {
    const { at, ride } = toldRef.current;
    const { perch, vehicle } = roofWalk;
    const isNews = (perch !== null || !ride.startsWith("[null")) && ride !== JSON.stringify([perch, Math.round(skateparkAirRef.current.airY * 100) / 100]);
    const since = performance.now() - at;
    if ((isNews && since >= TELLS_EVERY_MS) || (vehicle && vehicle.speed !== 0 && since >= TELLS_RIDE_EVERY_MS)) tellWhereIAm();
  };
  const tellMove = (elevation = 0) => {
    const { x, y, facing, floor } = localPosRef.current!;
    const [elev, { perch }] = [Math.round(elevation * 100) / 100, roofWalk];
    toldRef.current = { at: performance.now(), ride: JSON.stringify([perch, elev]) };
    propsRef.current.onMoveSelf(Math.round(x), Math.round(y), facing, elev, floor, perch);
  };
  const readClock = (): number => (Date.now() + (propsRef.current.serverClockOffsetMs ?? 0)) * 0.001;
  const standingOf = ({ x, y, floor }: MapPoint & { readonly floor: number }): Foothold => ({ x: toWorldX(x), z: toWorldZ(y), floor });
  const levelOfSelf = (): number => sampleFloorOf(getGroundWorld(), standingOf(localPosRef.current!), readClock());
  const isAtStreetLevel = (level: number): boolean => Math.abs(level) < BODY_SLAB.to;
  const riseOf = (standing: Foothold): number => exteriorRef.current?.floors.riseOf(standing, readClock()) ?? 0;
  const walkTo = (to: MapPoint): MapPoint & { readonly floor: number } => {
    const [exterior, pos] = [exteriorRef.current, localPosRef.current!];
    if (!exterior) return { ...to, floor: pos.floor };
    const { x, z, floor } = exterior.floors.walk(standingOf(pos), { x: toWorldX(to.x), z: toWorldZ(to.y) }, readClock());
    return { x: toLayoutX(x), y: toLayoutY(z), floor };
  };
  const floorBeneath = ({ x, y }: MapPoint): number => exteriorRef.current?.floors.under(toWorldX(x), levelOfSelf(), toWorldZ(y), readClock()).floor ?? GROUND_FLOOR;
  const [things] = useState(() => {
    const send = (request: HandsRequest) => {
      tellWhereIAm();
      propsRef.current.onThing(request);
    };
    return new Things(props.thingStore, send, () => propsRef.current.soundEngine, ([x, y, z], count) => spawnInteractionBurst(x, y + 0.12, z, count, SPARKS), () => particlePoolRef.current, props.benchStore);
  });
  const [gate] = useState(() => new ElsewhereGate(props.elsewhereStore, props.benchStore, {
    put(x, z, floor, turn) {
      Object.assign(localPosRef.current!, { x: toLayoutX(x), y: toLayoutY(z), floor, vx: 0, vy: 0, angle: turn, sittingOnId: null, seatRotation: null });
      cameraYawRef.current = turn + Math.PI;
      jumpCamera();
      tellMove();
    },
    shift([x, y, z], floorAt) {
      const pos = localPosRef.current!;
      const level = levelOfSelf() + y;
      [pos.x, pos.y] = [pos.x + x / WORLD_SCALE, pos.y + z / WORLD_SCALE];
      pos.floor = floorAt(SCRATCH_SPOT.set(toWorldX(pos.x), level, toWorldZ(pos.y)));
      cameraTargetRef.current.add(SCRATCH_SPOT.set(x, y, z));
      const rig = playerRigsRef.current.get(propsRef.current.selfId!)!;
      rig.floorY += y;
      rig.root.position.add(SCRATCH_SPOT);
      viewpointRef.current!.shift(SCRATCH_SPOT);
      tellMove();
      return { x: pos.x, y: pos.y, floor: pos.floor, facing: pos.facing };
    },
    comeBack() {
      const { avatarStore, selfId } = propsRef.current;
      Object.assign(localPosRef.current!, avatarStore.get(selfId!)!.elsewhere!.from, { vx: 0, vy: 0, sittingOnId: null, seatRotation: null });
      jumpCamera();
    },
    get upstairs() {
      return { layout: propsRef.current.layout, furniture: propsRef.current.furniture };
    },
  }));
  const jumpCamera = (): void => {
    const pos = localPosRef.current!;
    exteriorRef.current!.floors.stand(gate.living?.floors ?? null);
    cameraTargetRef.current.set(toWorldX(pos.x), levelOfSelf(), toWorldZ(pos.y));
  };
  const [thingHint, setThingHint] = useState<ThingHint | null>(null);
  const [eggBanner, setEggBanner] = useState<Banner | null>(null);
  const [isInMatrix, setIsInMatrix] = useState(false);
  const [hasEggHud, setHasEggHud] = useState(false);
  const [isWriting, setIsWriting] = useState(false);
  const thingHintElRef = useRef<HTMLDivElement | null>(null);
  const getGroundWorld = (): GroundWorld => ({
    offices: [worldRef.current, ...dissolvingRoomsRef.current.map(({ floors }) => floors)].filter((office) => office !== null),
    exterior: exteriorRef.current,
    layout: propsRef.current.layout,
  });
  const coverOf = (at: THREE.Vector3, avatarId: string): Cover => {
    const seatId = propsRef.current.avatarStore.get(avatarId)?.sittingOnId;
    return seatId && carrierOf(seatId) ? "room" : exteriorRef.current!.rainCoverAt(at);
  };
  const flingSelf = ({ vx, vz, up }: Push, fallsForward: boolean): void => {
    Object.assign(localPosRef.current!, { vx: vx / WORLD_SCALE, vy: vz / WORLD_SCALE, angle: getFallYaw(vx, vz, fallsForward) });
    skateparkAirRef.current.airVy = up;
    fallsForwardRef.current = fallsForward;
    isFlungRef.current = true;
    crashStunUntilRef.current = performance.now() + CAR_KNOCKDOWN_MS;
    keysRef.current.clear();
  };
  const getHandsWorld = (): HandsWorld | null => {
    const { selfId, avatarStore, layout } = propsRef.current;
    const [self, place] = [localPosRef.current, exteriorRef.current];
    if (!selfId || !self || !place) return null;
    const avatar = avatarStore.get(selfId);
    const [ground, clock, rise, level] = [getGroundWorld(), readClock(), riseOf(standingOf(self)), levelOfSelf()];
    return {
      selfId,
      self,
      elevation: rise + skateparkAirRef.current.airY,
      rise,
      aim: viewpointRef.current!.throwAngle,
      sight: viewpointRef.current!.sight,
      isByTouch: viewpointRef.current!.isByTouch,
      isAhead: (spot) => viewpointRef.current!.isAhead(spot),
      get areas() {
        return new ThingAreas(layout, place);
      },
      isBusy: Boolean(avatar?.carriedFurnitureKind || avatar?.carriedAgentZoneId || zaplatkaRef.current?.isCarriedBy(selfId) || findRide()),
      get colliders() {
        return [...collidersRef.current.all, ...place.parked, ...place.open.shops.venues.colliders, ...things.stage.colliders.all];
      },
      isDownstairs: (x, z, y) => isDownIn(place.plan.cellar, x, z, y),
      groundAt: (x, z, below = level) => sampleFloorUnder(ground, x, below, z, clock),
      supports: supportsRef.current,
      hoops: place.open.hoops,
      obstaclesNear: (x, z) => [...indoorsRef.current.around(x / WORLD_SCALE, z / WORLD_SCALE), ...things.stage.bodiesNear(x, z)],
      surfaceIn: (around) => things.stage.surfaceIn(sceneRef.current!.children.filter((root) => root === worldRef.current?.root || root.userData.staticWorld), around),
      outlineOf: (spec, way) => things.stage.outlineOf(spec, way),
    };
  };
  const motoringRef = useRef<Motoring | null>(null);
  const motorHomesRef = useRef<{ readonly place: Neighbourhood; readonly homes: readonly MotorHome[] } | null>(null);
  const [controls] = useState(() => new Controls(props.arcadeStore, (machine) => exteriorRef.current!.open.shops.prizesIn(machine, (id) => props.thingStore.get(id) !== null)));
  const [barber] = useState(() => new Barber((look) => propsRef.current.onChangeLook(look)));
  const lookOfSelf = (): string => propsRef.current.avatarStore.get(propsRef.current.selfId!)!.look;
  const pressSignal = (code: string): boolean => {
    const world = getHandsWorld();
    return world !== null && things.hands.pressSignal(code, world);
  };
  const hasPaperInHand = (): boolean => {
    const world = getHandsWorld();
    return world !== null && things.hands.isWritable(world);
  };
  const writeNote = (note: string): void => {
    const world = getHandsWorld();
    if (world) things.hands.write(note, world);
  };
  const satDownAtRef = useRef(-Infinity);
  const sitDown = (seatId: string, slot: number, x: number, y: number, rotation: number): void => {
    Object.assign(localPosRef.current!, { x, y, vx: 0, vy: 0, sittingOnId: seatId, seatRotation: rotation, angle: rotation });
    viewpointRef.current!.turnTo(rotation);
    satDownAtRef.current = performance.now();
    cameraFollowSelfRef.current = true;
    propsRef.current.soundEngine.cue("sit");
    propsRef.current.onSitSelf(seatId, Math.round(x), Math.round(y), rotation, slot);
  };
  const cameBeforeSittingRef = useRef<(MapPoint & { readonly floor: number }) | null>(null);
  const paintHeldBy = (avatarId: string) => {
    const held = propsRef.current.thingStore.heldBy(avatarId);
    return held ? paintOfCan(held.id) : undefined;
  };
  const operate = (item: PlacedFurniture): void => {
    if (!isRack(item)) propsRef.current.onInteractFurniture(item.id);
  };
  const leaveTelescope = () => {
    const [viewpoint, pos] = [viewpointRef.current, localPosRef.current];
    if (!viewpoint?.isPeering || !pos) return;
    viewpoint.stopPeering();
    const [x, z] = [toWorldX(pos.x), toWorldZ(pos.y)];
    cameraTargetRef.current.set(x, levelOfSelf(), z);
    setIsPeering(false);
  };
  const findTownSeat = (id: string): TownSeat | null => gate.living?.seats.get(id) ?? motoringRef.current?.motors.seatAt(id) ?? exteriorRef.current?.seatOf(id) ?? worldStageRef.current?.seatOf(id) ?? null;
  const findSeat = (id: string): Seated | null => {
    const item = furnitureByIdRef.current.get(id);
    return item ? sitOnFurniture(item.kind) : findTownSeat(id);
  };
  const findFreeSeat = (): TownSeat | null => {
    const { selfId, avatarStore } = propsRef.current;
    const [pos, place] = [localPosRef.current, exteriorRef.current];
    const avatar = selfId ? avatarStore.get(selfId) : null;
    if (!pos || !place || !avatar || pos.sittingOnId || avatar.carriedFurnitureKind || avatar.carriedAgentZoneId || things.bearers.isRiding(avatar.id)) return null;
    if (gate.living) return gate.living.seats.nearest(toWorldX(pos.x), toWorldZ(pos.y), pos.angle, ({ id, floor }) => !isSeatTaken(id) && Math.abs(floor - levelOfSelf()) < SAME_STOREY);
    const [x, z, level] = [toWorldX(pos.x), toWorldZ(pos.y), levelOfSelf()];
    const car = isAtStreetLevel(level) ? motoringRef.current?.motors.seatNear([x, z], isSeatTaken) : null;
    const seat = car ?? place.seatNear(x, z, pos.angle, isSeatTaken, level) ?? worldStageRef.current!.seatNear(x, z, pos.angle, isSeatTaken);
    return seat && viewpointRef.current!.isAhead(seat) ? seat : null;
  };
  const isSeatTaken = (id: string): boolean => {
    const { selfId, avatarStore } = propsRef.current;
    return Array.from(avatarStore.values()).some((other) => other.id !== selfId && other.sittingOnId === id);
  };
  const carrierOf = (id: string): Carrier | null => {
    const motors = motoringRef.current?.motors;
    return motors?.isAboard(id) ? motors : (exteriorRef.current?.carrierOf(id) ?? null);
  };
  const findRide = (): { readonly id: string; readonly carrier: Carrier } | null => {
    const id = localPosRef.current?.sittingOnId;
    const carrier = id ? carrierOf(id) : null;
    return id && carrier ? { id, carrier } : null;
  };
  const isInCabin = (): boolean => {
    const ride = findRide();
    return ride !== null && ride.carrier !== motoringRef.current?.motors;
  };
  const distanceTo = (seat: TownSeat): number => Math.hypot(toLayoutX(seat.x) - localPosRef.current!.x, toLayoutY(seat.z) - localPosRef.current!.y);
  const takeTownSeat = (seat: TownSeat): void => {
    const { id, x, z, yaw, floor } = seat;
    const service = serviceAt(seat);
    const pos = localPosRef.current!;
    cameBeforeSittingRef.current = { x: pos.x, y: pos.y, floor: pos.floor };
    pos.floor = exteriorRef.current!.floors.under(x, floor, z, readClock()).floor;
    sitDown(id, 0, toLayoutX(x), toLayoutY(z), yaw);
    if (service) viewpointRef.current!.watch(service.view, yaw + service.turn);
  };
  const getOn = (seat: TownSeat, carrier: Carrier): void => {
    cameraFollowSelfRef.current = true;
    propsRef.current.soundEngine.cue("sit");
    takeSeat(seat, carrier);
    if (carrier === exteriorRef.current?.flow.cabs) viewpointRef.current!.watch(LOOKS_AT_SHEET, seat.yaw);
  };
  const takeSeat = ({ id, yaw }: TownSeat, carrier: Carrier): void => {
    const pos = localPosRef.current!;
    const [x, z] = carrier.lastStop(id);
    Object.assign(pos, { vx: 0, vy: 0, sittingOnId: id, seatRotation: yaw, angle: yaw });
    propsRef.current.onSitSelf(id, Math.round(toLayoutX(x)), Math.round(toLayoutY(z)), yaw, 0);
  };
  const getOff = ([x, z]: Spot): void => {
    cameBeforeSittingRef.current = { x: toLayoutX(x), y: toLayoutY(z), floor: GROUND_FLOOR };
    standUp();
  };
  const pullCord = (): boolean => {
    const [ride, balloon] = [findRide(), exteriorRef.current?.balloon];
    if (!ride || ride.carrier !== balloon) return false;
    takeSeat(balloon.pull(ride.id), balloon);
    return true;
  };
  const walkAboard = (code: string): void => {
    const ride = findRide()!;
    const seat = ride.carrier.seatBeyond(ride.id, cameraYawRef.current + HEADINGS[code]!, isSeatTaken);
    if (seat) getOn(seat, ride.carrier);
  };
  const standUp = (): void => {
    const pos = localPosRef.current!;
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : propsRef.current.layout;
    const from = (isTownSeat(pos.sittingOnId!) && cameBeforeSittingRef.current) || pos;
    const resolved = resolveCircleCollisions(from.x, from.y, PLAYER_COLLISION_RADIUS, collidersRef.current.all, riseOf(standingOf(from)));
    const safe = keepInWorld(resolved.x, resolved.y, activeLayout, 8);
    Object.assign(pos, { x: safe.x, y: safe.y, floor: from.floor, sittingOnId: null, seatRotation: null });
    cameBeforeSittingRef.current = null;
    propsRef.current.soundEngine.cue("stand");
    propsRef.current.onSitSelf(null, pos.x, pos.y, null, null);
  };
  const worldStageRef = useRef<WorldStage | null>(null);
  const mailCornerRef = useRef<MailCorner | null>(null);
  const getMailEyes = () => {
    const pos = localPosRef.current;
    return pos && !pos.sittingOnId ? { x: toWorldX(pos.x), z: toWorldZ(pos.y), isFirstPerson: viewpointRef.current!.isFirstPerson } : null;
  };
  const zaplatkaRef = useRef<Zaplatka | null>(null);
  const findTravellers = () => {
    const { avatarStore } = propsRef.current;
    return [...playerRigsRef.current].flatMap(([id, { root, currentYaw, person }]) => {
      const avatar = avatarStore.get(id);
      return avatar ? [{ id, name: avatar.name, look: avatar.look, skeleton: person.skeleton, elsewhere: avatar.elsewhere, spot: root.position, turn: currentYaw, isSeen: root.visible, seat: avatar.sittingOnId }] : [];
    });
  };
  const findVisitors = (): Visitor[] => {
    const { selfId } = propsRef.current;
    return findTravellers().map(({ turn, seat, ...traveller }) => ({ ...traveller, yaw: turn, seat: traveller.id === selfId ? (localPosRef.current?.sittingOnId ?? null) : seat }));
  };
  const findYou = (): You | null => {
    const { selfId, avatarStore, thingStore } = propsRef.current;
    const [pos, rig] = [localPosRef.current, playerRigsRef.current.get(selfId!)];
    if (!pos || !rig || gate.isAway) return null;
    const { x, y, z } = rig.root.position;
    const air = skateparkAirRef.current;
    return { id: selfId!, name: avatarStore.get(selfId!)?.name ?? "", x, y, z, vx: pos.vx * WORLD_SCALE, vz: pos.vy * WORLD_SCALE, turn: pos.angle, isUp: air.airY > air.prevSurfaceY + 0.14, isSeated: pos.sittingOnId !== null, holding: thingStore.heldBy(selfId!)?.id ?? null };
  };
  const findCars = (): readonly Car[] => {
    const motors = motoringRef.current?.motors;
    return motors?.all.map((motor) => ({ id: motor.id, x: motor.pose.x, y: motor.pose.y, z: motor.pose.z, yaw: motor.pose.yaw, speed: motor.speed, isYours: motor === motors.driven })) ?? [];
  };
  const isAtMachine = (): boolean => isMachine(localPosRef.current?.sittingOnId ?? "");
  const nearestRival = ({ self, selfId }: HandsWorld, seat: TownSeat | null): number => {
    const feet = playerRigsRef.current.get(selfId)?.root.position;
    const handle = feet && exteriorRef.current!.cellarParty.deedNear(feet, self.angle);
    return Math.min(seat ? distanceTo(seat) : Infinity, handle ? handle.away / WORLD_SCALE : Infinity, ...[...furnitureByIdRef.current.values()].filter((item) => !isRack(item)).map((item) => Math.hypot(item.x - self.x, item.y - self.y)));
  };
  const pressCarry = (): boolean => {
    const lift = chooseLift(findOffers());
    if (lift) {
      lift();
      return true;
    }
    const world = getHandsWorld();
    if (!world || isAtMachine() || findRide() || !things.hands.pressCarry(world, nearestRival(world, null))) return false;
    tellWhereIAm();
    return true;
  };
  const lookThrough = (telescope: Placement): void => {
    propsRef.current.soundEngine.inHand.play(COIN, 0.6);
    viewpointRef.current!.peer(scopeOf(telescope));
    cameraFollowSelfRef.current = true;
    setIsPeering(true);
  };
  const findOffers = (): Iterable<Offer> => {
    const [handsWorld, stage, zaplatka] = [getHandsWorld(), worldStageRef.current, zaplatkaRef.current];
    if (!handsWorld || !stage || !zaplatka) return [];
    const { selfId } = handsWorld;
    const [self, rig, freeSeat, aimed] = [localPosRef.current!, playerRigsRef.current.get(selfId), findFreeSeat(), aimFurnitureRef.current()];
    return offersAround({
      props: propsRef.current,
      selfId,
      self,
      at: [toWorldX(self.x), toWorldZ(self.y)],
      body: { tellWhereIAm, carrierOf, getOn, getOff, sitDown: takeTownSeat, standUp, whistle: () => propsRef.current.soundEngine.cue("whistle"), aimPaint: aimPaintRef.current, lookThrough, operate },
      feet: rig?.root.position ?? null,
      isNewlySeated: performance.now() - satDownAtRef.current < SEAT_HINT_MS,
      freeHands: things.bearers.isRiding(selfId) ? 1 : (rig?.freeSides.length ?? 0),
      freeSeat,
      ride: findRide(),
      handsWorld,
      rivalDistance: aimed ? 0 : nearestRival(handsWorld, freeSeat),
      aimed,
      furniture: furnitureByIdRef.current,
      things,
      place: exteriorRef.current!,
      motors: motoringRef.current?.motors ?? null,
      stage,
      viewpoint: viewpointRef.current!,
      zaplatka,
      whiteboards: whiteboardsRef.current!,
      gongs: gongsRef.current!,
      mailCorner: mailCornerRef.current,
      pageBoards,
      elsewhere: gate,
    });
  };
  const particlePoolRef = useRef<ParticlePool3D | null>(null);
  const furnitureByIdRef = useRef<Map<string, PlacedFurniture>>(new Map());
  const syncedFurnitureRef = useRef<readonly PlacedFurniture[] | null>(null);
  const prevLayoutRef = useRef<OfficeLayout | null>(null);
  const frozenLayoutRef = useRef<OfficeLayout | null>(null);
  const prevRoomOnlineRef = useRef<Map<string, boolean>>(new Map());
  const departingAgentsRef = useRef<DepartingAgent[]>([]);
  const vehicleRidesRef = useRef<VehicleRide[]>([]);
  const vehicleSeatsByRideRef = useRef<Map<VehicleRide, THREE.Group>>(new Map());
  const dissolvingRoomsRef = useRef<DissolvingRoomEntry[]>([]);
  const dissolvingCubiclesRef = useRef<DissolvingCubicleEntry[]>([]);
  const materializingZonesRef = useRef<Map<string, MaterializingZoneEntry>>(new Map());
  const arrivingAgentsRef = useRef<ArrivingAgent[]>([]);
  const arrivingZoneIdsRef = useRef<Set<string>>(new Set());
  const robotVisitsRef = useRef<RobotVisits | null>(null);
  const playerRigsRef = useRef<Map<string, PlayerMeshRig>>(new Map());
  const crowdRef = useRef<Crowd | null>(null);
  const janitorRigRef = useRef<{
    readonly rig: PlayerMeshRig;
    readonly labelEl: HTMLDivElement;
    readonly body: JanitorBodyAnimator;
    readonly bedtime: Bedtime;
    readonly droppedMop: THREE.Object3D;
    lastZzzAt: number;
  } | null>(null);
  const furnitureMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const worldLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingAvatarSyncRef = useRef<(() => void) | null>(null);
  const playerLabelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const labelStateMapRef = useRef<WeakMap<HTMLDivElement, LabelRenderState>>(new WeakMap());
  const ghostRef = useRef<THREE.Group | null>(null);
  const ghostCompassRef = useRef<THREE.Object3D | null>(null);
  const ghostAnchorRef = useRef<{ x: number; z: number } | null>(null);
  const ghostRotationRef = useRef(0);
  const activeFxRef = useRef<ActiveFurnitureFx[]>([]);
  const handledInteractionsRef = useRef(new Set<number>());
  const activeThrowsRef = useRef<ActiveThrownFurniture[]>([]);
  const handledThrowsRef = useRef(new Set<string>());
  const activeAgentThrowsRef = useRef<
    Array<Sitter & {
      readonly id: string;
      readonly zoneId: string;
      readonly stars: THREE.Group;
      readonly fromX: number;
      readonly fromZ: number;
      readonly toX: number;
      readonly toZ: number;
      readonly flightSec: number;
      readonly dizzySec: number;
      readonly hitPlayer: boolean;
      phase: "flight" | "dizzy" | "return";
      age: number;
      impactPlayed: boolean;
    }>
  >([]);
  const handledAgentThrowsRef = useRef(new Set<string>());
  const isFlungRef = useRef(false);
  const fallsForwardRef = useRef(false);
  const skateparkAirRef = useRef<{
    airY: number;
    airVy: number;
    prevSurfaceY: number;
    prevWasLip: boolean;
    prevLaunchFactor: number;
    lastRailSparkAt: number;
  }>({
    airY: 0,
    airVy: 0,
    prevSurfaceY: 0,
    prevWasLip: false,
    prevLaunchFactor: 0,
    lastRailSparkAt: 0,
  });
  const crashStunUntilRef = useRef(0);
  const handledMopScrubsRef = useRef(new Set<string>());
  const activeMopScrubRef = useRef<{
    active: boolean;
    lastSentAt: number;
    worldX: number;
    worldZ: number;
  }>({
    active: false,
    lastSentAt: 0,
    worldX: 0,
    worldZ: 0,
  });
  const graffitiMeshesRef = useRef<Map<string, { obj: THREE.Object3D; pointCount: number }>>(
    new Map(),
  );
  const activeSprayStrokeRef = useRef<SprayStroke | null>(null);
  const aimPaintRef = useRef<() => (() => void) | null>(() => null);
  const aimFurnitureRef = useRef<() => Offer | null>(() => null);
  const throwAimRingRef = useRef<THREE.Mesh | null>(null);
  const smoothSunRef = useRef({ az: -0.82, el: 24 });
  const synthStepRef = useRef(0);
  const chessMoveStepRef = useRef(0);
  const fishFedAtRef = useRef(new Map<string, number>());
  const smoothAtmoRef = useRef({ day: 1, dusk: 0, rain: 0, cloud: 0.32 });
  const hoveredDeleteIdRef = useRef<string | null>(null);
  const deleteRingRef = useRef<THREE.Mesh | null>(null);
  const standMeshesRef = useRef<
    Map<
      string,
      {
        readonly handle: AgentStandMeshHandle;
        placement: AgentStandPlacement;
        hit: AgentStandHitData;
        mediaItems: readonly StandMediaItem[];
      }
    >
  >(new Map());
  const hoveredStandKeyRef = useRef<string | null>(null);
  const standCamBlendRef = useRef(0);
  const standCamTargetPosRef = useRef(new THREE.Vector3());
  const standCamTargetLookRef = useRef(new THREE.Vector3());
  const [firstColliders] = useState(() => new ColliderField(buildOfficeColliders(props.layout, props.furniture)));
  const collidersRef = useRef(firstColliders);
  const supportsRef = useRef<readonly Collider[]>([]);
  const indoorsRef = useRef(new ColliderField([]));

  const localPosRef = useRef<{
    x: number;
    y: number;
    floor: number;
    vx: number;
    vy: number;
    facing: Facing;
    angle: number;
    sittingOnId: string | null;
    seatRotation: number | null;
  } | null>(null);
  const keysRef = useRef(new Set<string>());
  const cameraTargetRef = useRef(new THREE.Vector3(16, 0, 18));
  const cameraFollowSelfRef = useRef(true);
  const cameraYawRef = useRef(DEFAULT_CAM_YAW);
  const cameraPitchRef = useRef(DEFAULT_CAM_PITCH);
  const zoomRef = useRef(1.0);
  const initialSelfAngleRef = useRef(0);
  useEffect(() => {
    const view = pageValue<SceneView | null>(SCENE_VIEW_KEY, () => null);
    if (view) {
      cameraTargetRef.current.set(view.targetX, 0, view.targetZ);
      cameraFollowSelfRef.current = view.followsSelf;
      cameraYawRef.current = view.yaw;
      cameraPitchRef.current = view.pitch;
      zoomRef.current = view.zoom;
      initialSelfAngleRef.current = view.selfAngle;
    }
    return () =>
      setPageValue(SCENE_VIEW_KEY, {
        targetX: cameraTargetRef.current.x,
        targetZ: cameraTargetRef.current.z,
        followsSelf: cameraFollowSelfRef.current,
        yaw: cameraYawRef.current,
        pitch: cameraPitchRef.current,
        zoom: zoomRef.current,
        selfAngle: localPosRef.current?.angle ?? 0,
      } satisfies SceneView);
  }, []);
  const zoomMultRef = useRef(1.0);
  const viewpointRef = useRef<Viewpoint | null>(null);
  const whiteboardsRef = useRef<Whiteboards | null>(null);
  const gongsRef = useRef<Gongs | null>(null);
  const pageBoards = useMemo(() => new PageBoards(props.pageStore, standMeshesRef.current), []);
  const [mouseMode, setMouseMode] = useState<MouseMode>("orbit");
  const [isPeering, setIsPeering] = useState(false);
  const { needsCursor } = props;
  useEffect(() => {
    if (needsCursor) viewpointRef.current?.release();
    else viewpointRef.current?.resume();
  }, [needsCursor]);
  const lastAudioUpdateRef = useRef(0);
  const nextErrorSoundAtRef = useRef(performance.now() + 1800);

  const smokingLocalRef = useRef<{ active: boolean; startedAt: number }>({
    active: false,
    startedAt: 0,
  });
  const drinkingLocalRef = useRef<{
    active: boolean;
    level: number;
    drinkKey: string;
    lastSyncAt: number;
  }>({
    active: false,
    level: 0,
    drinkKey: "",
    lastSyncAt: 0,
  });
  const handledPuffsRef = useRef(new Set<number>());

  const clearDeleteHighlight = () => {
    if (deleteRingRef.current) {
      deleteRingRef.current.visible = false;
    }
    hoveredDeleteIdRef.current = null;
  };

  const setDeleteHighlight = (furnitureId: string | null) => {
    if (hoveredDeleteIdRef.current === furnitureId) return;
    if (!furnitureId) {
      clearDeleteHighlight();
      return;
    }
    const scene = sceneRef.current;
    const item = furnitureByIdRef.current.get(furnitureId);
    if (!scene || !item) {
      clearDeleteHighlight();
      return;
    }
    let ring = deleteRingRef.current;
    if (!ring) {
      ring = new THREE.Mesh(DELETE_RING_GEO, DELETE_RING_MAT);
      ring.rotation.x = -Math.PI / 2;
      ring.userData.sharedGeometry = true;
      ring.userData.sharedMaterial = true;
      ring.renderOrder = 4;
      scene.add(ring);
      deleteRingRef.current = ring;
    }
    const fp = FURNITURE_FOOTPRINTS[item.kind];
    const radius = Math.max(0.65, (Math.max(fp.w, fp.h) * WORLD_SCALE) * 0.68);
    const baseY = getFurnitureBaseY(item.x, item.y, getGroundWorld());
    ring.position.set(toWorldX(item.x), baseY + 0.048, toWorldZ(item.y));
    ring.scale.set(radius * 2, radius * 2, 1);
    ring.visible = true;
    ring.updateMatrixWorld(true);
    hoveredDeleteIdRef.current = furnitureId;
  };

  const rebuildWorldLabels = (world: BuiltOfficeWorld) => {
    const layer = labelLayerRef.current;
    if (!layer) return;
    const existing = worldLabelElsRef.current;
    const nextIds = new Set<string>();
    for (let i = 0; i < world.labels.length; i += 1) {
      const anchor = world.labels[i]!;
      nextIds.add(anchor.id);
      const prevEl = existing.get(anchor.id);
      if (prevEl) {
        if (anchor.kind === "room") {
          if (anchor.color) {
            prevEl.style.setProperty("--owner-accent", anchor.color);
          }
          setRoomLabelContent(prevEl, anchor.text, Boolean(anchor.locked));
        } else if (anchor.kind === "subagent") {
          prevEl.className = `world-tag world-tag-subagent ${anchor.statusClass ?? "is-idle"}`;
          if (prevEl.textContent !== anchor.text) {
            prevEl.textContent = anchor.text;
          }
          prevEl.style.setProperty("--status-accent", anchor.color ?? "#71717a");
        }
      } else {
        const el = createLabelElement(anchor);
        layer.appendChild(el);
        existing.set(anchor.id, el);
      }
    }
    for (const [id, el] of existing) {
      if (!nextIds.has(id)) {
        el.remove();
        existing.delete(id);
      }
    }
  };

  const updateLightsToBounds = (built: BuiltOfficeWorld) => {
    const sun = sunRef.current;
    const rim = rimRef.current;
    const { centerX, centerZ } = built.bounds;
    if (sun) {
      sun.shadow.camera.left = -SHADOW_BOUND;
      sun.shadow.camera.right = SHADOW_BOUND;
      sun.shadow.camera.top = SHADOW_BOUND;
      sun.shadow.camera.bottom = -SHADOW_BOUND;
      sun.shadow.camera.updateProjectionMatrix();
      sun.position.set(centerX - 18, 24, centerZ + 22);
      sun.updateMatrixWorld();
      sun.target.position.set(centerX, 0, centerZ);
      sun.target.updateMatrixWorld();
    }
    if (rim) {
      rim.position.set(centerX + 22, 14, centerZ - 24);
      rim.target.position.set(centerX, 0, centerZ);
      rim.updateMatrixWorld();
      rim.target.updateMatrixWorld();
    }
  };

  const removeDepartingAgents = (shouldRemove: (agent: DepartingAgent) => boolean) => {
    const removed = departingAgentsRef.current.filter(shouldRemove);
    departingAgentsRef.current = departingAgentsRef.current.filter((agent) => !removed.includes(agent));
    for (const agent of removed) {
      agent.mesh.removeFromParent();
      disposeObjectSafe(agent.mesh);
    }
  };

  const removeVehicle = (ride: VehicleRide) => {
    removeDepartingAgents((agent) => agent.ride === ride);
    const seats = vehicleSeatsByRideRef.current.get(ride);
    if (!seats) return;
    seats.removeFromParent();
    disposeObjectSafe(seats);
    vehicleSeatsByRideRef.current.delete(ride);
  };

  const settleArrivingAgent = ({ mesh, zoneId }: ArrivingAgent) => {
    mesh.removeFromParent();
    disposeObjectSafe(mesh);
    arrivingZoneIdsRef.current.delete(zoneId);
    const rig = worldRef.current?.agentRigByZoneId.get(zoneId);
    if (rig) rig.root.visible = !rig.offline;
    return rig;
  };

  const abandonArrivals = (shouldAbandon: (agent: ArrivingAgent) => boolean) => {
    const abandoned = arrivingAgentsRef.current.filter(shouldAbandon);
    arrivingAgentsRef.current = arrivingAgentsRef.current.filter((agent) => !abandoned.includes(agent));
    for (const agent of abandoned) {
      const ridesOn = agent.boarding.phase === "seated" && agent.mesh.parent !== null;
      if (ridesOn) arrivingZoneIdsRef.current.delete(agent.zoneId);
      else settleArrivingAgent(agent);
    }
  };

  const clearRides = () => {
    for (const ride of vehicleRidesRef.current) removeVehicle(ride);
    vehicleRidesRef.current = [];
    for (const agent of arrivingAgentsRef.current) settleArrivingAgent(agent);
    arrivingAgentsRef.current = [];
  };

  const outdoorColliders = (layout: OfficeLayout): Collider[] => [
    ...buildSkateparkColliders(layout),
    ...(exteriorRef.current?.open.colliders ?? []),
    ...collideFurnishing(layout, propsRef.current.furniture),
  ];

  const outdoorNavOptions = () => ({
    includeExterior: true,
    outdoorColliders: [
      ...outdoorColliders(propsRef.current.layout),
      ...exteriorRef.current!.parked,
      ...exteriorRef.current!.open.detours,
      ...things.stage.colliders.all,
    ],
  });

  const routeDepartingAgents = (navGrid: OfficeNavGrid, agents: readonly DepartingAgent[]) => {
    const road = exteriorRef.current?.pickupRoad;
    if (!road) return;
    for (const agent of agents) {
      const kerb = getKerbSpot(road, agent.ride, agent.seat, 0);
      const start =
        agent.boarding.phase === "atDesk"
          ? findSpotBesideDesk(agent.rig, kerb)
          : agent.mesh.position;
      agent.waypoints = findWalkRoute(navGrid, start, kerb);
      agent.waypointIdx = 0;
    }
  };

  const routeArrivingAgents = (navGrid: OfficeNavGrid, layout: OfficeLayout) => {
    const road = exteriorRef.current?.pickupRoad;
    if (!road) return;
    for (const agent of arrivingAgentsRef.current) {
      const zone = layout.zones.find((candidate) => candidate.id === agent.zoneId);
      const room = layout.rooms.find((candidate) => candidate.id === zone?.roomId);
      if (!zone || !room || agent.boarding.phase === "sittingDown") continue;
      const start =
        agent.boarding.phase === "walking" ? agent.mesh.position : getKerbSpot(road, agent.ride, agent.seat, 0);
      agent.waypoints = findWalkRoute(navGrid, start, findSpotBesideChair(findChairSpot(room, zone), start));
      const doorIdx = agent.waypoints.findIndex((point) => isInRoomRect(room, point));
      agent.doorWaypointIndex = doorIdx >= 0 ? doorIdx : agent.waypoints.length - 1;
      agent.waypointIdx = 0;
      agent.speed = Math.max(
        agent.speed,
        Math.min(MAX_ARRIVAL_SPEED, getRouteLength(start, agent.waypoints) / UNHURRIED_ARRIVAL_SEC),
      );
    }
  };

  const rerouteWalkers = (layout: OfficeLayout) => {
    const leavers = departingAgentsRef.current.filter(
      (agent) => agent.exitedRoom && agent.boarding.phase === "walking",
    );
    if (leavers.length === 0 && arrivingAgentsRef.current.length === 0) return;
    const navGrid = buildOfficeNavGrid(layout, propsRef.current.furniture, outdoorNavOptions());
    routeDepartingAgents(navGrid, leavers);
    routeArrivingAgents(navGrid, layout);
  };

  const followDeskWorker = (mesh: THREE.Group, standing: DepartingAgent["standing"], rig: AnimatedAgentRig) => {
    mirrorDeskWorker(mesh, standing, rig);
    const world = worldRef.current;
    if (world && (rig.chair || world.agentRigByZoneId.get(rig.zoneId) === rig)) world.updateRigChair(rig);
  };

  const createDepartureParty = (layout: OfficeLayout) => {
    const roomByAgent = new Map<DepartingAgent, OfficeLayout["rooms"][number]>();
    const depart = (
      room: OfficeLayout["rooms"][number],
      rig: AnimatedAgentRig,
      agent: Pick<DepartingAgent, "groupId" | "delay" | "speed">,
    ) => {
      const scene = sceneRef.current;
      const road = exteriorRef.current?.pickupRoad;
      if (!scene || !road) return;
      const { zoneId, baseY } = rig;
      const arriving = arrivingAgentsRef.current.find((walker) => walker.zoneId === zoneId);
      if (arriving) abandonArrivals((walker) => walker === arriving);
      if (arriving?.boarding.phase === "seated") return;
      const mesh = createDepartingAgentMesh(rig.brand, rig.isMain);
      const standing = readBodyPose(mesh);
      if (arriving) {
        mesh.position.copy(arriving.mesh.position);
        mesh.rotation.y = arriving.yaw;
      } else {
        const seated = worldRef.current?.agentRigByZoneId.get(zoneId)?.worker;
        if (seated) rig.worker?.resume(seated.springs);
        followDeskWorker(mesh, standing, rig);
      }
      scene.add(mesh);
      mesh.updateMatrixWorld(true);
      const departing: DepartingAgent = {
        ...agent,
        ...getWalkerLimbs(mesh),
        ...bookSeat(vehicleRidesRef.current, road.slotZ.length),
        zoneId,
        baseY,
        mesh,
        rig,
        standing,
        boarding: { phase: arriving ? "walking" : "atDesk" },
        waypoints: [],
        doorWaypointIndex: 0,
        waypointIdx: 0,
        exitedRoom: !isInRoomRect(room, mesh.position),
        yaw: mesh.rotation.y,
        detour: NO_DETOUR,
        pace: 0,
      };
      departingAgentsRef.current.push(departing);
      roomByAgent.set(departing, room);
    };
    const dispatch = () => {
      const road = exteriorRef.current?.pickupRoad;
      if (!road || roomByAgent.size === 0) return;
      const agents = departingAgentsRef.current;
      vehicleRidesRef.current = shareQueuedVehicles(vehicleRidesRef.current, agents, road.slotZ.length, false);
      routeDepartingAgents(
        buildOfficeNavGrid(layout, propsRef.current.furniture, outdoorNavOptions()),
        agents.filter((agent) => roomByAgent.has(agent) || (agent.exitedRoom && agent.ride.phase === "queued")),
      );
      for (const [agent, room] of roomByAgent) {
        const doorIdx = agent.waypoints.findIndex((point) => !isInRoomRect(room, point));
        agent.doorWaypointIndex = doorIdx >= 0 ? doorIdx : agent.waypoints.length - 1;
      }
    };
    return { depart, dispatch };
  };

  const launchSettledRoomDeparture = (
    prevLayout: OfficeLayout,
    nextLayout: OfficeLayout,
    maxAniso: number,
  ) => {
    const scene = sceneRef.current;
    if (!scene || prevLayout.rooms.length === 0) return;
    const nextRoomIds = new Set(nextLayout.rooms.map((r) => r.id));
    const nextZoneIds = new Set(nextLayout.zones.map((z) => z.id));
    const shownLayout = frozenLayoutRef.current ?? prevLayout;
    const { depart, dispatch } = createDepartureParty(shownLayout);
    let addedDissolving = false;

    for (const room of shownLayout.rooms) {
      const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
      const doorCenterX = toWorldX(room.doorRect.x + room.doorRect.w / 2);
      const doorWorldZ = toWorldZ(doorOnBottom ? room.rect.y + room.rect.h : room.rect.y);

      if (!nextRoomIds.has(room.id)) {
        const pos = localPosRef.current;
        if (pos) {
          const pad = 24;
          const selfInsideRemoved =
            pos.x >= room.rect.x - pad &&
            pos.x <= room.rect.x + room.rect.w + pad &&
            pos.y >= room.rect.y - pad &&
            pos.y <= room.rect.y + room.rect.h + pad;
          if (selfInsideRemoved) {
            const oldWX = toWorldX(pos.x);
            const oldWZ = toWorldZ(pos.y);
            const targetX = room.doorRect.x + room.doorRect.w / 2;
            const targetY = doorOnBottom
              ? nextLayout.hallwayRect.y + 42
              : nextLayout.hallwayRect.y + nextLayout.hallwayRect.h - 42;
            const nextColliders = buildOfficeColliders(nextLayout, propsRef.current.furniture);
            const resolved = resolveCircleCollisions(
              targetX,
              targetY,
              PLAYER_COLLISION_RADIUS,
              nextColliders,
            );
            const exitFacing: Facing = doorOnBottom ? "down" : "up";
            spawnTeleportFx(oldWX, oldWZ, 0xa78bfa);
            pos.x = Math.max(24, Math.min(nextLayout.width - 24, resolved.x));
            pos.y = Math.max(24, Math.min(nextLayout.height - 24, resolved.y));
            pos.vx = 0;
            pos.vy = 0;
            pos.floor = GROUND_FLOOR;
            pos.facing = exitFacing;
            pos.angle = doorOnBottom ? 0 : Math.PI;
            pos.sittingOnId = null;
            pos.seatRotation = null;
            spawnTeleportFx(toWorldX(pos.x), toWorldZ(pos.y), 0x38bdf8);
            propsRef.current.soundEngine.unlock();
            propsRef.current.soundEngine.cue("teleport");
            cameraFollowSelfRef.current = true;
            tellMove();
          }
        }

        const roomZones = shownLayout.zones.filter((z) => z.roomId === room.id);
        const snapshot = buildDissolvingRoomSnapshot(room, roomZones, maxAniso);
        snapshot.root.updateMatrixWorld(true);
        scene.add(snapshot.root);

        const presentRigs = room.hostEnabled ? snapshot.rigs : [];
        const sortedRigs = [...presentRigs].sort((a, b) => {
          const da = Math.hypot(a.worldX - doorCenterX, a.worldZ - doorWorldZ);
          const db = Math.hypot(b.worldX - doorCenterX, b.worldZ - doorWorldZ);
          return da - db;
        });

        for (const [i, rig] of sortedRigs.entries()) {
          depart(room, rig, { groupId: room.id, delay: i * 0.42, speed: 3.6 + (i % 3) * 0.25 });
        }

        const immediateDissolve = sortedRigs.length === 0;
        if (immediateDissolve) {
          snapshot.beginDissolve();
        }
        dissolvingRoomsRef.current.push({
          roomId: room.id,
          rect: room.rect,
          snapshot,
          floors: worldRef.current,
          cx: toWorldX(room.rect.x + room.rect.w / 2),
          cz: toWorldZ(room.rect.y + room.rect.h / 2),
          halfW: (room.rect.w * WORLD_SCALE) / 2,
          halfD: (room.rect.h * WORLD_SCALE) / 2,
          dissolving: immediateDissolve,
          dissolveAge: 0,
          dissolveDuration: 1.4,
          lastSparkAt: 0,
        });
        addedDissolving = true;
        continue;
      }

      const removedCubicles = shownLayout.zones.filter(
        (z) => z.roomId === room.id && z.kind === "cubicle" && !nextZoneIds.has(z.id),
      );
      const facingSouth = !doorOnBottom;
      for (let i = 0; i < removedCubicles.length; i += 1) {
        const zone = removedCubicles[i]!;
        const cubicleSnapshot = buildDissolvingCubicleSnapshot(zone, facingSouth, maxAniso);
        cubicleSnapshot.root.updateMatrixWorld(true);
        scene.add(cubicleSnapshot.root);
        if (room.hostEnabled) {
          depart(room, cubicleSnapshot.rig, { groupId: `subagent:${zone.id}`, delay: i * 0.3, speed: 3.7 });
        }
        dissolvingCubiclesRef.current.push({
          zoneId: zone.id,
          snapshot: cubicleSnapshot,
          delay: 0.55 + i * 0.3,
          dissolving: false,
          age: 0,
          duration: 1.35,
          lastParticleAt: 0,
        });
        addedDissolving = true;
      }
    }

    dispatch();

    if (addedDissolving) {
      const dissolvingRoomIds = new Set(dissolvingRoomsRef.current.map((d) => d.roomId));
      const dissolvingZoneIds = new Set(dissolvingCubiclesRef.current.map((d) => d.zoneId));
      frozenLayoutRef.current = {
        ...shownLayout,
        rooms: shownLayout.rooms.filter((r) => !dissolvingRoomIds.has(r.id)),
        zones: shownLayout.zones.filter(
          (z) =>
            !dissolvingZoneIds.has(z.id) &&
            (!z.roomId || !dissolvingRoomIds.has(z.roomId)),
        ),
      };
    }
  };

  const launchNewZoneArrivals = (prevLayout: OfficeLayout, nextLayout: OfficeLayout) => {
    const scene = sceneRef.current;
    if (!scene || prevLayout.rooms.length === 0) return;

    const nextZoneIds = new Set(nextLayout.zones.map((z) => z.id));
    abandonArrivals((agent) => !nextZoneIds.has(agent.zoneId));
    for (const zid of Array.from(materializingZonesRef.current.keys())) {
      if (!nextZoneIds.has(zid)) {
        materializingZonesRef.current.delete(zid);
      }
    }

    const prevZoneIds = new Set(prevLayout.zones.map((z) => z.id));
    const addedZones = nextLayout.zones.filter(
      (z) => (z.kind === "main_desk" || z.kind === "cubicle") && !prevZoneIds.has(z.id),
    );
    if (addedZones.length === 0) return;

    const roomById = new Map(nextLayout.rooms.map((r) => [r.id, r]));
    const road = exteriorRef.current?.pickupRoad;
    for (let i = 0; i < addedZones.length; i += 1) {
      const zone = addedZones[i]!;
      materializingZonesRef.current.set(zone.id, {
        age: 0,
        duration: 0.78,
        lastSparkAt: 0,
      });

      const leaver = departingAgentsRef.current.find(
        (agent) => agent.zoneId === zone.id && agent.ride.phase !== "leaving",
      );
      const leaverPosition = leaver?.mesh.getWorldPosition(new THREE.Vector3());
      if (leaver) removeDepartingAgents((agent) => agent === leaver);

      const room = zone.roomId ? roomById.get(zone.roomId) ?? null : null;
      if (
        !road ||
        !room?.hostEnabled ||
        arrivingAgentsRef.current.length >= MAX_ARRIVING_AGENTS ||
        arrivingZoneIdsRef.current.has(zone.id)
      ) {
        continue;
      }

      const agentMesh = createDepartingAgentMesh(
        detectAgentBrand(zone.provider, zone.subtitle),
        zone.kind === "main_desk",
      );
      const turnsBackOnFoot = leaverPosition !== undefined && leaver?.boarding.phase !== "seated";
      if (turnsBackOnFoot) {
        agentMesh.position.copy(leaverPosition);
        agentMesh.rotation.y = Math.PI / 2;
        scene.add(agentMesh);
      }
      const { ride, seat } = leaver ?? bookSeat(vehicleRidesRef.current, road.slotZ.length);

      arrivingZoneIdsRef.current.add(zone.id);
      arrivingAgentsRef.current.push({
        zoneId: zone.id,
        mesh: agentMesh,
        ...getWalkerLimbs(agentMesh),
        ride,
        seat,
        boarding: { phase: turnsBackOnFoot ? "walking" : "seated" },
        waypoints: [],
        doorWaypointIndex: 0,
        waypointIdx: 0,
        enteredRoom: false,
        yaw: Math.PI / 2,
        detour: NO_DETOUR,
        speed: 4.4 + (i % 4) * 0.2,
        pace: 0,
        accentHex: getTaskStatusColor(zone.status).hex,
      });
    }

    if (!road) return;
    vehicleRidesRef.current = shareQueuedVehicles(
      vehicleRidesRef.current,
      arrivingAgentsRef.current.filter((agent) => agent.boarding.phase === "seated"),
      road.slotZ.length,
      true,
    );
    routeArrivingAgents(
      buildOfficeNavGrid(nextLayout, propsRef.current.furniture, outdoorNavOptions()),
      nextLayout,
    );
  };

  const rebuildWorldWithReservedBounds = (
    layout: OfficeLayout,
    maxAniso: number,
    forceExteriorRebuild = false,
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const replaced = worldRef.current;
    if (replaced) scene.remove(replaced.root);
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : layout;
    const reservedRects = dissolvingRoomsRef.current.map((d) => d.rect);
    const unbatchedIds =
      materializingZonesRef.current.size > 0
        ? new Set(materializingZonesRef.current.keys())
        : undefined;
    const built = buildOfficeWorld3D(
      activeLayout,
      maxAniso,
      reservedRects,
      unbatchedIds,
      replaced ?? undefined,
    );
    for (const rig of built.agentRigs) {
      const previousWorker = replaced?.agentRigByZoneId.get(rig.zoneId)?.worker;
      if (previousWorker && previousWorker !== rig.worker) rig.worker?.resume(previousWorker.springs);
      if (arrivingZoneIdsRef.current.has(rig.zoneId)) {
        rig.root.visible = false;
      }
      const matEntry = materializingZonesRef.current.get(rig.zoneId);
      if (matEntry) {
        const p = Math.min(1, matEntry.age / matEntry.duration);
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const inv = p - 1;
        const eased = 1 + c3 * inv * inv * inv + c1 * inv * inv;
        const sxz = 0.85 + 0.15 * eased;
        const sy = Math.max(0.02, 0.02 + 0.98 * eased);
        rig.stationGroup.scale.set(sxz, sy, sxz);
        rig.stationGroup.position.y = -0.14 * (1 - Math.min(1, eased));
        rig.stationGroup.updateMatrixWorld(true);
      }
    }
    const skateparkRect = getSkateparkWorldRect(activeLayout);
    const placeBefore = exteriorRef.current;
    const levelBefore = localPosRef.current && levelOfSelf();
    exteriorRef.current = Neighbourhood.around(activeLayout, built.exteriorFootprint, built.bounds, forceExteriorRebuild ? null : exteriorRef.current, KEPT_DRAFTING);
    propsRef.current.streetNews.attach(exteriorRef.current.flow);
    settleThings(activeLayout, exteriorRef.current);
    const skateparkKey = JSON.stringify([skateparkRect, activeLayout.hallwayRect]);
    if (skateparkRef.current?.key !== skateparkKey) {
      skateparkRef.current = { key: skateparkKey, mesh: buildSkateparkMesh(activeLayout) };
      skateparkRef.current.mesh.updateMatrixWorld(true);
    }
    built.root.add(skateparkRef.current.mesh);
    replaced?.dispose(built);
    worldRef.current = built;
    syncSceneFurniture(activeLayout);
    scene.add(built.root);
    updateLightsToBounds(built);
    rebuildWorldLabels(built);
    const slotCount = exteriorRef.current?.pickupRoad.slotZ.length ?? 0;
    if (vehicleRidesRef.current.some((ride) => ride.slot >= slotCount)) clearRides();
    rerouteWalkers(activeLayout);
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    const pos = localPosRef.current;
    if (pos && placeBefore && levelBefore !== null) {
      const [x, z] = [toWorldX(pos.x), toWorldZ(pos.y)];
      const moved = exteriorRef.current.follow(placeBefore, { x, y: levelBefore, z });
      pos.x += (moved.x - x) / WORLD_SCALE;
      pos.y += (moved.z - z) / WORLD_SCALE;
      cameraTargetRef.current.x += moved.x - x;
      cameraTargetRef.current.z += moved.z - z;
    }
    if (pos && !isPointWalkable(pos.x, pos.y, activeLayout, 8)) {
      const safe = keepInWorld(pos.x, pos.y, activeLayout, 8);
      const resolved = resolveCircleCollisions(
        safe.x,
        safe.y,
        PLAYER_COLLISION_RADIUS,
        collidersRef.current.all,
        riseOf(standingOf(pos)),
      );
      pos.x = resolved.x;
      pos.y = resolved.y;
      pos.vx = 0;
      pos.vy = 0;
      pos.sittingOnId = null;
      pos.seatRotation = null;
      cameraFollowSelfRef.current = true;
      tellMove();
    }
  };

  const rebuildAllWorldAndAssets = (forceExteriorRebuild = false) => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const shadowTex = shadowTexRef.current;
    if (!scene || !renderer || !shadowTex) return;

    const maxAniso = Math.min(8, renderer.maxAnisotropy);
    clearDeleteHighlight();
    for (const mesh of furnitureMeshesRef.current.values()) {
      scene.remove(mesh);
      disposeObjectSafe(mesh);
    }
    furnitureMeshesRef.current.clear();
    rebuildWorldWithReservedBounds(propsRef.current.layout, maxAniso, forceExteriorRebuild);
    prevLayoutRef.current = propsRef.current.layout;

    for (const rig of playerRigsRef.current.values()) dismissPlayerRig(scene, rig);
    playerRigsRef.current.clear();
    if (janitorRigRef.current) {
      scene.remove(janitorRigRef.current.droppedMop, janitorRigRef.current.bedtime.props);
      dismissPlayerRig(scene, janitorRigRef.current.rig);
      janitorRigRef.current.labelEl.remove();
      janitorRigRef.current = null;
    }
    const layer = labelLayerRef.current;
    if (layer) {
      for (const el of playerLabelElsRef.current.values()) {
        el.remove();
      }
      playerLabelElsRef.current.clear();
    }
    for (const avatar of propsRef.current.avatarStore.values()) {
      const isSelf = avatar.id === propsRef.current.selfId;
      const rig = createPlayerRig(avatar, isSelf, shadowTex, crowdRef.current!);
      rig.root.updateMatrixWorld(true);
      scene.add(rig.root);
      playerRigsRef.current.set(avatar.id, rig);
      if (layer) {
        const el = document.createElement("div");
        setPlayerLabelContent(el, describePerson(avatar), avatar.color, isSelf);
        layer.appendChild(el);
        playerLabelElsRef.current.set(avatar.id, el);
      }
    }
  };

  const spawnSpeechSymbol = (
    worldX: number,
    worldY: number,
    worldZ: number,
    yaw: number,
    colorStr: string,
  ) => {
    const pool = particlePoolRef.current;
    if (!pool) return;
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const lateral = (Math.random() - 0.5) * 0.34;
    const sideDrift = (Math.random() - 0.5) * 0.65;
    const forwardSpeed = 0.55 + Math.random() * 0.42;
    SCRATCH_SHOUT_COLOR.set(colorStr);
    pool.spawnSpeechSymbol({
      x: worldX + dirX * 0.26 + rightX * lateral,
      y: worldY + 0.12 + Math.random() * 0.14,
      z: worldZ + dirZ * 0.26 + rightZ * lateral,
      vx: dirX * forwardSpeed + rightX * sideDrift,
      vy: 0.78 + Math.random() * 0.38,
      vz: dirZ * forwardSpeed + rightZ * sideDrift,
      colorHex: SCRATCH_SHOUT_COLOR.getHex(),
      opacity: 0.96,
      baseScale: 0.3 + Math.random() * 0.1,
      maxAge: 0.78 + Math.random() * 0.28,
    });
  };

  const spawnWorkSpark = (worldX: number, worldZ: number, brand: string) => {
    const pool = particlePoolRef.current;
    if (!pool || pool.totalActive > 105) return;
    const colorHex =
      brand === "claude"
        ? 0xeb8866
        : brand === "codex"
          ? 0x34d399
          : brand === "gemini"
            ? 0x818cf8
            : 0x38bdf8;
    pool.spawn({
      kind: "spark",
      x: worldX + (Math.random() - 0.5) * 0.85,
      y: 1.12 + Math.random() * 0.25,
      z: worldZ + 0.35 + (Math.random() - 0.5) * 0.25,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 1.25 + Math.random() * 0.7,
      vz: (Math.random() - 0.5) * 0.9,
      colorHex,
      opacity: 0.9,
      baseScale: 0.75,
      grow: -0.5,
      spin: 5,
      maxAge: 0.44,
    });
  };

  const spawnErrorSmoke = (worldX: number, worldZ: number) => {
    const pool = particlePoolRef.current;
    if (!pool || pool.totalActive > 110) return;

    pool.spawn({
      kind: "smoke",
      x: worldX + (Math.random() - 0.5) * 0.9,
      y: 1.35 + Math.random() * 0.15,
      z: worldZ + (Math.random() - 0.5) * 0.25,
      vx: (Math.random() - 0.5) * 0.35,
      vy: 0.95 + Math.random() * 0.45,
      vz: (Math.random() - 0.5) * 0.35,
      colorHex: Math.random() < 0.5 ? 0x3f3f46 : 0x52525b,
      opacity: 0.56,
      baseScale: 0.75 + Math.random() * 0.45,
      grow: 1.8,
      spin: (Math.random() - 0.5) * 1.4,
      maxAge: 1.45,
    });

    if (Math.random() < 0.42) {
      pool.spawn({
        kind: "spark",
        x: worldX + (Math.random() - 0.5) * 0.7,
        y: 1.28,
        z: worldZ + (Math.random() - 0.5) * 0.2,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 1.4 + Math.random() * 0.8,
        vz: (Math.random() - 0.5) * 1.6,
        colorHex: Math.random() < 0.5 ? 0xf97316 : 0xfacc15,
        opacity: 0.92,
        baseScale: 1,
        grow: -0.6,
        spin: 4,
        maxAge: 0.42,
      });
    }
  };

  const spawnSmokeCloud = (worldX: number, worldZ: number, intensity: number) => {
    const pool = particlePoolRef.current;
    if (!pool) return;

    let yaw = 0;
    let emitterX = worldX;
    let emitterZ = worldZ;
    let seatOffset = 0;
    let bestDist = 1.6;
    for (const [id, rig] of playerRigsRef.current) {
      const d = Math.hypot(rig.root.position.x - worldX, rig.root.position.z - worldZ);
      if (d < bestDist) {
        bestDist = d;
        yaw = rig.currentYaw;
        emitterX = rig.root.position.x;
        emitterZ = rig.root.position.z;
        const isSelf = id === propsRef.current.selfId;
        const sittingId =
          isSelf && localPosRef.current
            ? localPosRef.current.sittingOnId
            : propsRef.current.avatarStore.get(id)?.sittingOnId ?? null;
        if (sittingId) {
          const seat = findSeat(sittingId);
          if (seat) seatOffset = headDrop(seat, rig.person.skeleton);
        }
      }
    }

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const mouthY = 1.45 + seatOffset;

    const count = Math.round(9 + intensity * 12);
    for (let i = 0; i < count; i += 1) {
      const opacity = 0.2 + Math.random() * 0.06;
      const baseScale = 0.16 + Math.random() * 0.12;
      const fwdDist = 0.24 + Math.random() * 0.14;
      const sideOffset = (Math.random() - 0.5) * 0.12;
      const forwardSpeed = 0.45 + intensity * 0.55 + Math.random() * 0.25;
      const lateralDrift = (Math.random() - 0.5) * 0.24;
      pool.spawn({
        kind: "smoke",
        x: emitterX + fwdX * fwdDist + rightX * sideOffset,
        y: mouthY + (Math.random() - 0.5) * 0.08,
        z: emitterZ + fwdZ * fwdDist + rightZ * sideOffset,
        vx: fwdX * forwardSpeed + rightX * lateralDrift,
        vy: 0.48 + Math.random() * (0.42 + intensity * 0.35),
        vz: fwdZ * forwardSpeed + rightZ * lateralDrift,
        colorHex: i % 3 === 0 ? 0xf1f5f9 : 0xe2e8f0,
        opacity,
        baseScale,
        grow: 1.45 + Math.random() * 0.7,
        spin: (Math.random() - 0.5) * 1.1,
        windCurl: Math.random() * Math.PI * 2,
        maxAge: 1.45 + Math.random() * 0.65,
      });
    }

    const ringCount = intensity > 0.55 ? 3 : intensity > 0.25 ? 2 : 1;
    for (let r = 0; r < ringCount; r += 1) {
      const baseScale = 0.22 + r * 0.08;
      const fwdDist = 0.3 + r * 0.08;
      const ringSpeed = 0.52 + r * 0.12;
      pool.spawn({
        kind: "ring",
        x: emitterX + fwdX * fwdDist,
        y: mouthY + 0.04 + r * 0.07,
        z: emitterZ + fwdZ * fwdDist,
        vx: fwdX * ringSpeed,
        vy: 0.62 + r * 0.14,
        vz: fwdZ * ringSpeed,
        colorHex: 0xf1f5f9,
        opacity: 0.22,
        baseScale,
        grow: 1.5,
        spin: 0.35,
        windCurl: Math.random() * Math.PI * 2,
        maxAge: 1.65 + r * 0.2,
        rotX: -0.35,
        rotY: yaw,
      });
    }
  };

  const spawnTeleportFx = (worldX: number, worldZ: number, colorHex: number) => {
    particlePoolRef.current?.spawnTeleportBeam(worldX, worldZ, colorHex);
  };

  const isJanitorWithinReach = (point: { readonly x: number; readonly y: number }): boolean => {
    const janitor = propsRef.current.janitorRef?.current;
    if (!janitor) return false;
    const serverNow = Date.now() + (propsRef.current.serverClockOffsetMs ?? 0);
    const alreadyCarried = [...propsRef.current.avatarStore.values()].some(
      (a) => a.carriedAgentZoneId === JANITOR_ID,
    );
    return !alreadyCarried && isBodyWithinReach(janitor, serverNow, point);
  };

  const spawnInteractionBurst = (
    worldX: number,
    worldY: number,
    worldZ: number,
    count: number,
    colors: readonly number[],
    smokeLike = false,
  ) => {
    const pool = particlePoolRef.current;
    if (!pool) return;
    for (let i = 0; i < count; i += 1) {
      if (pool.totalActive > 230) break;
      const colorHex = colors[i % colors.length] ?? 0xfef08a;
      const baseScale = smokeLike ? 0.42 + Math.random() * 0.25 : 0.72 + Math.random() * 0.45;
      pool.spawn({
        kind: smokeLike ? "smoke" : "spark",
        x: worldX + (Math.random() - 0.5) * 0.55,
        y: worldY + Math.random() * 0.25,
        z: worldZ + (Math.random() - 0.5) * 0.55,
        vx: (Math.random() - 0.5) * (smokeLike ? 0.36 : 1.7),
        vy: smokeLike ? 0.85 + Math.random() * 0.55 : 1.3 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * (smokeLike ? 0.36 : 1.7),
        colorHex,
        opacity: smokeLike ? 0.45 : 0.92,
        baseScale,
        grow: smokeLike ? 1.55 : -0.42,
        spin: smokeLike ? 0.5 : 5.2,
        maxAge: smokeLike ? 1.15 + Math.random() * 0.35 : 0.6 + Math.random() * 0.35,
      });
    }
  };

  const spawnWindDissolveBurst = (
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    minY: number,
    maxY: number,
    count: number,
    palette: readonly number[],
  ) => {
    const pool = particlePoolRef.current;
    if (!pool) return;
    for (let i = 0; i < count; i += 1) {
      if (pool.totalActive >= 240) break;
      const colorHex = palette[Math.floor(Math.random() * palette.length)] ?? 0xe2e8f0;
      const isMist = colorHex === 0xe2e8f0;
      const opacity = isMist ? 0.32 + Math.random() * 0.16 : 0.72 + Math.random() * 0.22;
      const baseScale = isMist ? 0.18 + Math.random() * 0.16 : 0.55 + Math.random() * 0.55;
      pool.spawn({
        kind: isMist ? "smoke" : "spark",
        x: cx + (Math.random() * 2 - 1) * halfW,
        y: minY + Math.random() * (maxY - minY),
        z: cz + (Math.random() * 2 - 1) * halfD,
        vx: 1.5 + Math.random() * 1.4,
        vy: 0.35 + Math.random() * 0.8,
        vz: -(0.9 + Math.random() * 0.9),
        colorHex,
        opacity,
        baseScale,
        grow: 0,
        shrink: 0.78 + Math.random() * 0.18,
        windCurl: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 6.5,
        maxAge: 0.75 + Math.random() * 0.55,
      });
    }
  };

  useEffect(() => {
    const events = props.thrownFurnitureEvents;
    const scene = sceneRef.current;
    if (!events || events.length === 0 || !scene) return;
    const soundEngine = propsRef.current.soundEngine;
    for (const ev of events) {
      if (handledThrowsRef.current.has(ev.id)) continue;
      handledThrowsRef.current.add(ev.id);
      if (handledThrowsRef.current.size > 64) {
        const first = handledThrowsRef.current.values().next().value;
        if (first) handledThrowsRef.current.delete(first);
      }
      const mesh = createFurnitureMesh(ev.kind, false);
      mesh.scale.setScalar(0.76);
      const fromX = toWorldX(ev.fromX);
      const fromZ = toWorldZ(ev.fromY);
      const toX = toWorldX(ev.toX);
      const toZ = toWorldZ(ev.toY);
      mesh.position.set(fromX, 1.55, fromZ);
      mesh.updateMatrixWorld(true);
      scene.add(mesh);
      soundEngine.cue("throw", { at: { x: fromX, z: fromZ } });
      activeThrowsRef.current.push({
        id: ev.id,
        mesh,
        fromX,
        fromZ,
        toX,
        toZ,
        durationSec: Math.max(0.12, ev.flightMs / 1000),
        hitPlayer: Boolean(ev.hitAvatarId),
        age: 0,
      });
    }
  }, [props.thrownFurnitureEvents]);

  useEffect(() => {
    const events = props.thrownAgentEvents;
    const scene = sceneRef.current;
    if (!events || events.length === 0 || !scene) return;
    const soundEngine = propsRef.current.soundEngine;
    for (const ev of events) {
      if (handledAgentThrowsRef.current.has(ev.id)) continue;
      handledAgentThrowsRef.current.add(ev.id);
      if (handledAgentThrowsRef.current.size > 64) {
        const first = handledAgentThrowsRef.current.values().next().value;
        if (first) handledAgentThrowsRef.current.delete(first);
      }
      if (ev.zoneId === JANITOR_ID) {
        soundEngine.cue("throw", { at: { x: toWorldX(ev.fromX), z: toWorldZ(ev.fromY) } });
        janitorRigRef.current?.body.toss(ev.flightMs / 1000);
        continue;
      }
      const zone = propsRef.current.layout.zones.find((z) => z.id === ev.zoneId) ?? null;
      const brand = detectAgentBrand(ev.provider ?? zone?.provider ?? null, zone?.subtitle ?? null);
      const isMain = zone?.kind !== "cubicle";
      const mesh = createDepartingAgentMesh(brand, isMain);
      const stars = new THREE.Group();
      stars.position.set(0, 1.55, 0);
      for (let si = 0; si < 4; si += 1) {
        const star = new THREE.Mesh(STUN_STAR_GEO, STUN_STAR_MAT);
        star.userData.sharedGeometry = true;
        star.userData.sharedMaterial = true;
        const ang = (si * Math.PI * 2) / 4;
        star.position.set(Math.cos(ang) * 0.36, 0, Math.sin(ang) * 0.36);
        stars.add(star);
      }
      stars.visible = false;
      mesh.add(stars);
      const fromX = toWorldX(ev.fromX);
      const fromZ = toWorldZ(ev.fromY);
      const toX = toWorldX(ev.toX);
      const toZ = toWorldZ(ev.toY);
      mesh.position.set(fromX, 1.55, fromZ);
      mesh.updateMatrixWorld(true);
      scene.add(mesh);
      soundEngine.cue("throw", { at: { x: fromX, z: fromZ } });
      activeAgentThrowsRef.current.push({
        id: ev.id,
        zoneId: ev.zoneId,
        mesh,
        stars,
        ...getWalkerLimbs(mesh),
        fromX,
        fromZ,
        toX,
        toZ,
        boarding: { phase: "walking" },
        waypoints: [],
        waypointIdx: 0,
        speed: 4.4,
        pace: 0,
        detour: NO_DETOUR,
        yaw: 0,
        flightSec: Math.max(0.14, ev.flightMs / 1000),
        dizzySec: Math.max(1.2, ev.dizzyMs / 1000),
        hitPlayer: Boolean(ev.hitAvatarId),
        phase: "flight",
        age: 0,
        impactPlayed: false,
      });
    }
  }, [props.thrownAgentEvents]);

  useEffect(() => {
    const events = props.mopScrubEvents;
    if (!events || events.length === 0) return;
    for (const ev of events) {
      if (handledMopScrubsRef.current.has(ev.id)) continue;
      handledMopScrubsRef.current.add(ev.id);
      if (handledMopScrubsRef.current.size > 96) {
        const first = handledMopScrubsRef.current.values().next().value;
        if (first) handledMopScrubsRef.current.delete(first);
      }
      if (ev.avatarId === propsRef.current.selfId) continue;
      const rig = playerRigsRef.current.get(ev.avatarId);
      if (rig) {
        rig.mopScrubUntil = performance.now() + 360;
        rig.mopTargetWorldX = toWorldX(ev.x);
        rig.mopTargetWorldZ = toWorldZ(ev.y);
      }
      if (ev.erasedCount > 0) {
        propsRef.current.soundEngine.cue("mop", { at: { x: toWorldX(ev.x), z: toWorldZ(ev.y) } });
      }
    }
  }, [props.mopScrubEvents]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const strokes = props.graffitiStrokes ?? [];
    const map = graffitiMeshesRef.current;
    const activeIds = new Set<string>();
    for (const stroke of strokes) {
      activeIds.add(stroke.id);
      const existing = map.get(stroke.id);
      if (existing && existing.pointCount === stroke.points.length) {
        continue;
      }
      if (existing) {
        scene.remove(existing.obj);
        disposeObjectSafe(existing.obj);
      }
      const obj = createGraffitiStrokeObject(stroke);
      scene.add(obj);
      map.set(stroke.id, { obj, pointCount: stroke.points.length });
    }
    for (const [id, entry] of map) {
      if (!activeIds.has(id)) {
        scene.remove(entry.obj);
        disposeObjectSafe(entry.obj);
        map.delete(id);
      }
    }
  }, [props.graffitiStrokes, isPlanned]);

  useEffect(() => {
    for (const puff of props.smokePuffs) {
      if (handledPuffsRef.current.has(puff.id)) continue;
      handledPuffsRef.current.add(puff.id);
      spawnSmokeCloud(toWorldX(puff.x), toWorldZ(puff.y), puff.intensity);
    }
  }, [props.smokePuffs]);

  useEffect(() => {
    const layer = labelLayerRef.current;
    if (!layer) return;
    const { furniture, soundEngine } = propsRef.current;
    for (const ev of props.furnitureInteractions) {
      if (handledInteractionsRef.current.has(ev.id)) continue;
      handledInteractionsRef.current.add(ev.id);
      const item = furniture.find((f) => f.id === ev.furnitureId);
      if (!item) continue;

      activeFxRef.current = activeFxRef.current.filter((existing) => {
        if (existing.furnitureId === ev.furnitureId) {
          existing.el.remove();
          return false;
        }
        return true;
      });

      const wx = toWorldX(item.x);
      const wz = toWorldZ(item.y);
      const at = { x: wx, z: wz };
      soundEngine.unlock();

      if (ev.kind === "slot_machine") {
        soundEngine.cue("slotSpin", { at });
        const card = document.createElement("div");
        card.className = "world-casino-card";
        const reelsRow = document.createElement("div");
        reelsRow.className = "world-casino-reels";
        const reelEls: HTMLSpanElement[] = [];
        for (let r = 0; r < 3; r += 1) {
          const span = document.createElement("span");
          span.className = "world-casino-reel";
          span.textContent = SLOT_SYMBOLS[(ev.id + r * 2) % SLOT_SYMBOLS.length]!;
          reelsRow.appendChild(span);
          reelEls.push(span);
        }
        const labelEl = document.createElement("div");
        labelEl.className = "world-casino-label";
        labelEl.textContent = "SPINNING...";
        card.append(reelsRow, labelEl);
        layer.appendChild(card);

        activeFxRef.current.push({
          id: ev.id,
          furnitureId: ev.furnitureId,
          kind: ev.kind,
          outcome: ev.outcome,
          reels: ev.reels && ev.reels.length === 3 ? ev.reels : ["🍒", "🍋", "🔔"],
          label: ev.label,
          el: card,
          reelEls,
          labelEl,
          age: 0,
          duration: 3.45,
          nextTickAt: 0.08,
          tickStep: 0,
          revealedReels: 0,
          resultTriggered: false,
          lastSteamAt: 0,
        });
      } else {
        if (ev.kind === "espresso_bar") {
          soundEngine.cue("coffee", { at });
          spawnInteractionBurst(wx, 1.12, wz, 8, [0xf8fafc, 0xe2e8f0], true);
        } else if (ev.kind === "coffee_table" || ev.kind === "meeting_table") {
          soundEngine.cue("paper", { at });
          spawnInteractionBurst(wx, 0.72, wz, 7, [0xf8fafc, 0xfef3c7]);
        } else if (ev.kind === "bookshelf") {
          soundEngine.cue("page", { at });
          spawnInteractionBurst(wx, 1.35, wz, 6, [0xfef3c7, 0xfde68a]);
        } else if (ev.kind === "plant") {
          soundEngine.cue("leaves", { at });
          spawnInteractionBurst(wx, 1.15, wz, 8, [0x4ade80, 0x22c55e, 0x86efac]);
        } else if (ev.kind === "floor_lamp" || ev.kind === "table_lamp" || ev.kind === "neon_sign") {
          soundEngine.cue(ev.lit ?? true ? "lampOn" : "lampOff", { at });
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 1.45, wz, 6, [0xfef08a, 0x38bdf8]);
          }
        } else if (ev.kind === "arcade") {
          soundEngine.cue("coin", { at });
          spawnInteractionBurst(wx, 1.45, wz, 11, [0x38bdf8, 0xc084fc, 0xfacc15]);
        } else if (ev.kind === "jukebox") {
          soundEngine.cue(ev.lit ?? true ? "needleDrop" : "needleLift", { at });
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 1.1, wz, 9, [0xf59e0b, 0xfde047, 0x38bdf8]);
          }
        } else if (ev.kind === "ping_pong") {
          soundEngine.cue("rally", { at });
          spawnInteractionBurst(wx, 1.05, wz, 7, [0xf8fafc, 0xfb923c]);
        } else if (ev.kind === "aquarium") {
          soundEngine.cue("bubbles", { at });
          fishFedAtRef.current.set(ev.furnitureId, performance.now());
          spawnInteractionBurst(wx, 1.5, wz, 12, [0xf59e0b, 0xfde68a, 0xb45309]);
        } else if (ev.kind === "fireplace") {
          soundEngine.cue(ev.lit ?? true ? "fireLight" : "fireOut", { at });
          if (ev.lit ?? true) {
            spawnInteractionBurst(wx, 0.92, wz, 14, [0xf97316, 0xfacc15, 0xfb923c]);
          } else {
            spawnInteractionBurst(wx, 0.92, wz, 6, [0x71717a, 0xa1a1aa], true);
          }
        } else if (ev.kind === "chess_table") {
          soundEngine.cue("chess", { at });
          chessMoveStepRef.current += 1;
          spawnInteractionBurst(wx, 0.92, wz, 5, [0xfef3c7, 0xd4d4d8]);
        } else if (ev.kind === "vending_machine") {
          soundEngine.cue("vending", { at });
          spawnInteractionBurst(wx, 1.1, wz, 10, [0x38bdf8, 0x34d399, 0xfde047]);
        } else if (ev.kind === "synth_station") {
          soundEngine.cue("synth", { at, variant: synthStepRef.current++ });
          spawnInteractionBurst(wx, 1.12, wz, 12, [0xc084fc, 0x38bdf8, 0xf472b6]);
        } else if (ev.kind === "gong") {
          gongsRef.current?.strike(ev.furnitureId, ev.actorId);
        } else if (ev.kind === "mop_bucket") {
          soundEngine.cue("mop", { at });
        }

        const toast = document.createElement("div");
        toast.className = "world-fx-toast";
        toast.textContent = ev.label;
        layer.appendChild(toast);
        activeFxRef.current.push({
          id: ev.id,
          furnitureId: ev.furnitureId,
          kind: ev.kind,
          outcome: ev.outcome,
          reels: [],
          label: ev.label,
          el: toast,
          reelEls: [],
          labelEl: null,
          age: 0,
          duration: 1.85,
          nextTickAt: 99,
          tickStep: 0,
          revealedReels: 3,
          resultTriggered: true,
          lastSteamAt: 0,
        });
      }
    }
  }, [props.furnitureInteractions]);

  useEffect(() => {
    if (!props.walkTarget || !localPosRef.current) return;
    const walkLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : props.layout;
    const prevX = toWorldX(localPosRef.current.x);
    const prevZ = toWorldZ(localPosRef.current.y);
    const safeTarget = keepInWorld(props.walkTarget.x, props.walkTarget.y, walkLayout, 8);
    const resolved = resolveCircleCollisions(
      safeTarget.x,
      safeTarget.y,
      PLAYER_COLLISION_RADIUS,
      collidersRef.current.all,
      riseOf(standingOf({ ...safeTarget, floor: floorBeneath(safeTarget) })),
    );

    spawnTeleportFx(prevX, prevZ, 0xa78bfa);
    localPosRef.current.floor = floorBeneath(resolved);
    localPosRef.current.x = resolved.x;
    localPosRef.current.y = resolved.y;
    localPosRef.current.vx = 0;
    localPosRef.current.vy = 0;
    localPosRef.current.sittingOnId = null;
    localPosRef.current.seatRotation = null;
    spawnTeleportFx(toWorldX(resolved.x), toWorldZ(resolved.y), 0x38bdf8);
    propsRef.current.soundEngine.unlock();
    propsRef.current.soundEngine.cue("teleport");

    cameraFollowSelfRef.current = true;
    tellMove();
    props.onClearWalkTarget();
  }, [
    props.walkTarget,
    props.layout.width,
    props.layout.height,
    props.onMoveSelf,
    props.onClearWalkTarget,
  ]);

  useEffect(() => {
    const world = worldRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    if (!world || !renderer || !scene) return;
    const maxAniso = Math.min(8, renderer.maxAnisotropy);
    const statusByZoneId = new Map(props.layout.zones.map((z) => [z.id, z.status]));
    const roomById = new Map(props.layout.rooms.map((r) => [r.id, r]));
    const { depart, dispatch } = createDepartureParty(props.layout);

    const justWentOffline = new Set<string>();
    const justCameOnline = new Set<string>();
    for (const room of props.layout.rooms) {
      const wasOnline = prevRoomOnlineRef.current.get(room.id);
      if (wasOnline === true && !room.hostEnabled) {
        justWentOffline.add(room.id);
      } else if (wasOnline === false && room.hostEnabled) {
        justCameOnline.add(room.id);
      }
      prevRoomOnlineRef.current.set(room.id, room.hostEnabled);
      for (let i = 0; i < world.roomLightSpecs.length; i += 1) {
        const spec = world.roomLightSpecs[i]!;
        if (spec.roomId === room.id) {
          spec.offline = !room.hostEnabled;
          break;
        }
      }
    }

    if (justCameOnline.size > 0) {
      removeDepartingAgents((agent) =>
        [...justCameOnline].some((roomId) => agent.groupId.startsWith(`offline:${roomId}:`)),
      );
    }

    const departIdxByRoom = new Map<string, number>();
    let playedReturnTeleport = false;
    for (const rig of world.agentRigs) {
      const room = rig.roomId ? roomById.get(rig.roomId) ?? null : null;
      const nextOffline = room ? !room.hostEnabled : false;
      const nextStatus = statusByZoneId.get(rig.zoneId) ?? null;
      const offlineChanged = rig.offline !== nextOffline;
      const statusChanged = rig.status !== nextStatus;

      if (offlineChanged) {
        rig.offline = nextOffline;
        rig.root.visible = !nextOffline && !arrivingZoneIdsRef.current.has(rig.zoneId);
        if (!nextOffline && room && justCameOnline.has(room.id)) {
          spawnTeleportFx(rig.worldX, rig.worldZ, 0x38bdf8);
          if (!playedReturnTeleport) {
            playedReturnTeleport = true;
            propsRef.current.soundEngine.unlock();
            propsRef.current.soundEngine.cue("teleport");
          }
        } else if (nextOffline && room && justWentOffline.has(room.id)) {
          const idx = departIdxByRoom.get(room.id) ?? 0;
          departIdxByRoom.set(room.id, idx + 1);
          depart(room, rig, {
            groupId: `offline:${room.id}:${rig.zoneId}`,
            delay: idx * 0.35,
            speed: 3.6 + (idx % 3) * 0.25,
          });
        }
      }

      if (offlineChanged || statusChanged) {
        rig.status = nextStatus;
        const statusColor = getTaskStatusColor(nextStatus);
        world.setZoneStatusColor(rig.zoneId, statusColor.hex);

        const nextScreenMat = getMonitorScreenMaterial(nextStatus, rig.brand, nextOffline, maxAniso);
        for (const target of rig.monitorScreenMeshes) {
          if (target.materialIndex !== null && Array.isArray(target.mesh.material)) {
            const nextList = [...target.mesh.material];
            nextList[target.materialIndex] = nextScreenMat;
            target.mesh.material = nextList;
          } else {
            target.mesh.material = nextScreenMat;
          }
        }
        rig.monitorMaterials = [nextScreenMat];

        if (!rig.isMain) {
          const subEl = worldLabelElsRef.current.get(`sub:${rig.zoneId}`);
          if (subEl) {
            subEl.className = `world-tag world-tag-subagent ${statusColor.statusClass}`;
            subEl.style.setProperty("--status-accent", statusColor.css);
          }
        }
      }
    }
    dispatch();
    for (const room of props.layout.rooms) {
      const el = worldLabelElsRef.current.get(`room:${room.id}`);
      if (!el) continue;
      setRoomLabelContent(el, roomLabelText(room), !room.unlocked);
    }
    for (const zone of props.layout.zones) {
      const el = worldLabelElsRef.current.get(`sub:${zone.id}`);
      if (el) el.textContent = subagentLabelText(zone);
    }
    world.setTaskTitles(props.layout);
  }, [props.layout]);

  function gatherColliders(activeLayout: OfficeLayout, furniture: readonly PlacedFurniture[]) {
    supportsRef.current = [
      ...buildOfficeColliders(activeLayout, []),
      ...buildSkateparkColliders(activeLayout),
      ...(exteriorRef.current?.open.colliders ?? []),
      ...(exteriorRef.current?.parked ?? []),
    ];
    collidersRef.current = new ColliderField([
      ...buildOfficeColliders(activeLayout, furniture),
      ...outdoorColliders(activeLayout),
    ]);
  }

  function settleThings(activeLayout: OfficeLayout, place: Neighbourhood) {
    propsRef.current.soundEngine.setPremises(findAcousticRooms(place));
    things.stage.settle(place.open.things, new ThingAreas(activeLayout, place), place.open.goals, place.open);
  }

  function syncSceneFurniture(activeLayout: OfficeLayout) {
    syncedFurnitureRef.current = propsRef.current.furniture;
    const furniture = furnitureForLayout(activeLayout, propsRef.current.furniture);
    prioritizeFurnitureModels(furniture.map((item) => item.kind));
    indoorsRef.current = new ColliderField([
      ...buildOfficeColliders(activeLayout, furniture),
      ...collideFurnishing(activeLayout, propsRef.current.furniture),
    ]);
    gatherColliders(activeLayout, furniture);
    const byId = furnitureByIdRef.current;
    const pos = localPosRef.current;
    const prevSittingItem = pos?.sittingOnId ? byId.get(pos.sittingOnId) ?? null : null;
    byId.clear();
    for (const item of furniture) byId.set(item.id, item);
    if (pos?.sittingOnId) {
      const nextSittingItem = byId.get(pos.sittingOnId);
      if (nextSittingItem && prevSittingItem) {
        const dx = nextSittingItem.x - prevSittingItem.x;
        const dy = nextSittingItem.y - prevSittingItem.y;
        if (dx !== 0 || dy !== 0) {
          pos.x += dx;
          pos.y += dy;
        }
      } else if (!nextSittingItem && !isTownSeat(pos.sittingOnId)) {
        pos.sittingOnId = null;
        pos.seatRotation = null;
      }
    }
    const scene = sceneRef.current;
    if (!scene) return;
    const map = furnitureMeshesRef.current;
    for (const [id, mesh] of map) {
      if (!byId.has(id)) {
        if (hoveredDeleteIdRef.current === id) {
          clearDeleteHighlight();
        }
        scene.remove(mesh);
        disposeObjectSafe(mesh);
        map.delete(id);
      }
    }

    for (const item of furniture) {
      const baseY = getFurnitureBaseY(item.x, item.y, getGroundWorld());
      const existing = map.get(item.id);
      if (!existing) {
        const mesh = createFurnitureMesh(item.kind);
        mesh.position.set(toWorldX(item.x), baseY, toWorldZ(item.y));
        mesh.rotation.y = item.rotation;
        mesh.updateMatrix();
        mesh.updateMatrixWorld(true);
        freezeStaticFurniture(mesh, item.kind);
        scene.add(mesh);
        map.set(item.id, mesh);
      } else {
        syncFurnitureMeshTransform(existing, item, baseY);
      }
    }
    gongsRef.current?.hang(furniture, map);
    whiteboardsRef.current?.hang(furniture, (item) => getFurnitureBaseY(item.x, item.y, getGroundWorld()));
    things.stage.furnish([...stockRacks(furniture, ({ x, y }) => getFurnitureBaseY(x, y, getGroundWorld())), ...stockDesks(activeLayout)]);
    if (hoveredDeleteIdRef.current && deleteRingRef.current?.visible) {
      const hoveredItem = byId.get(hoveredDeleteIdRef.current);
      if (hoveredItem) {
        const hoverBaseY = getFurnitureBaseY(hoveredItem.x, hoveredItem.y, getGroundWorld());
        deleteRingRef.current.position.set(
          toWorldX(hoveredItem.x),
          hoverBaseY + 0.048,
          toWorldZ(hoveredItem.y),
        );
        deleteRingRef.current.updateMatrixWorld(true);
      }
    }
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
  }

  useEffect(() => {
    if (props.covered || isPlanned) return;
    void orderBlueprint(props.layout).finally(() => setPlanned(true));
  }, [props.covered]);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;
    if (!getModelLoadProgress().done || !isPlanned || props.covered) return;
    if (prevLayoutRef.current && layoutShapeKey(prevLayoutRef.current) === props.layoutKey) return;
    const maxAniso = Math.min(8, renderer.maxAnisotropy);
    if (prevLayoutRef.current) {
      launchSettledRoomDeparture(prevLayoutRef.current, props.layout, maxAniso);
      launchNewZoneArrivals(prevLayoutRef.current, props.layout);
      const isFrozen =
        (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) &&
        frozenLayoutRef.current !== null;
      const pos = localPosRef.current;
      if (!isFrozen && pos && !pos.sittingOnId) {
        const shifted = reanchorPointForLayoutShift(
          pos.x,
          pos.y,
          prevLayoutRef.current,
          props.layout,
        );
        if (shifted) {
          pos.x = shifted.x;
          pos.y = shifted.y;
        }
      }
    }
    rebuildWorldWithReservedBounds(props.layout, maxAniso);
    prevLayoutRef.current = props.layout;
    reachLaunchStage("world");
  }, [props.layoutKey, props.covered, isPlanned]);

  useEffect(() => {
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
        ? frozenLayoutRef.current
        : props.layout;
    if (syncedFurnitureRef.current !== props.furniture) syncSceneFurniture(activeLayout);
    const pos = localPosRef.current;
    if (pos && !pos.sittingOnId) {
      const resolved = resolveCircleCollisions(pos.x, pos.y, PLAYER_COLLISION_RADIUS, collidersRef.current.all, riseOf(standingOf(pos)));
      const safe = keepInWorld(resolved.x, resolved.y, activeLayout, 8);
      if (Math.hypot(safe.x - pos.x, safe.y - pos.y) > 1.5) {
        pos.x = safe.x;
        pos.y = safe.y;
        tellMove();
      }
    }
  }, [props.layoutKey, props.furniture]);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;
    const maxAniso = Math.min(8, renderer.maxAnisotropy);
    const map = standMeshesRef.current;
    const threads = props.threads ?? [];
    const summaries = props.standSummaryByKey;
    const activeLayout =
      (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) &&
      frozenLayoutRef.current
        ? frozenLayoutRef.current
        : props.layout;

    const roomFacingSouth = new Set<string>();
    for (const room of activeLayout.rooms) {
      if (room.doorRect.y < room.rect.y + room.rect.h / 2) {
        roomFacingSouth.add(room.id);
      }
    }

    const nextKeys = new Set<string>();
    let geometryChanged = false;

    for (const zone of activeLayout.zones) {
      if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
      if (!zone.hostId || !zone.threadId) continue;
      const resolved = resolveZoneStands(zone, threads, summaries);
      if (resolved.stands.length === 0) continue;

      const facingSouth = Boolean(zone.roomId && roomFacingSouth.has(zone.roomId));
      const placements = computeStandPositions(zone, facingSouth, resolved.stands);
      const targetThreadId = zone.targetThreadId ?? zone.threadId;
      const accentHex = new THREE.Color(zone.accentColor || "#94a3b8").getHex();

      for (const placement of placements) {
        const key = `${zone.id}:${placement.kind}`;
        nextKeys.add(key);
        const hit: AgentStandHitData = {
          zoneId: zone.id,
          hostId: zone.hostId,
          threadId: targetThreadId,
          kind: placement.kind,
        };
        const count = resolved.counts[placement.kind];
        const mediaItems =
          placement.kind === "media"
            ? (props.mediaItemsByKey?.get(`${zone.hostId}:${targetThreadId}`) ?? [])
            : [];
        const existing = map.get(key);
        if (existing) {
          existing.placement = placement;
          existing.hit = hit;
          existing.mediaItems = mediaItems;
          existing.handle.setHitData(hit);
          existing.handle.update({ count, accentHex, mediaItems });
          existing.handle.group.position.set(placement.x, placement.y, placement.z);
          existing.handle.group.rotation.y = placement.rotationY;
          existing.handle.group.scale.setScalar(placement.scale);
          existing.handle.group.updateMatrixWorld(true);
        } else {
          const handle = createAgentStandMesh(placement.kind, count, accentHex, {
            hitData: hit,
            mediaItems,
            anisotropy: maxAniso,
            paint: placement.kind === "browser" ? (canvas, tabs) => pageBoards.paint(canvas, map.get(key)?.hit ?? hit, tabs) : undefined,
          });
          handle.group.position.set(placement.x, placement.y, placement.z);
          handle.group.rotation.y = placement.rotationY;
          handle.group.scale.setScalar(placement.scale);
          handle.group.updateMatrixWorld(true);
          scene.add(handle.group);
          map.set(key, { handle, placement, hit, mediaItems });
          geometryChanged = true;
        }
      }
    }

    for (const [key, entry] of map) {
      if (!nextKeys.has(key)) {
        if (hoveredStandKeyRef.current === key) {
          hoveredStandKeyRef.current = null;
        }
        scene.remove(entry.handle.group);
        entry.handle.dispose();
        map.delete(key);
        geometryChanged = true;
      }
    }

    if (geometryChanged) {
      renderer.shadowMap.needsUpdate = true;
    }
  }, [props.layout, props.layoutKey, props.threads, props.standSummaryByKey, props.mediaItemsByKey, isPlanned]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;
    clearDeleteHighlight();
    const clearGhost = () => {
      if (ghostRef.current) {
        scene.remove(ghostRef.current);
        disposeObjectSafe(ghostRef.current);
        ghostRef.current = null;
        ghostCompassRef.current = null;
      }
      ghostAnchorRef.current = null;
    };
    clearGhost();

    const mountGhost = (tool: FurnitureKind) => {
      if (cancelled) return;
      clearGhost();
      const ghost = createFurnitureMesh(tool, false, false);
      ghost.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          if (!obj.userData.sharedMaterial) {
            const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of oldMats) {
              mat.dispose();
            }
          }
          obj.userData.sharedMaterial = true;
          obj.material = SHARED_GHOST_MAT;
        }
      });
      const compassGroup = new THREE.Group();
      const ring = new THREE.Mesh(SHARED_GHOST_RING_GEO, SHARED_GHOST_RING_MAT);
      ring.userData.sharedGeometry = true;
      ring.userData.sharedMaterial = true;
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      ring.userData.isGhostCompass = true;
      const pointerShaft = new THREE.Mesh(SHARED_GHOST_SHAFT_GEO, SHARED_GHOST_CONE_MAT);
      pointerShaft.userData.sharedGeometry = true;
      pointerShaft.userData.sharedMaterial = true;
      pointerShaft.position.set(0, 0.055, 0.78);
      pointerShaft.userData.isGhostCompass = true;
      const pointerTick = new THREE.Mesh(SHARED_GHOST_CONE_GEO, SHARED_GHOST_CONE_MAT);
      pointerTick.userData.sharedGeometry = true;
      pointerTick.userData.sharedMaterial = true;
      pointerTick.rotation.x = Math.PI / 2;
      pointerTick.position.set(0, 0.06, 1.06);
      pointerTick.userData.isGhostCompass = true;
      compassGroup.add(ring, pointerShaft, pointerTick);
      const fp = FURNITURE_FOOTPRINTS[tool];
      const compassScale = Math.max(0.85, Math.max(fp.w, fp.h) * WORLD_SCALE * 0.58);
      compassGroup.scale.set(compassScale, 1, compassScale);
      compassGroup.visible = true;
      ghost.add(compassGroup);
      ghostCompassRef.current = compassGroup;

      ghost.rotation.y = ghostRotationRef.current;
      ghost.visible = false;
      ghost.updateMatrixWorld(true);
      scene.add(ghost);
      ghostRef.current = ghost;
    };

    if (props.buildMode && props.buildTool !== "delete") {
      const tool = props.buildTool;
      mountGhost(tool);
      if (ghostRef.current?.userData.isFallback) {
        void ensureFurnitureModel(tool).then(() => {
          if (!cancelled && ghostRef.current?.userData.isFallback) {
            mountGhost(tool);
          }
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [props.buildMode, props.buildTool]);

  useEffect(() => {
    const syncAvatarsFromStore = () => {
      const scene = sceneRef.current;
      const shadowTex = shadowTexRef.current;
      const layer = labelLayerRef.current;
      if (!scene || !shadowTex) return;
      const store = propsRef.current.avatarStore;
      const selfId = propsRef.current.selfId;
      const rigs = playerRigsRef.current;

      const activeIds = new Set<string>();
      let avatarsChanged = false;
      for (const avatar of store.values()) {
        activeIds.add(avatar.id);
        const isSelf = avatar.id === selfId;
        const existing = rigs.get(avatar.id);
        if (!existing) {
          const created = createPlayerRig(avatar, isSelf, shadowTex, crowdRef.current!);
          created.root.updateMatrixWorld(true);
          scene.add(created.root);
          rigs.set(avatar.id, created);
          avatarsChanged = true;
          if (layer) {
            const el = document.createElement("div");
            setPlayerLabelContent(el, describePerson(avatar), avatar.color, isSelf);
            layer.appendChild(el);
            playerLabelElsRef.current.set(avatar.id, el);
          }
        } else {
          existing.targetX = toWorldX(avatar.x);
          existing.targetZ = toWorldZ(avatar.y);
          existing.pttRing.visible = avatar.holdingPtt;
          const ringMat = existing.selfRing.material as THREE.MeshBasicMaterial;
          ringMat.opacity = isSelf ? 0.36 : 0.2;
          const labelEl = playerLabelElsRef.current.get(avatar.id);
          if (labelEl) {
            setPlayerLabelContent(labelEl, describePerson(avatar), avatar.color, isSelf);
          }
        }
        if (isSelf && !localPosRef.current) {
          localPosRef.current = {
            x: avatar.x,
            y: avatar.y,
            floor: avatar.floor,
            vx: 0,
            vy: 0,
            facing: avatar.facing,
            angle: initialSelfAngleRef.current,
            sittingOnId: avatar.sittingOnId,
            seatRotation: avatar.seatRotation,
          };
          if (cameraFollowSelfRef.current) {
            cameraTargetRef.current.set(toWorldX(avatar.x), 0, toWorldZ(avatar.y));
          }
        } else if (isSelf && localPosRef.current) {
          const localSitting = localPosRef.current.sittingOnId;
          if (
            localSitting &&
            !isTownSeat(localSitting) &&
            !furnitureByIdRef.current.has(localSitting)
          ) {
            localPosRef.current.sittingOnId = null;
            localPosRef.current.seatRotation = null;
          }
        }
      }

      for (const [id, rig] of rigs) {
        if (!activeIds.has(id)) {
          dismissPlayerRig(scene, rig);
          rigs.delete(id);
          avatarsChanged = true;
          const labelEl = playerLabelElsRef.current.get(id);
          if (labelEl) {
            labelEl.remove();
            playerLabelElsRef.current.delete(id);
          }
        }
      }
      if (avatarsChanged && rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    };

    const syncNextFrame = () => {
      pendingAvatarSyncRef.current = syncAvatarsFromStore;
    };
    syncNextFrame();
    const unsubscribe = props.avatarStore.subscribe(syncNextFrame);
    return () => {
      unsubscribe();
      pendingAvatarSyncRef.current = null;
    };
  }, [props.avatarStore, props.selfId]);

  useEffect(() => {
    const syncAltLabels = (visible: boolean) => {
      labelLayerRef.current?.classList.toggle("alt-labels-visible", visible);
      altLabelsFollowUntilRef.current = visible ? Infinity : performance.now() + ALT_LABEL_FADE_MS;
    };

    const onAltKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.key === "Alt" || e.code === "AltLeft" || e.code === "AltRight") {
        syncAltLabels(true);
        if (
          (e.code === "AltLeft" || e.code === "AltRight") &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey
        ) {
          e.preventDefault();
        }
      }
    };

    const onAltKeyUp = (e: KeyboardEvent) => {
      if (!e.altKey || e.key === "Alt" || e.code === "AltLeft" || e.code === "AltRight") {
        syncAltLabels(e.altKey);
      }
    };

    const isLocalStunned = (): boolean => {
      if (performance.now() < crashStunUntilRef.current) return true;
      const selfId = propsRef.current.selfId;
      const selfAv = selfId ? propsRef.current.avatarStore.get(selfId) : null;
      if (!selfAv?.stunnedUntil) return false;
      return Date.now() + (propsRef.current.serverClockOffsetMs ?? 0) < selfAv.stunnedUntil;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreSceneKeyDown(e)) return;
      propsRef.current.soundEngine.unlock();
      if (!e.repeat && worldStageRef.current?.eggs?.press(e.code)) {
        e.preventDefault();
        return;
      }
      if (isLocalStunned()) {
        if (e.code in HEADINGS || e.code === "KeyQ" || e.code === "KeyE") {
          e.preventDefault();
        }
        return;
      }
      if (gate.isAway && e.code === "Backspace") {
        e.preventDefault();
        gate.leave();
        return;
      }
      gate.living?.press(e.code);
      if (motoringRef.current?.motors.press(e)) {
        e.preventDefault();
        return;
      }
      const seat = localPosRef.current?.sittingOnId ?? null;
      if (controls.press(e, seat, propsRef.current.selfId) || exteriorRef.current?.open.shops.venues.press(e.code, seat)) {
        e.preventDefault();
        return;
      }
      if (barber.press(e, localPosRef.current?.sittingOnId ?? null, lookOfSelf)) {
        e.preventDefault();
        return;
      }
      if (!e.repeat && pressSignal(e.code)) {
        e.preventDefault();
        return;
      }
      if (e.code === "KeyR" && hasPaperInHand()) {
        e.preventDefault();
        setIsWriting(true);
        return;
      }
      if (e.code === "KeyQ" && !e.repeat && !propsRef.current.buildMode && localPosRef.current) {
        const pos = localPosRef.current;
        const selfId = propsRef.current.selfId;
        const selfAv = selfId ? propsRef.current.avatarStore.get(selfId) : null;
        if (selfAv?.carriedFurnitureKind) {
          e.preventDefault();
          const tx = pos.x + Math.sin(pos.angle) * 200;
          const ty = pos.y + Math.cos(pos.angle) * 200;
          propsRef.current.onThrowFurniture?.(tx, ty);
          return;
        }
        if (selfAv?.carriedAgentZoneId) {
          e.preventDefault();
          const tx = pos.x + Math.sin(pos.angle) * 210;
          const ty = pos.y + Math.cos(pos.angle) * 210;
          propsRef.current.onThrowAgent?.(tx, ty);
          return;
        }
        if (pressCarry()) {
          e.preventDefault();
          return;
        }
        if (isJanitorWithinReach(pos)) {
          e.preventDefault();
          propsRef.current.onPickupAgent?.(JANITOR_ID);
          return;
        }
        let nearestFurn: PlacedFurniture | null = null;
        let nearestFurnDist = 115;
        for (const item of furnitureByIdRef.current.values()) {
          const occupied = Array.from(propsRef.current.avatarStore.values()).some(
            (a) => a.sittingOnId === item.id,
          );
          if (occupied) continue;
          const d = Math.hypot(item.x - pos.x, item.y - pos.y);
          if (d < nearestFurnDist) {
            nearestFurnDist = d;
            nearestFurn = item;
          }
        }
        let nearestAgentZoneId: string | null = null;
        let nearestAgentDist = 120;
        const busyAgentZones = new Set<string>();
        for (const av of propsRef.current.avatarStore.values()) {
          if (av.carriedAgentZoneId) busyAgentZones.add(av.carriedAgentZoneId);
        }
        for (const flying of activeAgentThrowsRef.current) {
          busyAgentZones.add(flying.zoneId);
        }
        for (const zone of propsRef.current.layout.zones) {
          if ((zone.kind !== "main_desk" && zone.kind !== "cubicle") || !zone.agentSeat) continue;
          if (busyAgentZones.has(zone.id)) continue;
          const d = Math.hypot(zone.agentSeat.x - pos.x, zone.agentSeat.y - pos.y);
          if (d < nearestAgentDist) {
            nearestAgentDist = d;
            nearestAgentZoneId = zone.id;
          }
        }
        if (nearestAgentZoneId && nearestAgentDist <= nearestFurnDist) {
          e.preventDefault();
          propsRef.current.onPickupAgent?.(nearestAgentZoneId);
          return;
        }
        if (nearestFurn) {
          e.preventDefault();
          propsRef.current.onPickupFurniture?.(nearestFurn.id);
          return;
        }
      }
      if (e.code === "KeyE" && !e.repeat && !propsRef.current.buildMode && localPosRef.current) {
        if (viewpointRef.current?.isPeering) {
          e.preventDefault();
          leaveTelescope();
          return;
        }
        const press = choosePress(findOffers());
        if (press) {
          e.preventDefault();
          press();
          return;
        }
      }
      if (e.code === "KeyF" && !e.repeat && !propsRef.current.buildMode) {
        const selfId = propsRef.current.selfId;
        const selfAv = selfId ? propsRef.current.avatarStore.get(selfId) : null;
        if (selfAv?.heldDrink && selfAv.heldDrink.sipsLeft > 0) {
          e.preventDefault();
          const key = `${selfAv.heldDrink.kind}:${selfAv.heldDrink.name}`;
          if (drinkingLocalRef.current.drinkKey !== key || drinkingLocalRef.current.level <= 0) {
            drinkingLocalRef.current.drinkKey = key;
            drinkingLocalRef.current.level = selfAv.heldDrink.sipsLeft;
          }
          if (!drinkingLocalRef.current.active) {
            drinkingLocalRef.current.active = true;
            drinkingLocalRef.current.lastSyncAt = performance.now();
            propsRef.current.onDrinkState?.(true, Math.round(drinkingLocalRef.current.level));
          }
          return;
        }
      }
      const also = e.code === "KeyF" && !e.repeat && !propsRef.current.buildMode ? chooseTag(findOffers())?.also : null;
      if (also) {
        e.preventDefault();
        also();
        return;
      }
      if (e.code in HEADINGS) {
        e.preventDefault();
        keysRef.current.add(e.code);
        viewpointRef.current!.forgetPointer();
        cameraFollowSelfRef.current = true;
        leaveTelescope();
        propsRef.current.onCancelMiniGame?.();
        if (zaplatkaRef.current?.isPettedBy(propsRef.current.selfId!)) propsRef.current.send({ type: "pet_cat", isPetting: false });
        if (findRide()) {
          if (!e.repeat) walkAboard(e.code);
        } else if (localPosRef.current?.sittingOnId) standUp();
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        if (pullCord()) return;
        const pos = localPosRef.current;
        if (pos && !pos.sittingOnId && !isLocalStunned()) {
          const air = skateparkAirRef.current;
          if (air.airY <= air.prevSurfaceY + 0.14 && air.airVy <= 0.1) {
            air.airVy = 6.2;
            const { selfId, soundEngine } = propsRef.current;
            soundEngine.cue(selfId && things.bearers.isRiding(selfId) ? "trick" : "jump");
          }
        }
        return;
      }
      if (e.code === "KeyC" && !e.repeat) {
        e.preventDefault();
        if (!smokingLocalRef.current.active) {
          smokingLocalRef.current = { active: true, startedAt: performance.now() };
          propsRef.current.onSmokeState(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      controls.release(e.code);
      motoringRef.current?.motors.controls.release(e.code);
      exteriorRef.current?.open.shops.venues.release(e.code);
      gate.living?.release(e.code);
      if (keysRef.current.delete(e.code) && localPosRef.current && !localPosRef.current.sittingOnId) {
        tellWhereIAm();
        return;
      }
      if (e.code === "KeyF" && drinkingLocalRef.current.active) {
        e.preventDefault();
        drinkingLocalRef.current.active = false;
        propsRef.current.onDrinkState?.(false, Math.max(0, Math.round(drinkingLocalRef.current.level)));
        return;
      }
      if (e.code === "KeyC" && smokingLocalRef.current.active) {
        e.preventDefault();
        const heldMs = performance.now() - smokingLocalRef.current.startedAt;
        const intensity = Math.max(0.2, Math.min(1, heldMs / 2000));
        smokingLocalRef.current.active = false;
        propsRef.current.onSmokeState(false, intensity);
      }
    };

    const onBlur = () => {
      syncAltLabels(false);
      controls.releaseAll();
      motoringRef.current?.motors.controls.releaseAll();
      if (drinkingLocalRef.current.active) {
        drinkingLocalRef.current.active = false;
        propsRef.current.onDrinkState?.(false, Math.max(0, Math.round(drinkingLocalRef.current.level)));
      }
      keysRef.current.clear();
      if (localPosRef.current) {
        localPosRef.current.vx = 0;
        localPosRef.current.vy = 0;
      }
      if (smokingLocalRef.current.active) {
        smokingLocalRef.current.active = false;
        propsRef.current.onSmokeState(false, 0.35);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        syncAltLabels(false);
        keysRef.current.clear();
        if (localPosRef.current) {
          localPosRef.current.vx = 0;
          localPosRef.current.vy = 0;
        }
      }
    };

    window.addEventListener("keydown", onAltKeyDown, true);
    window.addEventListener("keyup", onAltKeyUp, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onAltKeyDown, true);
      window.removeEventListener("keyup", onAltKeyUp, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    scene.background = new THREE.Color(0x59b8ff);
    const fog = new THREE.Fog(0x59b8ff, 78, 195);
    scene.fog = fog;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      300,
    );

    const renderer = new SceneRenderer({ powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    const stopWatchingGraphics = watchGraphics(
      renderer.domElement,
      () => {
        renderer.domElement.style.visibility = "hidden";
        propsRef.current.onGraphicsLost();
      },
      () => propsRef.current.onGraphicsReturned(),
    );

    const renderGraph = new RenderGraph(scene);
    const crowd = new Crowd(orderFigure, () => (renderer.shadowMap.needsUpdate = true), kitUniforms.uNight);
    crowdRef.current = crowd;
    scene.add(crowd.mesh);
    const vakhter = new Vakhter(crowd);
    const cameraView = new CameraView();
    const atmosphere = createProductionAtmospherePipeline(
      renderer,
      renderGraph.scene,
      camera,
      container.clientWidth,
      container.clientHeight,
    );
    scene.environmentIntensity = 0.6;
    const worldStage = new WorldStage(scene, camera, renderer, atmosphere);
    worldStageRef.current = worldStage;
    const outsideEggs: Outside = {
      crowd,
      play: (ring, at, reach) => propsRef.current.soundEngine.at(at, reach).play(ring),
      burst: ({ x, y, z }, count, colors) => spawnInteractionBurst(x, y, z, count, colors),
      put: ({ x, z }) => {
        Object.assign(localPosRef.current!, { x: toLayoutX(x), y: toLayoutY(z), floor: GROUND_FLOOR });
        tellMove();
      },
      leap: ({ x, y, z }) => {
        Object.assign(localPosRef.current!, { vx: x / WORLD_SCALE, vy: z / WORLD_SCALE });
        skateparkAirRef.current.airVy = y;
      },
      fling: ({ x, y, z }) => {
        things.hands.lose(getHandsWorld()!, slip(x, z));
        flingSelf({ vx: x, vz: z, up: y }, false);
        propsRef.current.onCrash();
        worldStage.eggs?.fell(null);
      },
      useUp: (id) => {
        const request = { type: "finish_thing", id, departure: null } as const;
        propsRef.current.thingStore.expect(request, propsRef.current.selfId!);
        propsRef.current.onThing(request);
      },
    };
    const whiteboards = new Whiteboards(propsRef.current.boardStore);
    whiteboardsRef.current = whiteboards;
    const gongs = new Gongs(propsRef.current.gongStore, () => propsRef.current.soundEngine, (mouth, ahead) => things.effects.throwConfetti(mouth, ahead));
    gongsRef.current = gongs;
    scene.add(things.stage.root, things.effects.root, whiteboards.root, gongs.root);
    things.listen();
    const walkerSpot = new THREE.Vector3();
    const viewpoint = new Viewpoint(
      renderer.domElement,
      camera,
      { yaw: cameraYawRef, pitch: cameraPitchRef, zoom: zoomRef },
      setMouseMode,
      () => propsRef.current.needsCursor,
    );
    viewpointRef.current = viewpoint;

    const hemi = new THREE.HemisphereLight(0xeef5ff, 0x334031, 0.5);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e8, 2.95);
    sun.castShadow = true;
    sun.shadow.mapSize.width = SHADOW_MAP_SIZE;
    sun.shadow.mapSize.height = SHADOW_MAP_SIZE;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 96;
    sun.shadow.camera.left = -SHADOW_BOUND;
    sun.shadow.camera.right = SHADOW_BOUND;
    sun.shadow.camera.top = SHADOW_BOUND;
    sun.shadow.camera.bottom = -SHADOW_BOUND;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.025;
    const totalCX = (propsRef.current.layout.width * WORLD_SCALE) / 2;
    const totalCZ = (propsRef.current.layout.height * WORLD_SCALE) / 2;
    sun.position.set(totalCX - 22, 24, totalCZ + 22);
    sun.target.position.set(totalCX, 0, totalCZ);
    scene.add(sun);
    scene.add(sun.target);
    sunRef.current = sun;

    const rim = new THREE.DirectionalLight(EDGE, 0.42);
    rim.position.set(totalCX + 22, 16, totalCZ - 24);
    scene.add(rim);
    rimRef.current = rim;

    const lampVolume = new LampVolume();

    const particlePool = new ParticlePool3D(scene);
    particlePoolRef.current = particlePool;

    const rainfall = new Rainfall();
    scene.add(rainfall.root);

    const shadowTex = createSoftShadowTexture();
    const zaplatka = new Zaplatka(shadowTex, (at) => propsRef.current.soundEngine.at(at, PURRS_WITHIN).play(purr));
    zaplatkaRef.current = zaplatka;
    scene.add(zaplatka.root);
    shadowTexRef.current = shadowTex;

    let sceneReadyReported = false;
    atmosphere.compilePostProcessing(worldStage.paintMaterial);
    lampVolume.compile(renderer);
    reachLaunchStage("graphics");
    const shaderGate = new ShaderGate((drawables) => atmosphere.compile(drawables));
    let unmounted = false;
    let isSettled = false;
    const finishBehindTheScenes = async () => {
      startBackgroundFurniturePreload();
      const [{ Motoring }, { MailCorner }] = await Promise.all([import("../lib/motoring/motoring.ts"), import("../lib/mail/mailCorner.ts")]);
      if (unmounted) return;
      motoringRef.current = new Motoring(propsRef.current.motorStore, (request) => propsRef.current.onThing(request), () => propsRef.current.soundEngine);
      mailCornerRef.current = new MailCorner(propsRef.current.mailStore, camera, renderer.domElement);
      scene.add(motoringRef.current.stage.root, mailCornerRef.current.root);
      if (atmosphere.isSoftwareGpu) return;
      await worldStage.openSky();
      while (true) {
        await new Promise(requestAnimationFrame);
        if (unmounted) return;
        const next = renderGraph.allToCompile().find((drawable) => !shaderGate.isOpenFor(drawable));
        if (!next) return;
        await shaderGate.request([next]);
      }
    };
    const worldSwatches = createWorldSwatches();
    const isFirstFrameCompiled = (): boolean => {
      const drawables = renderGraph.firstToCompile();
      void shaderGate.request([...worldSwatches, ...drawables]);
      const ready = drawables.filter(shaderGate.isOpenFor).length;
      if (worldRef.current && worldStage.isReady) reportFirstFrame(ready, drawables.length);
      return ready === drawables.length;
    };
    const hideUncompiled = () => {
      void shaderGate.request(renderGraph.visibleToCompile())?.then(() => (renderer.shadowMap.needsUpdate = true));
      renderGraph.keepVisible(shaderGate.isOpenFor);
    };
    scene.updateMatrixWorld(true);
    void preloadOfficeModels();
    const unsubModels = onModelsReady(() => {
      if (propsRef.current.covered || !isPlannedRef.current) return;
      rebuildAllWorldAndAssets(true);
      reachLaunchStage("world");
    });
    const unsubFurnitureModel = onFurnitureModelReady((readyKind) => {
      const activeScene = sceneRef.current;
      if (!activeScene) return;
      let swapped = false;
      for (const [id, mesh] of furnitureMeshesRef.current) {
        if (!mesh.userData.isFallback) continue;
        const item = furnitureByIdRef.current.get(id);
        if (!item || item.kind !== readyKind) continue;
        const replacement = createFurnitureMesh(item.kind);
        if (replacement.userData.isFallback) {
          disposeObjectSafe(replacement);
          continue;
        }
        const baseY = getFurnitureBaseY(item.x, item.y, getGroundWorld());
        replacement.position.set(toWorldX(item.x), baseY, toWorldZ(item.y));
        replacement.rotation.y = item.rotation;
        replacement.updateMatrix();
        replacement.updateMatrixWorld(true);
        freezeStaticFurniture(replacement, item.kind);
        activeScene.remove(mesh);
        disposeObjectSafe(mesh);
        activeScene.add(replacement);
        furnitureMeshesRef.current.set(id, replacement);
        swapped = true;
      }
      if (swapped && rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    });
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let cachedCanvasRect = renderer.domElement.getBoundingClientRect();
    const refreshCanvasRect = () => {
      cachedCanvasRect = renderer.domElement.getBoundingClientRect();
    };
    window.addEventListener("scroll", refreshCanvasRect, { passive: true });
    window.addEventListener("resize", refreshCanvasRect, { passive: true });

    const screenToGround = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = cachedCanvasRect;
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hit = new THREE.Vector3();
      groundPlane.constant = -cameraTargetRef.current.y;
      return raycaster.ray.intersectPlane(groundPlane, hit) ? hit : null;
    };

    const furnitureUnder = (clientX: number, clientY: number, reach: number): PlacedFurniture | null => {
      const rect = cachedCanvasRect;
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      let bestId: string | null = null;
      let bestDist = reach;
      for (const [id, group] of furnitureMeshesRef.current) {
        if (raycaster.ray.distanceSqToPoint(group.position) > 16) continue;
        const hits = raycaster.intersectObject(group, true);
        if (hits.length > 0 && hits[0]!.distance < bestDist) {
          bestDist = hits[0]!.distance;
          bestId = id;
        }
      }
      return (bestId && furnitureByIdRef.current.get(bestId)) || null;
    };

    const pickFurnitureAtPointer = (clientX: number, clientY: number): PlacedFurniture | null => {
      const reach = viewpoint.isFirstPerson ? viewpoint.reach : Infinity;
      const under = furnitureUnder(clientX, clientY, reach);
      if (under) return under;

      const ground = screenToGround(clientX, clientY);
      const groundHit = ground && ground.distanceTo(camera.position) <= reach ? ground : null;
      if (!groundHit) return null;
      const lx = toLayoutX(groundHit.x);
      const ly = toLayoutY(groundHit.z);
      let nearest: PlacedFurniture | null = null;
      let nearestDist = 42;
      for (const item of furnitureByIdRef.current.values()) {
        const d = Math.hypot(item.x - lx, item.y - ly);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = item;
        }
      }
      return nearest;
    };

    let dragging = false;
    let orbiting = false;
    let orbitLastX = 0;
    let orbitLastY = 0;
    let dragStartWorld: THREE.Vector3 | null = null;
    let dragMoved = false;

    const canBuildAt = (lx: number, ly: number, activeLayout: OfficeLayout): boolean => {
      const selfId = propsRef.current.selfId;
      const selfAvatar = selfId ? propsRef.current.avatarStore.get(selfId) : null;
      const selfName = (selfAvatar?.name ?? "").trim().toLowerCase();
      const hasIdMatchedRoom =
        selfId !== null && activeLayout.rooms.some((r) => r.ownerUserId === selfId);
      for (const room of activeLayout.rooms) {
        const r = room.rect;
        if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
          if (!room.hostEnabled) return false;
          if (room.unlocked) return true;
          if (room.ownerUserId) {
            if (room.ownerUserId === selfId) return true;
            if (hasIdMatchedRoom) return false;
          }
          return selfName.length > 0 && room.ownerName.trim().toLowerCase() === selfName;
        }
      }
      return true;
    };

    const capturePointer = (pointerId: number) => {
      if (!viewpoint.isFirstPerson) renderer.domElement.setPointerCapture(pointerId);
    };

    const toGraffitiPoint = ({ x, y, z }: THREE.Vector3): GraffitiPoint => ({ x: Number(x.toFixed(3)), y: Number(Math.max(0.005, y).toFixed(3)), z: Number(z.toFixed(3)) });

    const findPaintable = ({ clientX, clientY }: Pick<PointerAim, "clientX" | "clientY">, stroke: SprayStroke | null): PaintableSpot | null => {
      const activeWorld = worldRef.current;
      if (!activeWorld) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      for (const { face, object, point } of raycaster.intersectObject(activeWorld.root, true)) {
        if (!face || point.y > 3.15 || point.y < -0.45) continue;
        const { x, y, z } = face.normal.clone().transformDirection(object.matrixWorld);
        if (Math.abs(y) > 0.78 && stroke?.surface !== "wall") return { surface: "floor", nx: 0, ny: 1, nz: 0, point: toGraffitiPoint(point) };
        const isSameWall = !stroke || (stroke.surface === "wall" && x * stroke.nx + y * stroke.ny + z * stroke.nz > 0.8);
        if (Math.abs(y) < 0.35 && point.y >= 0.08 && isSameWall) return { surface: "wall", nx: Number(x.toFixed(3)), ny: Number(y.toFixed(3)), nz: Number(z.toFixed(3)), point: toGraffitiPoint(point) };
      }
      const ground = stroke?.surface === "wall" ? null : screenToGround(clientX, clientY);
      return ground && { surface: "floor", nx: 0, ny: 1, nz: 0, point: toGraffitiPoint(new THREE.Vector3(ground.x, 0, ground.z)) };
    };

    const sendStroke = (stroke: SprayStroke) => {
      const { strokeId, surface, nx, ny, nz, points } = stroke;
      stroke.lastSentCount = points.length;
      stroke.lastSentAt = performance.now();
      propsRef.current.onPaintGraffiti?.({ strokeId, surface, nx, ny, nz, points: [...points] });
    };

    const aimStroke = (at: PointerAim, isByKey: boolean): (() => void) | null => {
      const { selfId } = propsRef.current;
      const spot = selfId && paintHeldBy(selfId) ? findPaintable(at, null) : null;
      return spot && (() => startStroke(spot, isByKey));
    };

    const startStroke = ({ point, ...surface }: PaintableSpot, isByKey: boolean): void => {
      const { soundEngine } = propsRef.current;
      const strokeId = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const stroke: SprayStroke = { strokeId, ...surface, points: [point], lastSentCount: 0, lastSentAt: 0, lastSoundAt: performance.now(), isByKey };
      activeSprayStrokeRef.current = stroke;
      soundEngine.unlock();
      soundEngine.cue("spray");
      sendStroke(stroke);
    };

    const continueStroke = (stroke: SprayStroke, at: PointerAim | PointerEvent) => {
      const next = stroke.points.length < 150 ? findPaintable(at, stroke)?.point : undefined;
      const last = stroke.points[stroke.points.length - 1]!;
      if (!next || Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z) < 0.065) return;
      stroke.points.push(next);
      const now = performance.now();
      if (now - stroke.lastSoundAt > 95) {
        stroke.lastSoundAt = now;
        propsRef.current.soundEngine.cue("spray");
      }
      if (now - stroke.lastSentAt > 65 || stroke.points.length - stroke.lastSentCount >= 4) sendStroke(stroke);
    };

    const finishStroke = (stroke: SprayStroke) => {
      activeSprayStrokeRef.current = null;
      if (stroke.points.length !== stroke.lastSentCount) sendStroke(stroke);
    };

    const pressSmallThing = (e: PointerAim): boolean => {
      screenToGround(e.clientX, e.clientY);
      const table = findBellOn(raycaster.ray, propsRef.current.furniture);
      if (table) {
        propsRef.current.soundEngine.cue("shopBell", { gain: 0.6 });
        propsRef.current.onRingBell(table.id);
        return true;
      }
      const lampZoneId = worldRef.current?.deskLamps.findOn(raycaster.ray);
      if (!lampZoneId || !propsRef.current.robotCallsRef.current.some(({ zoneId }) => zoneId === lampZoneId)) return false;
      propsRef.current.soundEngine.cue("lampOn");
      propsRef.current.onPressLamp(lampZoneId);
      return true;
    };

    const useFurniture = (target: PlacedFurniture, { clientX, clientY }: Pick<PointerAim, "clientX" | "clientY">): void => {
      if (SITTABLE_FURNITURE.has(target.kind) && localPosRef.current) {
        if (
          (target.kind === "meeting_table" || target.kind === "sofa") &&
          localPosRef.current.sittingOnId === target.id
        ) {
          propsRef.current.onInteractFurniture(target.id);
          return;
        }
        const hit = screenToGround(clientX, clientY);
        const clickLX = hit ? toLayoutX(hit.x) : target.x;
        const clickLY = hit ? toLayoutY(hit.z) : target.y;
        const occupied = new Set<number>();
        for (const av of propsRef.current.avatarStore.values()) {
          if (
            av.id !== propsRef.current.selfId &&
            av.sittingOnId === target.id &&
            av.seatSlot !== null &&
            av.seatSlot !== undefined
          ) {
            occupied.add(av.seatSlot);
          }
        }
        for (const { tableId, robots } of propsRef.current.meetingsRef.current) {
          for (const { place } of robots) if (tableId === target.id && place && place.seatSlot !== null) occupied.add(place.seatSlot);
        }
        const placement = pickAvailableSeatSlot(target, clickLX, clickLY, occupied);
        if (placement) {
          sitDown(target.id, placement.slot, placement.x, placement.y, placement.rotation);
          return;
        }
        if (target.kind === "meeting_table" || target.kind === "sofa") {
          propsRef.current.onInteractFurniture(target.id);
        }
        return;
      }
      operate(target);
    };

    const press = (e: PointerAim) => {
      propsRef.current.soundEngine.unlock();
      if (viewpoint.takesPress(e.button)) return;
      if (e.button === 1) {
        e.preventDefault();
        orbiting = true;
        orbitLastX = e.clientX;
        orbitLastY = e.clientY;
        capturePointer(e.pointerId);
        renderer.domElement.style.cursor = "grabbing";
        return;
      }
      if (!propsRef.current.buildMode && pressSmallThing(e)) return;
      if (e.button === 2) {
        if (propsRef.current.buildMode) {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          const activeLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
              ? frozenLayoutRef.current
              : propsRef.current.layout;
          if (target && canBuildAt(target.x, target.y, activeLayout)) {
            propsRef.current.onRemoveFurniture(target.id);
          }
          return;
        }
        const selfIdRmb = propsRef.current.selfId;
        const selfAvRmb = selfIdRmb ? propsRef.current.avatarStore.get(selfIdRmb) : null;
        const selfStunnedRmb = Boolean(
          selfAvRmb?.stunnedUntil &&
            Date.now() + (propsRef.current.serverClockOffsetMs ?? 0) < selfAvRmb.stunnedUntil,
        );
        if (selfStunnedRmb) return;

        const target = pickFurnitureAtPointer(e.clientX, e.clientY);
        if (!target) {
          const hit = screenToGround(e.clientX, e.clientY);
          if (hit) {
            const clickLX = toLayoutX(hit.x);
            const clickLY = toLayoutY(hit.z);
            const connectRect = propsRef.current.layout.newRoomDoor.rect;
            if (
              clickLX >= connectRect.x - 8 &&
              clickLX <= connectRect.x + connectRect.w + 8 &&
              clickLY >= connectRect.y - 8 &&
              clickLY <= connectRect.y + connectRect.h + 8
            ) {
              propsRef.current.onEnterConnectTile();
              return;
            }
            if (
              e.shiftKey &&
              localPosRef.current &&
              !selfAvRmb?.carriedFurnitureKind &&
              !selfAvRmb?.carriedAgentZoneId
            ) {
              if (
                isJanitorWithinReach(localPosRef.current) &&
                isJanitorWithinReach({ x: clickLX, y: clickLY })
              ) {
                propsRef.current.onPickupAgent?.(JANITOR_ID);
                return;
              }
              let pickedZoneId: string | null = null;
              let bestDist = 72;
              for (const zone of propsRef.current.layout.zones) {
                if ((zone.kind !== "main_desk" && zone.kind !== "cubicle") || !zone.agentSeat) {
                  continue;
                }
                const clickDist = Math.hypot(zone.agentSeat.x - clickLX, zone.agentSeat.y - clickLY);
                const selfDist = Math.hypot(
                  zone.agentSeat.x - localPosRef.current.x,
                  zone.agentSeat.y - localPosRef.current.y,
                );
                if (clickDist < bestDist && selfDist <= 125) {
                  bestDist = clickDist;
                  pickedZoneId = zone.id;
                }
              }
              if (pickedZoneId) {
                propsRef.current.onPickupAgent?.(pickedZoneId);
                return;
              }
            }
          }
          return;
        }
        if (
          e.shiftKey &&
          localPosRef.current &&
          !selfAvRmb?.carriedFurnitureKind &&
          !selfAvRmb?.carriedAgentZoneId &&
          Math.hypot(target.x - localPosRef.current.x, target.y - localPosRef.current.y) <= 120
        ) {
          propsRef.current.onPickupFurniture?.(target.id);
          return;
        }
        useFurniture(target, e);
        return;
      }
      if (e.button !== 0) return;

      if (propsRef.current.buildMode) {
        const activeLayout =
          (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
            ? frozenLayoutRef.current
            : propsRef.current.layout;
        if (propsRef.current.buildTool === "delete") {
          const target = pickFurnitureAtPointer(e.clientX, e.clientY);
          if (target && canBuildAt(target.x, target.y, activeLayout)) {
            propsRef.current.onRemoveFurniture(target.id);
          }
        } else {
          const anchor = ghostAnchorRef.current;
          const hit = anchor ? null : screenToGround(e.clientX, e.clientY);
          const worldX = anchor ? anchor.x : hit ? hit.x : null;
          const worldZ = anchor ? anchor.z : hit ? hit.z : null;
          if (worldX === null || worldZ === null) return;
          const lx = toLayoutX(worldX);
          const ly = toLayoutY(worldZ);
          if (
            !isPointWalkable(lx, ly, activeLayout, 8) ||
            !canBuildAt(lx, ly, activeLayout)
          ) {
            return;
          }
          propsRef.current.onPlaceFurniture(
            propsRef.current.buildTool,
            lx,
            ly,
            ghostRotationRef.current,
          );
        }
        return;
      }

      const selfIdLmb = propsRef.current.selfId;
      const selfAvLmb = selfIdLmb ? propsRef.current.avatarStore.get(selfIdLmb) : null;
      const selfStunnedLmb = Boolean(
        selfAvLmb?.stunnedUntil &&
          Date.now() + (propsRef.current.serverClockOffsetMs ?? 0) < selfAvLmb.stunnedUntil,
      );
      if (selfAvLmb?.carriedFurnitureKind && !selfStunnedLmb) {
        const ground = screenToGround(e.clientX, e.clientY);
        const janitor = propsRef.current.janitorRef?.current;
        const hit = (janitor && aimAtJanitor(raycaster.ray, janitor)) || ground;
        if (hit) {
          propsRef.current.onThrowFurniture?.(toLayoutX(hit.x), toLayoutY(hit.z));
          return;
        }
      }
      if (selfAvLmb?.carriedAgentZoneId && !selfStunnedLmb) {
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          propsRef.current.onThrowAgent?.(toLayoutX(hit.x), toLayoutY(hit.z));
          return;
        }
      }

      const handsWorld = getHandsWorld();
      if (handsWorld && !isAtMachine() && !selfAvLmb?.holdingMop && !selfStunnedLmb && things.hands.pressSight(handsWorld)) {
        tellWhereIAm();
        return;
      }

      const paint = selfStunnedLmb ? null : aimStroke(e, false);
      if (paint) {
        paint();
        capturePointer(e.pointerId);
        return;
      }

      if (selfAvLmb?.holdingMop && !selfStunnedLmb && localPosRef.current) {
        const ground = screenToGround(e.clientX, e.clientY);
        const selfPos = localPosRef.current;
        if (ground) {
          const glx = toLayoutX(ground.x);
          const gly = toLayoutY(ground.z);
          const d = Math.hypot(glx - selfPos.x, gly - selfPos.y);
          const maxReach = MOP_MAX_REACH_LAYOUT;
          const lx = d <= maxReach ? glx : selfPos.x + ((glx - selfPos.x) / d) * maxReach;
          const ly = d <= maxReach ? gly : selfPos.y + ((gly - selfPos.y) / d) * maxReach;
          if (d > 2) {
            selfPos.angle = Math.atan2(lx - selfPos.x, ly - selfPos.y);
          }
          activeMopScrubRef.current = {
            active: true,
            lastSentAt: performance.now(),
            worldX: toWorldX(lx),
            worldZ: toWorldZ(ly),
          };
          propsRef.current.soundEngine.unlock();
          propsRef.current.soundEngine.cue("mop");
          propsRef.current.onMopScrub?.(Math.round(lx), Math.round(ly), 11);
          capturePointer(e.pointerId);
          return;
        }
      }

      const pickStandAtPointer = (
        clientX: number,
        clientY: number,
      ): {
        readonly key: string;
        readonly hit: AgentStandHitData;
        readonly uv: THREE.Vector2 | null;
      } | null => {
        if (standMeshesRef.current.size === 0) return null;
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        let bestKey: string | null = null;
        let bestHit: AgentStandHitData | null = null;
        let bestUv: THREE.Vector2 | null = null;
        let bestDist = Infinity;
        for (const [key, entry] of standMeshesRef.current) {
          const hits = raycaster.intersectObjects([...entry.handle.hitMeshes], false);
          if (hits.length > 0 && hits[0]!.distance < bestDist) {
            const parsed = readStandHitFromObject(hits[0]!.object) ?? entry.hit;
            bestDist = hits[0]!.distance;
            bestKey = key;
            bestHit = parsed;
            const screenHits =
              parsed.kind === "media"
                ? raycaster.intersectObject(entry.handle.screenMesh, false)
                : [];
            bestUv = screenHits[0]?.uv ?? hits[0]!.uv ?? null;
          }
        }
        return bestKey && bestHit ? { key: bestKey, hit: bestHit, uv: bestUv } : null;
      };

      const pickedStand = pickStandAtPointer(e.clientX, e.clientY);
      if (pickedStand) {
        if (pickedStand.hit.kind === "media") {
          const entry = standMeshesRef.current.get(pickedStand.key);
          if (entry && pickedStand.uv) {
            const tile = entry.handle.pickMediaAtUv(pickedStand.uv.x, pickedStand.uv.y);
            if (tile && entry.mediaItems.length > 0) {
              propsRef.current.onOpenMediaLightbox?.(entry.mediaItems, tile.index);
              return;
            }
          }
          return;
        }
        if (pickedStand.hit.kind === "browser") {
          pageBoards.point(pickedStand.hit, pickedStand.uv);
          if (!pageBoards.open(pickedStand.hit)) return;
        }
        propsRef.current.onSelectStand?.(pickedStand.hit);
        return;
      }

      const activeWorldForBooth = worldRef.current;
      if (activeWorldForBooth && propsRef.current.onSelectVakhter) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const boothHits = raycaster.intersectObjects(
          [...activeWorldForBooth.vakhterBooth.hitMeshes],
          false,
        );
        if (boothHits.length > 0) {
          propsRef.current.onSelectVakhter();
          return;
        }
      }

      if (viewpoint.isHoldingMouse) {
        press(viewpoint.aimAhead(2, e));
        return;
      }
      dragMoved = false;
      if (viewpoint.isFirstPerson || viewpoint.isPeering) {
        orbiting = true;
        orbitLastX = e.clientX;
        orbitLastY = e.clientY;
        capturePointer(e.pointerId);
        return;
      }
      dragging = true;
      dragStartWorld = screenToGround(e.clientX, e.clientY);
      capturePointer(e.pointerId);
    };

    const onPointerDown = (e: PointerEvent) => press(viewpoint.aim(e));

    const onPointerMove = (event: PointerEvent) => {
      const e = viewpoint.aim(event);
      if (orbiting) {
        const mdx = e.clientX - orbitLastX;
        const mdy = e.clientY - orbitLastY;
        orbitLastX = e.clientX;
        orbitLastY = e.clientY;
        cameraYawRef.current -= mdx * 0.0065 * viewpoint.steadiness;
        cameraPitchRef.current = viewpoint.limitPitch(cameraPitchRef.current + mdy * 0.005 * viewpoint.steadiness);
        return;
      }
      if (propsRef.current.buildMode) {
        const activeLayout =
          (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
            ? frozenLayoutRef.current
            : propsRef.current.layout;
        if (propsRef.current.buildTool === "delete") {
          const hovered = pickFurnitureAtPointer(e.clientX, e.clientY);
          const allowed = hovered && canBuildAt(hovered.x, hovered.y, activeLayout);
          setDeleteHighlight(allowed ? hovered.id : null);
          return;
        }
        if (ghostRef.current) {
          const hit = screenToGround(e.clientX, e.clientY);
          if (hit) {
            if (e.shiftKey && ghostAnchorRef.current) {
              const anchor = ghostAnchorRef.current;
              const dx = hit.x - anchor.x;
              const dz = hit.z - anchor.z;
              if (Math.hypot(dx, dz) > 0.08) {
                ghostRotationRef.current = Math.atan2(dx, dz);
              }
              const alx = toLayoutX(anchor.x);
              const aly = toLayoutY(anchor.z);
              const shiftValid =
                isPointWalkable(alx, aly, activeLayout, 8) &&
                canBuildAt(alx, aly, activeLayout);
              const shiftBaseY = getFurnitureBaseY(alx, aly, getGroundWorld());
              ghostRef.current.visible = true;
              ghostRef.current.position.set(anchor.x, shiftBaseY, anchor.z);
              ghostRef.current.rotation.y = ghostRotationRef.current;
              ghostRef.current.updateMatrixWorld(true);
              setGhostTint(ghostRef.current, shiftValid);
              if (ghostCompassRef.current) {
                ghostCompassRef.current.visible = true;
              }
              return;
            }
            const lx = toLayoutX(hit.x);
            const ly = toLayoutY(hit.z);
            const walkable = isPointWalkable(lx, ly, activeLayout, 8);
            const allowed = canBuildAt(lx, ly, activeLayout);
            const valid = walkable && allowed;
            const ghostBaseY = getFurnitureBaseY(lx, ly, getGroundWorld());
            ghostRef.current.visible = true;
            if (ghostCompassRef.current) {
              ghostCompassRef.current.visible = true;
            }
            ghostAnchorRef.current = valid ? { x: hit.x, z: hit.z } : null;
            ghostRef.current.position.set(hit.x, ghostBaseY, hit.z);
            ghostRef.current.rotation.y = ghostRotationRef.current;
            ghostRef.current.updateMatrixWorld(true);
            setGhostTint(ghostRef.current, valid);
          }
        }
        return;
      }
      if (activeMopScrubRef.current.active) {
        if (localPosRef.current) {
          const ground = screenToGround(e.clientX, e.clientY);
          const selfPos = localPosRef.current;
          if (ground) {
            const glx = toLayoutX(ground.x);
            const gly = toLayoutY(ground.z);
            const d = Math.hypot(glx - selfPos.x, gly - selfPos.y);
            const maxReach = MOP_MAX_REACH_LAYOUT;
            const lx = d <= maxReach ? glx : selfPos.x + ((glx - selfPos.x) / d) * maxReach;
            const ly = d <= maxReach ? gly : selfPos.y + ((gly - selfPos.y) / d) * maxReach;
            if (d > 2) {
              selfPos.angle = Math.atan2(lx - selfPos.x, ly - selfPos.y);
            }
            activeMopScrubRef.current.worldX = toWorldX(lx);
            activeMopScrubRef.current.worldZ = toWorldZ(ly);
            const nowPerf = performance.now();
            if (nowPerf - activeMopScrubRef.current.lastSentAt >= 60) {
              activeMopScrubRef.current.lastSentAt = nowPerf;
              propsRef.current.soundEngine.cue("mop");
              propsRef.current.onMopScrub?.(Math.round(lx), Math.round(ly), 11);
            }
          }
        }
        return;
      }
      if (activeSprayStrokeRef.current) {
        continueStroke(activeSprayStrokeRef.current, e);
        return;
      }
      const selfIdAim = propsRef.current.selfId;
      const selfAvAim = selfIdAim ? propsRef.current.avatarStore.get(selfIdAim) : null;
      if ((selfAvAim?.carriedFurnitureKind || selfAvAim?.carriedAgentZoneId) && localPosRef.current) {
        let aimRing = throwAimRingRef.current;
        if (!aimRing) {
          aimRing = new THREE.Mesh(THROW_AIM_RING_GEO, THROW_AIM_RING_MAT);
          aimRing.rotation.x = -Math.PI / 2;
          aimRing.userData.sharedGeometry = true;
          aimRing.userData.sharedMaterial = true;
          scene.add(aimRing);
          throwAimRingRef.current = aimRing;
        }
        const hit = screenToGround(e.clientX, e.clientY);
        if (hit) {
          const lx = toLayoutX(hit.x);
          const ly = toLayoutY(hit.z);
          const adx = lx - localPosRef.current.x;
          const ady = ly - localPosRef.current.y;
          const adist = Math.hypot(adx, ady);
          const clampDist = Math.min(adist, 260);
          const tx = adist > 1 ? localPosRef.current.x + (adx / adist) * clampDist : lx;
          const ty = adist > 1 ? localPosRef.current.y + (ady / adist) * clampDist : ly;
          aimRing.position.set(toWorldX(tx), 0.04, toWorldZ(ty));
          aimRing.visible = true;
          aimRing.updateMatrixWorld();
        }
      } else if (throwAimRingRef.current) {
        throwAimRingRef.current.visible = false;
      }
      if (!dragging || !dragStartWorld) {
        if (standMeshesRef.current.size > 0) {
          const rect = renderer.domElement.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          let nextHoverKey: string | null = null;
          let nextMediaTileIdx: number | null = null;
          let pageUv: THREE.Vector2 | null = null;
          let bestDist = Infinity;
          for (const [key, entry] of standMeshesRef.current) {
            const hits = raycaster.intersectObjects([...entry.handle.hitMeshes], false);
            if (hits.length > 0 && hits[0]!.distance < bestDist) {
              bestDist = hits[0]!.distance;
              nextHoverKey = key;
              pageUv = entry.handle.kind === "browser" ? (hits[0]!.uv ?? null) : null;
              if (entry.handle.kind === "media") {
                const screenHits = raycaster.intersectObject(entry.handle.screenMesh, false);
                const uv = screenHits[0]?.uv ?? null;
                nextMediaTileIdx = uv ? (entry.handle.pickMediaAtUv(uv.x, uv.y)?.index ?? null) : null;
              } else {
                nextMediaTileIdx = null;
              }
            }
          }
          if (nextHoverKey !== hoveredStandKeyRef.current) {
            if (hoveredStandKeyRef.current) {
              standMeshesRef.current.get(hoveredStandKeyRef.current)?.handle.setHovered(false);
            }
            hoveredStandKeyRef.current = nextHoverKey;
            if (nextHoverKey) {
              standMeshesRef.current.get(nextHoverKey)?.handle.setHovered(true);
            }
          }
          if (!viewpoint.isHoldingMouse) pageBoards.point(pageUv && nextHoverKey ? standMeshesRef.current.get(nextHoverKey)!.hit : null, pageUv);
          if (nextHoverKey) {
            const hoveredEntry = standMeshesRef.current.get(nextHoverKey);
            if (hoveredEntry?.handle.kind === "media") {
              hoveredEntry.handle.setHoveredTile(nextMediaTileIdx);
              renderer.domElement.style.cursor =
                nextMediaTileIdx !== null
                  ? "pointer"
                  : hoveredEntry.handle.canScroll()
                    ? "ns-resize"
                    : "";
            } else {
              renderer.domElement.style.cursor = "pointer";
            }
          } else {
            renderer.domElement.style.cursor = "";
          }
        }
        return;
      }
      const curr = screenToGround(e.clientX, e.clientY);
      if (!curr) return;
      const dx = dragStartWorld.x - curr.x;
      const dz = dragStartWorld.z - curr.z;
      if (Math.hypot(dx, dz) > 0.08) {
        dragMoved = true;
        cameraFollowSelfRef.current = false;
        cameraTargetRef.current.x += dx;
        cameraTargetRef.current.z += dz;
        const maxX = propsRef.current.layout.width * WORLD_SCALE + 32;
        const maxZ = propsRef.current.layout.height * WORLD_SCALE + 32;
        cameraTargetRef.current.x = Math.max(-68, Math.min(maxX, cameraTargetRef.current.x));
        cameraTargetRef.current.z = Math.max(-36, Math.min(maxZ, cameraTargetRef.current.z));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (activeMopScrubRef.current.active) {
        activeMopScrubRef.current.active = false;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        return;
      }
      if (activeSprayStrokeRef.current) {
        finishStroke(activeSprayStrokeRef.current);
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        return;
      }
      if (orbiting) {
        orbiting = false;
        renderer.domElement.style.cursor = "";
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        return;
      }
      if (!dragging) return;
      dragging = false;
      dragStartWorld = null;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (dragMoved || propsRef.current.buildMode || viewpoint.isFirstPerson || findRide()) return;
      const hit = screenToGround(e.clientX, e.clientY);
      if (!hit || !localPosRef.current) return;
      const activeLayout =
        (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
          ? frozenLayoutRef.current
          : propsRef.current.layout;
      const lx = toLayoutX(hit.x);
      const ly = toLayoutY(hit.z);
      if (!isPointWalkable(lx, ly, activeLayout, 10)) return;
      const prevX = toWorldX(localPosRef.current.x);
      const prevZ = toWorldZ(localPosRef.current.y);
      const resolved = resolveCircleCollisions(
        lx,
        ly,
        PLAYER_COLLISION_RADIUS,
        collidersRef.current.all,
        riseOf(standingOf({ x: lx, y: ly, floor: floorBeneath({ x: lx, y: ly }) })),
      );
      const finalPos = keepInWorld(resolved.x, resolved.y, activeLayout, 8);

      const wasSitting = Boolean(localPosRef.current.sittingOnId);
      spawnTeleportFx(prevX, prevZ, 0xa78bfa);
      localPosRef.current.floor = floorBeneath(finalPos);
      localPosRef.current.x = finalPos.x;
      localPosRef.current.y = finalPos.y;
      localPosRef.current.vx = 0;
      localPosRef.current.vy = 0;
      localPosRef.current.sittingOnId = null;
      localPosRef.current.seatRotation = null;
      propsRef.current.soundEngine.unlock();
      if (wasSitting) {
        propsRef.current.soundEngine.cue("stand");
      }
      propsRef.current.soundEngine.cue("teleport");
      spawnTeleportFx(toWorldX(finalPos.x), toWorldZ(finalPos.y), 0x38bdf8);

      cameraFollowSelfRef.current = true;
      tellMove();
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (propsRef.current.buildMode && propsRef.current.buildTool !== "delete" && !e.ctrlKey) {
        const step = Math.PI / 12;
        ghostRotationRef.current += (e.deltaY > 0 ? 1 : -1) * step;
        if (ghostRef.current) {
          ghostRef.current.rotation.y = ghostRotationRef.current;
          ghostRef.current.updateMatrixWorld(true);
          const activeLayout =
            (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) &&
            frozenLayoutRef.current
              ? frozenLayoutRef.current
              : propsRef.current.layout;
          const glx = toLayoutX(ghostRef.current.position.x);
          const gly = toLayoutY(ghostRef.current.position.z);
          const valid =
            isPointWalkable(glx, gly, activeLayout, 8) &&
            canBuildAt(glx, gly, activeLayout);
          setGhostTint(ghostRef.current, valid);
        }
        return;
      }
      if (!propsRef.current.buildMode && standMeshesRef.current.size > 0) {
        const rect = cachedCanvasRect;
        const { clientX, clientY } = viewpoint.isHoldingMouse ? viewpoint.aimAhead(0, e) : e;
        pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        for (const entry of standMeshesRef.current.values()) {
          if (entry.handle.kind !== "media") continue;
          const hits = raycaster.intersectObjects([...entry.handle.hitMeshes], false);
          if (hits.length > 0) {
            entry.handle.scrollBy(e.deltaY);
            return;
          }
        }
      }
      viewpoint.zoomBy(e.deltaY);
      if (viewpoint.isFirstPerson) cameraFollowSelfRef.current = true;
    };

    aimFurnitureRef.current = () => {
      const ahead = viewpoint.aimAhead(2, { shiftKey: false });
      if (!viewpoint.isFirstPerson) return null;
      const item = AROUND_CROSSHAIR.map((lift) => furnitureUnder(ahead.clientX, ahead.clientY + lift * cachedCanvasRect.height, viewpoint.arm)).find((each) => each !== null);
      if (!item || item.id === localPosRef.current?.sittingOnId) return null;
      const label = hintToUse(item, canBuildAt(item.x, item.y, propsRef.current.layout));
      return label && { label, press: () => useFurniture(item, ahead) };
    };
    aimPaintRef.current = () => aimStroke(viewpoint.aimAhead(0, { shiftKey: false }), true);
    const liftKey = (e: Event) => {
      if (activeSprayStrokeRef.current?.isByKey && (!(e instanceof KeyboardEvent) || e.code === "KeyE")) finishStroke(activeSprayStrokeRef.current);
    };
    window.addEventListener("keyup", liftKey);
    window.addEventListener("blur", liftKey);

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("auxclick", onAuxClick);
    renderer.domElement.addEventListener("dblclick", onDoubleClick);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    let viewW = Math.max(1, container.clientWidth);
    let viewH = Math.max(1, container.clientHeight);
    const syncCameraViewport = () => {
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
    };
    syncCameraViewport();
    const resizeObserver = new ResizeObserver(() => {
      viewW = Math.max(1, container.clientWidth);
      viewH = Math.max(1, container.clientHeight);
      syncCameraViewport();
      renderer.setSize(viewW, viewH);
      atmosphere.resize(viewW, viewH);
      refreshCanvasRect();
    });
    resizeObserver.observe(container);

    const projVec = new THREE.Vector3();
    const projectLabel = (el: HTMLDivElement, wx: number, wy: number, wz: number) => {
      projVec.set(wx, wy, wz).project(camera);
      let state = labelStateMapRef.current.get(el);
      if (!state) {
        state = { visible: true, x: -9999, y: -9999 };
        labelStateMapRef.current.set(el, state);
      }
      const inView =
        projVec.z <= 1 &&
        projVec.x >= -1.12 &&
        projVec.x <= 1.12 &&
        projVec.y >= -1.12 &&
        projVec.y <= 1.12;
      if (!inView) {
        if (state.visible) {
          state.visible = false;
          el.style.display = "none";
        }
        return;
      }
      if (!state.visible) {
        state.visible = true;
        el.style.display = "";
      }
      const sx = Math.round((projVec.x * 0.5 + 0.5) * viewW);
      const sy = Math.round((-projVec.y * 0.5 + 0.5) * viewH);
      if (Math.abs(sx - state.x) >= 1 || Math.abs(sy - state.y) >= 1) {
        state.x = sx;
        state.y = sy;
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
      }
    };

    let areAltLabelsFollowing = false;
    const projectAltLabel = (el: HTMLDivElement, wx: number, wy: number, wz: number) => {
      if (areAltLabelsFollowing) projectLabel(el, wx, wy, wz);
    };

    const listeningAgents = new Map<string, { x: number; z: number }>();
    const listeningPlayers = new Map<string, { x: number; z: number }>();
    const circles = new Circles();
    const speakerTargets = new Map<string, { x: number; z: number }>();
    const pulseByFurnitureId = new Map<string, number>();

    const skyDay = new THREE.Color(0x5ebbff);
    const skyRain = new THREE.Color(0x7c858d);
    const skyDusk = new THREE.Color(0x2a3960);
    const skyNight = new THREE.Color(0x0c162c);
    const sunDay = new THREE.Color(0xfff9ea);
    const sunRain = new THREE.Color(0xc2d2e4);
    const sunDusk = new THREE.Color(0xffd09c);
    const sunMoon = new THREE.Color(0x99bef0);
    const hemiSkyDay = new THREE.Color(0xf6f9ff);
    const hemiSkyRain = new THREE.Color(0xb4babf);
    const hemiSkyNight = new THREE.Color(0x1a2c4e);
    const hemiGroundDay = new THREE.Color(0xaba492);
    const hemiGroundNight = new THREE.Color(0x080f1c);
    const tmpColor = new THREE.Color();

    let frameId = 0;
    let prevTime = performance.now();
    const shadowSync = createShadowSyncState();
    let lastVakhterOffline: boolean | null = null;

    const { isSoftwareGpu } = atmosphere;
    let qualityTier: ShadowQualityTier = isSoftwareGpu ? 2 : 0;
    if (isSoftwareGpu) {
      const swDpr = Math.min(window.devicePixelRatio || 1, 0.8);
      renderer.setPixelRatio(swDpr);
      renderer.setSize(viewW, viewH);
      atmosphere.resize(viewW, viewH);
      sun.shadow.mapSize.set(getShadowMapSizeForTier(2), getShadowMapSizeForTier(2));
    }
    const qualityGovernor = new QualityGovernor(qualityTier);
    let frameIndex = 0;

    const qualityDprCap = (tier: ShadowQualityTier): number =>
      tier === 0 ? 2 : tier === 1 ? 1.25 : 0.85;

    let behindBlur = false;
    const syncPixelRatio = () => {
      const nextDpr =
        Math.min(window.devicePixelRatio || 1, qualityDprCap(qualityTier)) * (behindBlur ? BLURRED_RESOLUTION : 1);
      if (Math.abs(renderer.getPixelRatio() - nextDpr) <= 0.02) return;
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(viewW, viewH);
      atmosphere.resize(viewW, viewH);
    };

    const applyQualityTier = (nextTier: ShadowQualityTier) => {
      if (nextTier === qualityTier) return;
      qualityTier = nextTier;
      atmosphere.setQualityTier(qualityTier);
      syncPixelRatio();
      const nextShadowSize = getShadowMapSizeForTier(qualityTier);
      if (
        sun.shadow.mapSize.width !== nextShadowSize ||
        sun.shadow.mapSize.height !== nextShadowSize
      ) {
        sun.shadow.mapSize.set(nextShadowSize, nextShadowSize);
        if (sun.shadow.map) {
          if (sun.shadow.map.depthTexture) {
            sun.shadow.map.depthTexture.dispose();
            sun.shadow.map.depthTexture = null;
          }
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
        if (sun.shadow.mapPass) {
          sun.shadow.mapPass.dispose();
          sun.shadow.mapPass = null;
        }
        invalidateShadowSyncState(shadowSync);
        renderer.shadowMap.needsUpdate = true;
      }
    };

    const playStep = ({ position }: THREE.Object3D, floorY?: number, gain?: number): void =>
      propsRef.current.soundEngine.playStep(position, gate.isAway ? "stone" : exteriorRef.current!.getGround(position.x, position.z, floorY), gain);
    const poseWalkAloud = (...pose: Parameters<typeof poseWalk>): void => {
      if (poseWalk(...pose)) playStep(pose[0].mesh, undefined, ROBOT_STEP_GAIN);
    };
    let lastRustleAt = 0;
    let thingHintAt = 0;
    let townClock: TownClock | null = null;
    let thingHintAnchor: ThingHint["at"] | null = null;
    let noticedThing: string | null = null;

    const sampleFloorY = (x: number, z: number): number => sampleGroundUnderRamps(getGroundWorld(), x, z) + (exteriorRef.current?.open.footingAt(x, z) ?? 0);
    const getWalkerFloorY = ({ position }: THREE.Object3D): number => sampleFloorY(position.x, position.z);

    let roadVehicles: readonly RoadVehicle[] = [];

    const collectNearbyChairs = (): PlacedObject<"ergo-chair">[] => {
      const world = worldRef.current;
      const self = localPosRef.current;
      if (!world || !self) return [];
      const x = toWorldX(self.x);
      const z = toWorldZ(self.y);
      return world.agentRigs
        .filter(({ worldX, worldZ }) => Math.hypot(worldX - x, worldZ - z) < CHAIR_COLLISION_RANGE)
        .map(getRigChair);
    };
    const collectPeople = (): Bystander[] => {
      const { avatarStore, selfId, janitorRef } = propsRef.current;
      const people: Bystander[] = [];
      for (const [id, { root, currentYaw }] of playerRigsRef.current) {
        const other = avatarStore.get(id);
        const isSeated = id === selfId ? localPosRef.current?.sittingOnId : other?.sittingOnId || other?.perch;
        if (!isSeated) people.push({ id, at: root.position, yaw: currentYaw });
      }
      if (janitorRef?.current && !janitorRef.current.knockout && janitorRigRef.current) {
        const { root, currentYaw } = janitorRigRef.current.rig;
        people.push({ id: null, at: root.position, yaw: currentYaw });
      }
      for (const agent of departingAgentsRef.current) {
        if (agent.exitedRoom && agent.boarding.phase === "walking") people.push({ id: null, at: agent.mesh.position, yaw: agent.yaw });
      }
      for (const agent of arrivingAgentsRef.current) {
        if (!agent.enteredRoom && agent.boarding.phase === "walking") people.push({ id: null, at: agent.mesh.position, yaw: agent.yaw });
      }
      return people;
    };

    const stepAside = (x: number, z: number): THREE.Vector3 => {
      const [asideX, asideZ] = motoringRef.current?.motors.asideAt(x, z) ?? [0, 0];
      return SCRATCH_ASIDE.set(asideX, 0, asideZ);
    };

    const createRoadVisibilityCheck = () => {
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const vehicle = new THREE.Sphere(new THREE.Vector3(), BUS.halfLength + 1);
      return (x: number, z: number): boolean => {
        vehicle.center.set(x, 0, z);
        if (!frustum.intersectsSphere(vehicle)) return false;
        return -vehicle.center.applyMatrix4(camera.matrixWorldInverse).z - vehicle.radius < fog.far;
      };
    };

    const stepTraffic = (epochSec: number, walkers: readonly WalkPoint[], dt: number) => {
      const place = exteriorRef.current;
      if (!place) return [];
      const people = walkers.map(({ x, z }) => ({ x, z, yaw: 0, speed: 0, halfLength: PLAYER_COLLISION_RADIUS * WORLD_SCALE }));
      const hired = stepVehicles(place, people, dt);
      const pos = localPosRef.current;
      const listener = pos ? { x: toWorldX(pos.x), z: toWorldZ(pos.y) } : cameraTargetRef.current;
      place.updateCars(epochSec, listener, { people, vehicles: [...hired, ...(motoringRef.current?.motors.poses ?? [])], things: things.stage.colliders.all, parked: motoringRef.current?.motors.parked ?? NO_COLLIDERS });
      const seated = [...propsRef.current.avatarStore.values()].flatMap(({ id, sittingOnId }) => (id === propsRef.current.selfId ? pos?.sittingOnId : sittingOnId) ?? []);
      place.balloon.step(epochSec, seated);
      const { cabs } = place.flow;
      const turned = cabs.step(pos?.sittingOnId ?? null, seated, viewpoint.isInsideHead ? viewpoint.sight : null);
      if (viewpoint.isInsideHead) cameraYawRef.current += turned;
      for (const order of cabs.takeOrders()) propsRef.current.send({ type: "order_cab", order });
      roadVehicles = [...place.traffic, ...hired];
      return hired;
    };

    const stepMotors = (epochSec: number, bodies: readonly Collider[], dt: number): void => {
      const [motoring, place] = [motoringRef.current, exteriorRef.current];
      if (!motoring || !place) return;
      const { selfId, layout, avatarStore } = propsRef.current;
      if (motorHomesRef.current?.place !== place) motorHomesRef.current = { place, homes: motoring.parkAt(place) };
      const seat = localPosRef.current?.sittingOnId ?? null;
      const ground = getGroundWorld();
      const knocks = motoring.step(
        {
          now: epochSec * 1000,
          dt,
          selfId,
          seat,
          seated: [...avatarStore.values()].flatMap(({ id, sittingOnId }) => (id === selfId ? seat : sittingOnId) ?? []),
          layout,
          place,
          areas: new ThingAreas(layout, place),
          homes: motorHomesRef.current.homes,
          gate: place.plan.rental.gate,
          things: things.store,
          dark: 1 - smoothAtmoRef.current.day,
          rain: smoothAtmoRef.current.rain,
          benches: propsRef.current.benchStore,
          heightAt: (x, z) => sampleGroundHeight(ground, x, z),
          solidsNear: (x, y) => [...collidersRef.current.around(x, y), ...place.open.water, ...things.stage.colliders.around(x, y), ...bodies],
        },
        { yaw: cameraYawRef, pitch: cameraPitchRef, zoom: zoomRef },
        viewpoint,
      );
      for (const { at: [x, z], strength } of knocks) spawnInteractionBurst(x, 0.5, z, Math.ceil(strength * 2), SPARKS);
    };

    const settleOnSeat = (dt: number): Pick<TownSeat, "moved" | "rose"> => {
      const [ride, balloon] = [findRide(), exteriorRef.current?.balloon];
      if (ride?.carrier.isOver(ride.id)) getOff(ride.carrier.lastStop(ride.id));
      const renewed = ride && ride.carrier === balloon && balloon.restamp(ride.id);
      if (renewed) takeSeat(renewed, balloon);
      const pos = localPosRef.current;
      const seat = pos?.sittingOnId ? findTownSeat(pos.sittingOnId) : null;
      if (!pos || !seat) return UNMOVED;
      const [x, z] = slideOnto({ x: toWorldX(pos.x), z: toWorldZ(pos.y) }, seat, dt);
      [pos.x, pos.y] = [toLayoutX(x), toLayoutY(z)];
      return seat;
    };

    const rideRoof = (dt: number): Pick<TownSeat, "moved" | "rose"> => {
      const [pos, place, air] = [localPosRef.current, exteriorRef.current, skateparkAirRef.current];
      if (!pos || !place) return UNMOVED;
      const [x, z] = [toWorldX(pos.x), toWorldZ(pos.y)];
      const carried = roofWalk.carry(place.flow.roofs, sampleFloorY(x, z) + air.airY, air.airVy <= 0 && air.airY <= air.prevSurfaceY + 0.02, dt);
      if (!carried) return UNMOVED;
      Object.assign(pos, keepInWorld(toLayoutX(carried.at[0]), toLayoutY(carried.at[1]), propsRef.current.layout, EDGE_MARGIN));
      pos.angle += carried.turned;
      return { moved: carried.moved, rose: 0 };
    };

    const settleOnRoof = (): void => {
      const [pos, place] = [localPosRef.current, exteriorRef.current];
      if (!pos || !place) return;
      const { roofs } = place.flow;
      const isOnFeet = !pos.sittingOnId && !isFlungRef.current && pos.floor === GROUND_FLOOR;
      const at: Spot = [toWorldX(pos.x), toWorldZ(pos.y)];
      const feet = sampleFloorY(...at) + skateparkAirRef.current.airY;
      const free = isOnFeet ? roofs.keepOut(at, feet, roofWalk.vehicle) : at;
      if (free !== at) [pos.x, pos.y] = [toLayoutX(free[0]), toLayoutY(free[1])];
      const [keptX, keptZ] = roofWalk.settle(isOnFeet ? roofs.under(free, feet, roofWalk.vehicle) : null);
      pos.vx += keptX / WORLD_SCALE;
      pos.vy += keptZ / WORLD_SCALE;
    };

    const stepVehicles = (
      exterior: Neighbourhood,
      walkersOnRoad: readonly MovingPose[],
      dt: number,
    ): readonly HiredVehicle[] => {
      const rides = vehicleRidesRef.current;
      const pendingRides = new Set(
        [
          ...departingAgentsRef.current.filter((agent) => agent.boarding.phase !== "seated"),
          ...arrivingAgentsRef.current.filter(
            ({ boarding }) => boarding.phase === "seated" || boarding.phase === "hoppingOut",
          ),
        ].map((agent) => agent.ride),
      );
      const { pickupRoad } = exterior;
      const traffic = [
        ...exterior.traffic,
        ...walkersOnRoad.map((walker) => ({ ...walker, sharesPickupLane: true })),
      ];
      stepVehicleRides(
        rides,
        {
          road: pickupRoad,
          traffic,
          hasPendingPassengers: (ride) => pendingRides.has(ride),
          findEntryZ: () => findHiddenEntryZ(pickupRoad, createRoadVisibilityCheck()),
        },
        dt,
      );
      const vehicles: HiredVehicle[] = [];
      for (const ride of rides) {
        if (ride.phase === "gone") {
          removeVehicle(ride);
          continue;
        }
        if (ride.phase === "queued") continue;
        let seats = vehicleSeatsByRideRef.current.get(ride);
        if (!seats) {
          seats = new THREE.Group();
          vehicleSeatsByRideRef.current.set(ride, seats);
          scene.add(seats);
        }
        const vehicle = describeRide(ride, pickupRoad);
        moveSeats(seats, vehicle);
        vehicles.push(vehicle);
      }
      vehicleRidesRef.current = rides.filter((ride) => ride.phase !== "gone");
      exterior.flow.hire(vehicles);
      return vehicles;
    };

    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      const { isCoveringWorld } = props.boardStore;
      if (isCoveringWorld && now - prevTime < COVERED_STEP_MS) return;
      const rawFrameMs = now - prevTime;
      const dt = Math.min(rawFrameMs / 1000, 0.05);
      prevTime = now;
      const t = now * 0.001;
      if (rawFrameMs > 5000) clearRides();
      frameIndex += 1;
      areAltLabelsFollowing = performance.now() < altLabelsFollowUntilRef.current;
      pendingAvatarSyncRef.current?.();
      pendingAvatarSyncRef.current = null;
      if (rawFrameMs > LONGEST_GAP * 1000) for (const { root, targetX, targetZ } of playerRigsRef.current.values()) root.position.set(targetX, root.position.y, targetZ);

      if (isSettled && !document.hidden && !isCoveringWorld) {
        qualityGovernor.observe(rawFrameMs);
        applyQualityTier(qualityGovernor.tier);
      }

      if (behindBlur !== propsRef.current.behindBlur) {
        behindBlur = propsRef.current.behindBlur;
        syncPixelRatio();
      }

      const epochSec = readClock();
      const wSeed = propsRef.current.weatherSeed ?? 1;
      const mode = propsRef.current.atmosphereMode ?? "auto";
      const bearing = worldStage.eggs?.bearing ?? UPRIGHT;
      const hour = ((mode === "auto" ? (epochSec % DAY_SECONDS) / DAY_SECONDS : HOURS[mode]) + bearing.hours) % 1;
      const cyclePhase = hour * Math.PI * 2;
      let targetDay = daylightAt(hour);
      const duskNorm = Math.max(0, 1 - Math.abs(targetDay - 0.48) / 0.26);
      let targetDusk = duskNorm * duskNorm * (3 - 2 * duskNorm);
      const cloudWave = Math.sin(epochSec / 55 + (wSeed % 31)) * 0.5 + 0.5;
      let targetCloud = 0.2 + cloudWave * 0.48;

      if (mode === "day") {
        targetDay = 1;
        targetDusk = 0;
        targetCloud = 0.34;
      } else if (mode === "dusk") {
        targetDay = 0.46;
        targetDusk = 1;
        targetCloud = 0.42;
      } else if (mode === "night") {
        targetDay = 0;
        targetDusk = 0;
        targetCloud = 0.15;
      }

      const { rain: targetRain, wet, rainbow } = weatherAt(epochSec, wSeed);
      if (targetRain > 0) {
        targetCloud = Math.max(targetCloud, 0.72 + targetRain * 0.2);
      }

      const blend = Math.min(1, dt * 0.9);
      const atmo = smoothAtmoRef.current;
      atmo.day += (targetDay - atmo.day) * blend;
      atmo.dusk += (targetDusk - atmo.dusk) * blend;
      atmo.rain += (targetRain - atmo.rain) * blend;
      atmo.cloud += (targetCloud - atmo.cloud) * blend;

      const dayFactor = atmo.day;
      const nightFactor = 1 - dayFactor;
      const duskFactor = atmo.dusk;
      const rainFactor = gate.isAway ? 0 : atmo.rain;
      const cloudFactor = atmo.cloud;
      const overcast = THREE.MathUtils.smoothstep(rainFactor, 0.2, 0.7);

      tmpColor
        .copy(skyNight)
        .lerp(skyDay, dayFactor)
        .lerp(skyDusk, duskFactor * 0.65)
        .lerp(skyRain, overcast * (0.18 + 0.72 * dayFactor));
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(tmpColor);
      }
      fog.color.copy(tmpColor);
      fog.near = 72 - rainFactor * 26;
      fog.far = 185 - rainFactor * 55;

      sun.color
        .copy(sunMoon)
        .lerp(sunDay, dayFactor)
        .lerp(sunDusk, duskFactor * 0.82)
        .lerp(sunRain, rainFactor * (0.2 + 0.38 * dayFactor));
      const moonStrength = nightFactor * nightFactor * 0.72;
      const sunBase = 2.95 * Math.pow(dayFactor, 0.85) * (1 - overcast * 0.95) + duskFactor * 0.55;
      sun.intensity = Math.max(moonStrength, sunBase);

      hemi.color
        .copy(hemiSkyNight)
        .lerp(hemiSkyDay, dayFactor)
        .lerp(hemiSkyRain, overcast * (0.15 + 0.65 * dayFactor));
      hemi.groundColor.copy(hemiGroundNight).lerp(hemiGroundDay, dayFactor);
      hemi.intensity = 0.16 + dayFactor * 0.54 * (1 + overcast * 0.1);
      rim.intensity = 0.18 + dayFactor * 0.24 + duskFactor * 0.18 + nightFactor * 0.22;
      scene.environmentIntensity = 0.16 + dayFactor * 0.44 * (1 - overcast * 0.2) + duskFactor * 0.08;

      const targetSunAz = mode === "auto" ? cyclePhase + SUN_AZIMUTH.day : SUN_AZIMUTH[mode];
      const targetSunEl =
        mode === "dusk"
          ? 12
          : mode === "night"
            ? 20
            : mode === "day"
              ? 24
              : 11 + dayFactor * 14 + nightFactor * 8;
      const sunBlend = Math.min(1, dt * 1.15);
      const sSun = smoothSunRef.current;
      sSun.az = lerpAngle(sSun.az, targetSunAz, sunBlend);
      sSun.el += (targetSunEl - sSun.el) * sunBlend;

      atmosphere.apply({
        dayFactor,
        nightFactor,
        duskFactor,
        rainFactor,
      });

      const around = exteriorRef.current;
      if (around) {
        const { x, y, z } = cameraTargetRef.current;
        const shopRoom = around.coverAt(x, z, y);
        rainfall.fall({
          rain: rainFactor,
          plenty: qualityGovernor.headroom,
          seconds: epochSec % DAY_SECONDS,
          dt,
          center: cameraTargetRef.current,
          eyeDistance: camera.position.distanceTo(cameraTargetRef.current),
          canopies: around.open.canopies,
          isCovered: (px, py, pz) => around.office.isIndoor(px, pz, WALL_EAVES) || (shopRoom !== null && inQuad(shopRoom, px, pz)) || things.effects.isSheltered(px, py, pz),
        });
      }

      const {
        layout,
        avatarStore,
        soundEngine,
        selfId,
        activeZoneId,
        isSelfTyping,
        isSelfTalking,
        furniture,
      } = propsRef.current;

      const pos = localPosRef.current;
      const onFoot = collectPeople();
      const pedestrians = onFoot.flatMap(({ id, at }) => (id === selfId ? [] : [at]));
      const company = [...onFoot, ...worldStage.staff()];
      const [selfLevel, selfRise] = pos ? [levelOfSelf(), riseOf(standingOf(pos))] : [0, 0];
      const chairs = placeSolids(collectNearbyChairs(), MODEL_SOLIDS);
      const peopleAt = (level: number, rise: number) => (pos ? elbowsAround({ id: selfId, at: { x: toWorldX(pos.x), y: level, z: toWorldZ(pos.y) } }, company, rise) : []);
      const movingColliders = [
        ...peopleAt(selfLevel, selfRise),
        ...chairs,
        ...gate.colliders,
        ...((pos && gate.living?.colliders.around(pos.x, pos.y)) ?? []),
        ...((pos && exteriorRef.current?.trafficNear(toWorldX(pos.x), toWorldZ(pos.y), selfRise + skateparkAirRef.current.airY, roofWalk.vehicle)) ?? []),
        ...((pos && motoringRef.current?.motors.collidersNear(toWorldX(pos.x), toWorldZ(pos.y))) ?? []),
      ];
      const isRiding = selfId !== null && things.bearers.isRiding(selfId);
      const openBoard = propsRef.current.openBoard !== null && whiteboards.has(propsRef.current.openBoard) ? propsRef.current.openBoard : null;
      const skating = selfId === null ? null : things.hands.skatingOf(selfId);
      const alongside = selfId === null ? null : things.hands.pushedBy(selfId);
      let selfMoving = false;
      let skated: (MapPoint & { readonly pushed: Pushed }) | null = null;
      if (pos && selfId && !pos.sittingOnId) {
        let dx = 0;
        let dy = 0;
        const keys = keysRef.current;
        if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
        if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;

        const selfAv = avatarStore.get(selfId);
        const serverNowMove = Date.now() + (propsRef.current.serverClockOffsetMs ?? 0);
        const localStunned =
          performance.now() < crashStunUntilRef.current ||
          Boolean(selfAv?.stunnedUntil && serverNowMove < selfAv.stunnedUntil);
        const airState = skateparkAirRef.current;
        const inAir = airState.airY > airState.prevSurfaceY + 0.14;
        const standing = standingOf(pos);
        const elevation = selfRise + airState.airY;
        const drift = exteriorRef.current?.floors.driftOf(standing, epochSec) ?? NO_DRIFT;
        const impact =
          !localStunned && elevation < CLEARS_CAR_AT && !roofWalk.vehicle
            ? findImpact(roadVehicles, { x: toWorldX(pos.x), z: toWorldZ(pos.y) }, dt)
            : null;
        if (impact) {
          const { person, thing } = partAfterHit(impact);
          const push = isRiding ? person : impact;
          const fallsForward = push.vx * Math.sin(pos.angle) + push.vz * Math.cos(pos.angle) > 0;
          propsRef.current.onHitByCar(fallsForward);
          things.hands.lose(getHandsWorld()!, thing);
          flingSelf(push, fallsForward);
          propsRef.current.soundEngine.cue("bonk");
          spawnInteractionBurst(toWorldX(pos.x), 1.1, toWorldZ(pos.y), 14, [0xfde047, 0xfbbf24, 0xffffff]);
          worldStage.eggs?.fell("Look both ways next time");
        }
        if (localStunned && !isFlungRef.current) things.hands.lose(getHandsWorld()!, slip(pos.vx * WORLD_SCALE, pos.vy * WORLD_SCALE));
        const isFlung = isFlungRef.current;
        if (localStunned || isFlung) {
          dx = 0;
          dy = 0;
          const share = isFlung ? (inAir || impact ? 1 : getSlideShare(Math.hypot(pos.vx, pos.vy) * WORLD_SCALE, dt)) : 0;
          pos.vx *= share;
          pos.vy *= share;
        }
        const thickness = exteriorRef.current?.open.thicknessAt(toWorldX(pos.x), toWorldZ(pos.y)) ?? 0;
        const maxSpeed =
          (isRiding ? (skating ? PUSHED_SPEED : FULL_SPEED) / WORLD_SCALE : selfAv?.heldDrink ? 390 : 340) * viewpoint.pace * bearing.pace * (roofWalk.vehicle ? ROOF_PACE : 1) * (1 - thickness * SHRUB_DRAG);
        if (thickness > 0.2 && Math.hypot(pos.vx, pos.vy) > 40 && now - lastRustleAt > RUSTLE_EVERY_MS) {
          lastRustleAt = now;
          propsRef.current.soundEngine.cue("leaves", { at: { x: toWorldX(pos.x), z: toWorldZ(pos.y) }, gain: thickness });
          spawnInteractionBurst(toWorldX(pos.x), 0.35, toWorldZ(pos.y), 2, SHRUB_LEAVES);
        }
        let targetVx = 0;
        let targetVy = 0;
        if (dx !== 0 || dy !== 0) {
          const yaw = cameraYawRef.current;
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          const camDirX = dx * cosY + dy * sinY;
          const camDirY = dy * cosY - dx * sinY;
          const len = Math.hypot(camDirX, camDirY);
          targetVx = (camDirX / len) * maxSpeed;
          targetVy = (camDirY / len) * maxSpeed;
        }

        const moveLayout =
          (dissolvingRoomsRef.current.length > 0 || dissolvingCubiclesRef.current.length > 0) && frozenLayoutRef.current
            ? frozenLayoutRef.current
            : layout;
        const { x: prevX, y: prevY } = pos;
        const obstaclesTo = (to: { readonly x: number; readonly y: number }) => [
          ...collidersRef.current.along(pos, to),
          ...things.stage.colliders.along(pos, to),
          ...movingColliders,
        ];
        if (isRiding && !localStunned && !isFlung) {
          const heading = targetVx === 0 && targetVy === 0 ? null : Math.atan2(targetVx, targetVy);
          if (skating) {
            const obstacles = obstaclesTo({ x: prevX + pos.vx * dt, y: prevY + pos.vy * dt });
            const pushed = skating.ride(pos, heading, maxSpeed * WORLD_SCALE, airState, dt, {
              move: (from, to, above) => movePlayer(from, to, obstacles, moveLayout, selfRise + above),
              groundAt: (x, y, above) => {
                const park = isPointInsideBuilding(x, y, layout, 0) ? FLAT : sampleSkateparkSurface(x, y, layout);
                return { ...park, surfaceY: Math.max(park.surfaceY, sampleColliderSupportY(x, y, PLAYER_COLLISION_RADIUS, collidersRef.current.around(x, y), selfRise + above, selfRise) - selfRise) };
              },
            });
            skated = { x: pos.x - pushed.x, y: pos.y - pushed.y, pushed };
            [pos.x, pos.y] = [prevX, prevY];
          } else {
            const rolling = { angle: pos.angle, speed: Math.hypot(pos.vx, pos.vy) * WORLD_SCALE };
            const { angle, speed } = pedal(rolling, heading, maxSpeed * WORLD_SCALE, dt);
            pos.angle = angle;
            pos.vx = (Math.sin(angle) * speed) / WORLD_SCALE;
            pos.vy = (Math.cos(angle) * speed) / WORLD_SCALE;
          }
        } else {
        const accel = isFlung ? 0 : Math.min(1, dt * (inAir && !roofWalk.vehicle ? 5.5 : 15));
        pos.vx += (targetVx - pos.vx) * accel;
        pos.vy += (targetVy - pos.vy) * accel;
        }

        const currentSpeed = Math.hypot(pos.vx, pos.vy);
        if (currentSpeed > (isRiding && !isFlung ? 0 : 6) || skating?.isUp || drift.x !== 0 || drift.z !== 0) {
          const carried = { x: (drift.x / WORLD_SCALE) * dt, y: (drift.z / WORLD_SCALE) * dt };
          const intended = skated ? { x: skated.x + carried.x, y: skated.y + carried.y } : { x: prevX + pos.vx * dt + carried.x, y: prevY + pos.vy * dt + carried.y };
          const heading = currentSpeed > 6 ? Math.atan2(pos.vx, pos.vy) : pos.angle;
          const moved = skated
            ? { x: intended.x + skated.pushed.x, y: intended.y + skated.pushed.y, hitWall: skated.pushed.hitWall, angle: pos.angle }
            : isRiding
              ? rollBicycle(pos, intended, pos.angle, obstaclesTo(intended), moveLayout, elevation)
              : { ...(alongside ? walkWith(alongside, pos, intended, heading, obstaclesTo(intended), moveLayout, elevation) : movePlayer(pos, intended, obstaclesTo(intended), moveLayout, elevation)), angle: heading };
          const finalPos = { ...moved, ...walkTo(moved) };
          const pushX = finalPos.x - intended.x;
          const pushY = finalPos.y - intended.y;
          const pushLen = Math.hypot(pushX, pushY);
          const headOnRatio =
            pushLen > 1.8 && currentSpeed > 1
              ? (-pushX * pos.vx - pushY * pos.vy) / (pushLen * currentSpeed)
              : 0;
          if (
            isRiding &&
            !isFlung &&
            currentSpeed > CYCLIST_CRASH_SPEED &&
            (finalPos.hitWall || (pushLen > 2.2 && headOnRatio > 0.56))
          ) {
            Object.assign(pos, walkTo({ x: prevX - (pos.vx / currentSpeed) * 6, y: prevY - (pos.vy / currentSpeed) * 6 }));
            propsRef.current.onCrash();
            if (isRiding) {
              const { person, thing } = flyOverTheBar(pos.angle, currentSpeed * WORLD_SCALE);
              things.hands.lose(getHandsWorld()!, thing);
              flingSelf(person, true);
            } else {
              fallsForwardRef.current = false;
              crashStunUntilRef.current = performance.now() + 2200;
            pos.vx = 0;
            pos.vy = 0;
            keysRef.current.clear();
            }
            propsRef.current.soundEngine.cue("bonk");
            spawnInteractionBurst(
              toWorldX(pos.x),
              1.1,
              toWorldZ(pos.y),
              10,
              [0xfde047, 0xfbbf24, 0xffffff],
            );
          } else {
            pos.x = finalPos.x;
            pos.y = finalPos.y;
            pos.floor = finalPos.floor;
            if (isFlung) {
              pos.vx = (finalPos.x - prevX) / dt;
              pos.vy = (finalPos.y - prevY) / dt;
            } else {
              pos.angle = finalPos.angle;
            }
            if (Math.abs(pos.vx) >= Math.abs(pos.vy)) {
              pos.facing = pos.vx > 0 ? "right" : "left";
            } else {
              pos.facing = pos.vy > 0 ? "down" : "up";
            }
            selfMoving = !isFlung && currentSpeed > 6;

            if (performance.now() - toldRef.current.at >= TELLS_EVERY_MS) tellWhereIAm();
          }
        } else {
          pos.vx = 0;
          pos.vy = 0;
          if (isFlung && !inAir) {
            isFlungRef.current = false;
            tellWhereIAm();
          }
          const pushed = things.tugging.pullIn(resolveCircleCollisions(pos.x, pos.y, STANDING_RADIUS,[...things.stage.colliders.around(pos.x, pos.y), ...movingColliders], elevation), selfId, dt);
          if (!openBoard && Math.hypot(pushed.x - pos.x, pushed.y - pos.y) > 0.5) {
            const { x, y } = movePlayer(pos, pushed, [...collidersRef.current.all, ...things.stage.colliders.all, ...movingColliders], layout, elevation);
            Object.assign(pos, walkTo({ x, y }));
            tellWhereIAm();
          }
        }
        const aside = stepAside(toWorldX(pos.x), toWorldZ(pos.y)).clampLength(0, dt * LEAPS_ASIDE);
        if (aside.lengthSq() > 0 && isAtStreetLevel(selfLevel)) {
          Object.assign(pos, walkTo(movePlayer(pos, { x: pos.x + aside.x / WORLD_SCALE, y: pos.y + aside.z / WORLD_SCALE }, [...collidersRef.current.all, ...things.stage.colliders.all, ...peopleAt(selfLevel, selfRise), ...chairs], layout, elevation)));
          tellMove();
        }
        if (openBoard && !selfMoving && !isFlung) {
          const others = pedestrians.map(({ x, z }) => ({ x: toLayoutX(x), y: toLayoutY(z) }));
          const step = stepAlongBoard(pos, whiteboards.placeFor(openBoard, selfId!), others, BOARD_STRIDE * dt);
          if (step) {
            Object.assign(pos, walkTo(movePlayer(pos, step, collidersRef.current.all, layout, 0)));
            if (performance.now() - toldRef.current.at >= TELLS_EVERY_MS) tellWhereIAm();
          }
          pos.angle = whiteboards.facing(openBoard)!;
        }
        if (viewpoint.isFirstPerson && !isFlung && !isRiding) pos.angle = cameraYawRef.current + Math.PI;
        if (localStunned) {
          const body = makeRoomForBody(pos, [...collidersRef.current.all, ...things.stage.colliders.all, ...movingColliders], layout, elevation, dt);
          Object.assign(pos, body, walkTo(body));
        }
      }

      if (pos?.sittingOnId && isRiding) things.hands.putDown(getHandsWorld()!);
      const selfSitting = Boolean(pos?.sittingOnId);
      const selfSmoking = smokingLocalRef.current.active;
      const targetZoomMult =
        selfSitting && selfSmoking
          ? 0.64
          : selfSitting
            ? 0.72
            : selfSmoking
              ? 0.76
              : 1.0;
      zoomMultRef.current += (targetZoomMult - zoomMultRef.current) * Math.min(1, dt * 4.2);

      settleOnRoof();
      const walkers = pos && !pos.sittingOnId && !roofWalk.vehicle ? [...pedestrians, { x: toWorldX(pos.x), z: toWorldZ(pos.y) }] : pedestrians;
      stepMotors(epochSec, [...peopleAt(0, 0), ...chairs], dt);
      const hired = stepTraffic(epochSec, walkers, dt);
      const { moved: [carriedX, carriedZ], rose: carriedUp } = pos?.sittingOnId ? settleOnSeat(dt) : rideRoof(dt);
      tellAboutRide();

      if (pos && cameraFollowSelfRef.current) {
        cameraTargetRef.current.x += carriedX;
        cameraTargetRef.current.y += carriedUp;
        cameraTargetRef.current.z += carriedZ;
        const targetWX = toWorldX(pos.x);
        const targetWZ = toWorldZ(pos.y);
        const catchUp = viewpoint.isInsideHead ? 1 : Math.min(1, dt * 8);
        cameraTargetRef.current.x += (targetWX - cameraTargetRef.current.x) * catchUp;
        cameraTargetRef.current.z += (targetWZ - cameraTargetRef.current.z) * catchUp;
        const level = (pos.sittingOnId ? findTownSeat(pos.sittingOnId)?.floor : (roofWalk.height ?? (exteriorRef.current && levelOfSelf()))) ?? 0;
        const risen = level < BELOW_STREET ? level : Math.max(0, level);
        cameraTargetRef.current.y += (risen - cameraTargetRef.current.y) * catchUp;
      }

      const isPeeringNow = viewpoint.aimFocus(cameraTargetRef.current);
      const zScale = isPeeringNow ? PEERING_HAZE : zoomRef.current * zoomMultRef.current;
      const haze = Math.max(1, zScale, (cameraTargetRef.current.y / BALLOON_TOP) * PEERING_HAZE);
      fog.near = BASE_CAM_DIST * haze + 6;
      fog.far = fog.near + 72 - rainFactor * 24;
      if (activeSprayStrokeRef.current?.isByKey) continueStroke(activeSprayStrokeRef.current, viewpoint.aimAhead(0, { shiftKey: false }));
      viewpoint.update({
        focus: cameraTargetRef.current,
        head: (selfId && playerRigsRef.current.get(selfId)?.headPivot) || null,
        ridingBody: (selfId && things.bearers.isRiding(selfId) && playerRigsRef.current.get(selfId)?.root) || null,
        distance: BASE_CAM_DIST * zScale * (motoringRef.current?.chase.stretch ?? 1),
        buildings: gate.isAway ? [] : exteriorRef.current?.open.buildings ?? [],
        solids: gate.living?.colliders ?? collidersRef.current,
        space: gate.living?.spaceAt(cameraTargetRef.current) ?? null,
        vault: exteriorRef.current?.vaultOver(cameraTargetRef.current) ?? null,
        floorAt: (x, z, below) => sampleFloorUnder(getGroundWorld(), x, below, z, epochSec),
        room: exteriorRef.current?.shelterAt(cameraTargetRef.current.x, cameraTargetRef.current.z, cameraTargetRef.current.y) ?? null,
        leastPitchAt: (focus, yaw) => exteriorRef.current?.leastPitchAt(focus, yaw) ?? ANY_PITCH,
        rose: carriedUp,
        eye: motoringRef.current?.eyeIn(pos?.sittingOnId ?? null) ?? null,
        widens: motoringRef.current?.chase.widens ?? 0,
        dt,
      });
      const baseCam = SCRATCH_CAM.copy(viewpoint.position);
      const baseLook = SCRATCH_CAM_LOOK.copy(viewpoint.look);
      const focusedStand = propsRef.current.focusedStand;
      const focusedEntry = focusedStand
        ? standMeshesRef.current.get(`${focusedStand.zoneId}:${focusedStand.kind}`) ?? null
        : null;
      if (focusedEntry?.placement.kind === "browser") {
        pageBoards.viewOf(focusedEntry.placement, camera, ORBIT_FOV, standCamTargetPosRef.current, standCamTargetLookRef.current);
      } else if (focusedEntry) {
        standCamTargetPosRef.current.set(
          focusedEntry.placement.cameraPos.x,
          focusedEntry.placement.cameraPos.y,
          focusedEntry.placement.cameraPos.z,
        );
        standCamTargetLookRef.current.set(
          focusedEntry.placement.lookAt.x,
          focusedEntry.placement.lookAt.y,
          focusedEntry.placement.lookAt.z,
        );
      }
      if (openBoard) {
        const { position, look } = whiteboards.viewOf(openBoard, camera, ORBIT_FOV);
        standCamTargetPosRef.current.copy(position);
        standCamTargetLookRef.current.copy(look);
      }
      const targetBlend = focusedEntry || openBoard ? 1 : 0;
      standCamBlendRef.current +=
        (targetBlend - standCamBlendRef.current) * Math.min(1, dt * 7.5);
      if (Math.abs(standCamBlendRef.current - targetBlend) < 0.001) {
        standCamBlendRef.current = targetBlend;
      }
      const standBlend = standCamBlendRef.current;
      if (standBlend > 0.0005) {
        const smoothB = standBlend * standBlend * (3 - 2 * standBlend);
        camera.position.copy(baseCam).lerp(standCamTargetPosRef.current, smoothB);
        camera.lookAt(baseLook.lerp(standCamTargetLookRef.current, smoothB));
        viewpoint.applyLens(camera, 1 - smoothB);
      } else {
        camera.position.copy(baseCam);
        camera.lookAt(baseLook);
        viewpoint.applyLens(camera, 1);
      }
      camera.updateMatrixWorld();
      cameraView.update(camera);

      const world = worldRef.current;
      const camX = cameraTargetRef.current.x;
      const camZ = cameraTargetRef.current.z;
      let shadowCasterMoved = false;
      const isInShadowBounds = (wx: number, wz: number): boolean =>
        Math.abs(wx - camX) <= SHADOW_BOUND + 2 && Math.abs(wz - camZ) <= SHADOW_BOUND + 2;
      listeningAgents.clear();
      listeningPlayers.clear();
      speakerTargets.clear();
      lampVolume.darken();

      const shouldUpdateAudio = now - lastAudioUpdateRef.current >= 100;
      if (shouldUpdateAudio) {
        lastAudioUpdateRef.current = now;
      }

      let closestWorkstation: WalkPoint | null = null;
      let isSheltered = false;
      const stepWorld = () => {
        if (world) {
          world.setWeather(nightFactor, rainFactor, cloudFactor, t);
          const ext = exteriorRef.current;
          const clampedNight = Math.max(0, Math.min(1, nightFactor));
          const warmBoost = Math.max(clampedNight, rainFactor * 0.45);
          const vakhterState = propsRef.current.vakhter;
          if (vakhterState) {
            const booth = world.vakhterBooth;
            const vakhterOffline = vakhterState.phase === "offline";
            if (lastVakhterOffline !== vakhterOffline) {
              lastVakhterOffline = vakhterOffline;
              if (isInShadowBounds(booth.worldX, booth.worldZ)) {
                shadowCasterMoved = true;
              }
            }
            booth.update(vakhterState, t);
            vakhter.step(booth, vakhterState, [...playerRigsRef.current.values()].map(({ root }) => root.position), t, dt);
            for (const lamp of booth.lights(vakhterState, t)) lampVolume.shine(lamp);
          }

          const hallInt = warmBoost * warmBoost * 2.4;
          if (hallInt > 0.04) {
            lampVolume.shine({ x: world.hallLightPos.x, y: world.hallLightPos.y, z: world.hallLightPos.z, color: 0xffe7c2, reach: 22, decay: 1.5, strength: hallInt });
          }
          const roomInt = warmBoost * warmBoost * 3.2;
          if (roomInt > 0.04) {
            for (let i = 0; i < world.roomLightSpecs.length; i += 1) {
              const spec = world.roomLightSpecs[i]!;
              if (!spec.offline) {
                lampVolume.shine({ x: spec.x, y: spec.y, z: spec.z, color: 0xffd296, reach: 19, decay: 1.15, strength: roomInt });
              }
            }
          }
          const selfWX = pos ? toWorldX(pos.x) : camX;
          const selfWZ = pos ? toWorldZ(pos.y) : camZ;
        for (const lamp of gate.living?.lamps ?? ext?.lampsNear(selfWX, selfWZ, selfLevel, dayFactor * (1 - 0.45 * rainFactor)) ?? []) {
          lampVolume.shine(lamp);
        }
          if (isInCabin()) lampVolume.shine({ x: selfWX, y: CABIN_LAMP.height, z: selfWZ, color: CABIN_LAMP.color, reach: CABIN_LAMP.reach, decay: 1.3, strength: CABIN_LAMP.strength * warmBoost });
          ext?.open.shops.runCinemas(epochSec, { x: selfWX, y: selfLevel, z: selfWZ }, soundEngine);
          const playerAt = (machine: string) => (pos?.sittingOnId === machine ? selfId : [...avatarStore.values()].find(({ id, sittingOnId }) => id !== selfId && sittingOnId === machine)?.id ?? null);
          if (!pos?.sittingOnId) {
            props.arcadeStore.leave();
            viewpoint.lookAway();
            if (selfId && avatarStore.get(selfId)) barber.finish(lookOfSelf());
          }
          const prize = ext?.open.shops.runMachines(props.arcadeStore, playerAt, { x: selfWX, y: selfLevel, z: selfWZ }, dt, soundEngine);
          if (prize) things.hands.receive(prize, getHandsWorld()!);
          barber.watch(avatarStore.values(), findTownSeat, ({ x, z }, color) => {
            spawnInteractionBurst(x, 1.45, z, 7, [color]);
            soundEngine.at({ x, z }, HEARD_FROM.scissors).play(snipHair);
          });
          for (const { isTram, x, z } of ext?.flow.takeBells() ?? []) {
            if (isTram) soundEngine.at({ x, z }, HEARD_FROM.tram).play(TRAM_BELL);
            else soundEngine.at({ x, z }, HEARD_FROM.horn).play(HONK);
          }
          if (hired.some((cab) => isInShadowBounds(cab.x, cab.z))) {
            shadowCasterMoved = true;
          }
          soundEngine.listenFrom({ x: selfWX, y: selfLevel, z: selfWZ, yaw: cameraYawRef.current });
          isSheltered = isInCabin();

          for (const speaker of avatarStore.values()) {
            const isSelf = speaker.id === selfId;
            const speakingNow = isSelf
              ? isSelfTyping || isSelfTalking || Boolean(speaker.holdingPtt)
              : Boolean(speaker.typing || speaker.holdingPtt);
            if (!speakingNow) continue;
            const sx = isSelf && pos ? toWorldX(pos.x) : toWorldX(speaker.x);
            const sz = isSelf && pos ? toWorldZ(pos.y) : toWorldZ(speaker.y);
            if (speaker.holdingPtt || (isSelf && isSelfTalking)) zaplatka.hear(sx, sz);
            const spZone = isSelf ? activeZoneId : speaker.activeZoneId;

            const agentTarget = spZone ? world.agentRigByZoneId.get(spZone) ?? null : null;
            let nearestOther: { id: string; x: number; z: number; dist: number } | null = null;
            for (const other of avatarStore.values()) {
              if (other.id === speaker.id) continue;
              const ox = other.id === selfId && pos ? toWorldX(pos.x) : toWorldX(other.x);
              const oz = other.id === selfId && pos ? toWorldZ(pos.y) : toWorldZ(other.y);
              const d = Math.hypot(ox - sx, oz - sz);
              if (d < 5.5 && (!nearestOther || d < nearestOther.dist)) {
                nearestOther = { id: other.id, x: ox, z: oz, dist: d };
              }
            }

            if (agentTarget && (!nearestOther || nearestOther.dist > 2.2)) {
              speakerTargets.set(speaker.id, { x: agentTarget.worldX, z: agentTarget.worldZ });
              listeningAgents.set(agentTarget.zoneId, { x: sx, z: sz });
            } else if (nearestOther) {
              speakerTargets.set(speaker.id, { x: nearestOther.x, z: nearestOther.z });
              listeningPlayers.set(nearestOther.id, { x: sx, z: sz });
            }
          }

          world.newRoomSpinner.rotation.y = t * 1.5;
          world.newRoomSpinner.position.y = 1.45 + Math.sin(t * 2.8) * 0.14;
          world.newRoomSpinner.updateMatrixWorld();

          world.highlightDesk(activeZoneId, { x: selfWX, z: selfWZ }, t);

          let closestWorkingAgentDist = Infinity;
          const robotCalls = propsRef.current.robotCallsRef.current;
          world.deskLamps.light(new Set(robotCalls.map(({ zoneId }) => zoneId)));
          const carriedAgentZones = new Set<string>();
          for (const av of avatarStore.values()) {
            if (av.carriedAgentZoneId) carriedAgentZones.add(av.carriedAgentZoneId);
          }
          for (const thrown of activeAgentThrowsRef.current) {
            carriedAgentZones.add(thrown.zoneId);
          }
          for (const rig of world.agentRigs) {
            if (rig.offline) {
              continue;
            }
            const displaced =
              carriedAgentZones.has(rig.zoneId) ||
              arrivingZoneIdsRef.current.has(rig.zoneId) ||
              Boolean(robotVisitsRef.current?.isAway(rig.zoneId));
            if (displaced && rig.root.visible) rig.worker?.sitDown();
            rig.root.visible = !displaced;
            if (displaced) {
              world.updateRigChair(rig);
              continue;
            }
            const isWorking =
              rig.status === "running" || rig.status === "starting" || rig.status === "preparing";
            const isFailed = rig.status === "failed";
            const isWaiting = rig.status === "waiting" || rig.status === "queued";
            const callsFor = robotCalls.find(({ zoneId }) => zoneId === rig.zoneId);
            const caller = callsFor && playerRigsRef.current.get(callsFor.personId)?.root.position;
            const speakerPos = listeningAgents.get(rig.zoneId) ?? caller ?? robotVisitsRef.current?.goalOf(rig.zoneId) ?? null;

            let isTypingWithinEarshot = false;
            if (isWorking && !speakerPos) {
              const dist = Math.hypot(rig.worldX - selfWX, rig.worldZ - selfWZ);
              if (dist < closestWorkingAgentDist) {
                closestWorkingAgentDist = dist;
                closestWorkstation = { x: rig.deskWorldX, z: rig.deskWorldZ };
              }
              isTypingWithinEarshot = dist < SOUNDS.key.reach;
            }

            const isShown = Boolean(speakerPos) || cameraView.seesActorAt(rig.worldX, rig.worldZ);
            if (!isShown && !isTypingWithinEarshot) {
              continue;
            }

            const { worker } = rig;
            if (worker) {
              const activity = callsFor
                ? "calling"
                : speakerPos
                  ? "listening"
                  : isWorking
                    ? "typing"
                    : isWaiting
                      ? "waiting"
                      : isFailed
                        ? "failed"
                        : "resting";
              const speakerYaw = speakerPos
                ? Math.atan2(speakerPos.x - rig.worldX, speakerPos.z - rig.worldZ) - rig.baseRotY
                : 0;
              const strokesBefore = worker.strokeCount;
              worker.step(dt, activity, speakerYaw);
              if (activity === "typing" && worker.strokeCount !== strokesBefore) {
                soundEngine.cue(DESK_KEY_SOUNDS[worker.lastKey], { at: { x: rig.deskWorldX, z: rig.deskWorldZ } });
              }
              if (!isShown) continue;
              world.updateRigChair(rig);
              if (worker.isShifting && isInShadowBounds(rig.worldX, rig.worldZ)) shadowCasterMoved = true;
            }

            if (rig.brandEmblem) {
              rig.brandEmblem.rotation.y = t * (isWorking ? 5.4 : isFailed ? 7.5 : 0.9);
            }

            if (isFailed && !speakerPos) {
              for (const mat of rig.monitorMaterials) {
                mat.emissive.setHex(0xff4444);
                mat.emissiveIntensity = 0.65 + Math.abs(Math.sin(t * 16)) * 0.75;
              }
              if (now - rig.lastErrorSmokeAt > 240) {
                rig.lastErrorSmokeAt = now;
                spawnErrorSmoke(rig.deskWorldX, rig.deskWorldZ);
                if (now >= nextErrorSoundAtRef.current) {
                  nextErrorSoundAtRef.current = now + 3500 + Math.random() * 3000;
                  soundEngine.cue("error", { at: { x: rig.deskWorldX, z: rig.deskWorldZ } });
                }
              }
            } else if (isWorking && !speakerPos) {
              for (const mat of rig.monitorMaterials) {
                mat.emissiveIntensity = 1.05 + nightFactor * 1.55 + Math.sin(t * 18) * 0.24;
              }
              if (now - rig.lastErrorSmokeAt > 360) {
                rig.lastErrorSmokeAt = now;
                spawnWorkSpark(rig.deskWorldX, rig.deskWorldZ, rig.brand);
              }
              if (worker?.hasSlammed) {
                for (let i = 0; i < 6; i += 1) spawnWorkSpark(rig.deskWorldX, rig.deskWorldZ, rig.brand);
              }
            } else if (!speakerPos) {
              const glow = isWaiting ? 0.8 + nightFactor * 1.2 : 0.72 + nightFactor * 1.15;
              for (const mat of rig.monitorMaterials) {
                mat.emissiveIntensity = glow;
              }
            }
            renderGraph.pose(rig.root);
          }
          world.flushDynamicInstances();

          for (const anchor of world.labels) {
            const el = worldLabelElsRef.current.get(anchor.id);
            if (el) {
              const project = anchor.kind === "room" || anchor.kind === "subagent" ? projectAltLabel : projectLabel;
              project(el, anchor.x, anchor.y, anchor.z);
            }
          }
        }
      };
      stepWorld();

      const stepAvatars = () => {
        const standers: Stander[] = [];
        const serverNow = Date.now() + (propsRef.current.serverClockOffsetMs ?? 0);
        for (const avatar of avatarStore.values()) {
          const rig = playerRigsRef.current.get(avatar.id);
          if (!rig) continue;
          const isSelf = avatar.id === selfId;
          const lastSeatId = isSelf && pos ? pos.sittingOnId : avatar.sittingOnId;
          const sittingId = lastSeatId && carrierOf(lastSeatId)?.isOver(lastSeatId) ? null : lastSeatId;
          const seatRot = isSelf && pos ? pos.seatRotation : avatar.seatRotation;
        const townSeat = sittingId ? findTownSeat(sittingId) : null;
        const isCarried = sittingId !== null && carrierOf(sittingId) !== null;
        const seat = sittingId ? findSeat(sittingId) : null;
          const shouting = isSelf
            ? isSelfTyping || isSelfTalking || Boolean(avatar.holdingPtt)
            : Boolean(avatar.typing || avatar.holdingPtt);
        const isRider = things.bearers.isRiding(avatar.id);
        const speakTarget = (!isRider && speakerTargets.get(avatar.id)) || null;
          const listenerTarget = listeningPlayers.get(avatar.id) ?? null;
          rig.gesturing.step(avatarStore.gestureOf(avatar.id), serverNow);
          rig.person.isWaving = rig.gesturing.isGreeting;
          const { partnerId } = rig.gesturing;
          const partner = partnerId === null || things.bearers.isRiding(partnerId) ? null : (playerRigsRef.current.get(partnerId) ?? null);
          const isWithin = isSelf && viewpoint.isInsideHead;
          const attending = isWithin ? null : circles.attendingOf(avatar.id);
          rig.person.partner = (partner ?? (attending && playerRigsRef.current.get(attending.to)))?.person ?? null;
          rig.person.isMeetingHands = partner !== null && partner.freeSides.length > 0 && rig.gesturing.isMeetingHands;
          const isSettled = sittingId !== null || rig.standing.isLow;
          const atBoard = isSelf ? openBoard : avatar.atBoard;
          const boardFacing = atBoard === null ? null : whiteboards.facing(atBoard);
          const prevYaw = rig.currentYaw;
          const prevBodyY = rig.bodyPivot.position.y;

          const roofs = exteriorRef.current?.flow.roofs;
          const ridden = isSelf ? roofWalk.vehicle : ((avatar.perch && roofs?.find(avatar.perch)) ?? null);
          const spot = isSelf && pos ? SCRATCH_SPOT.set(toWorldX(pos.x), 0, toWorldZ(pos.y)) : SCRATCH_SPOT.set(rig.targetX, 0, rig.targetZ).add(stepAside(rig.targetX, rig.targetZ));
          if (ridden) {
            rig.lastX += ridden.moved[0];
            rig.lastZ += ridden.moved[1];
          }
          if (ridden && !isSelf) {
            [spot.x, spot.z] = roofs!.placeOf(avatar.perch!, ridden);
            [rig.root.position.x, rig.root.position.z] = slideOnto(rig.root.position, { x: spot.x, z: spot.z, moved: ridden.moved }, dt);
          }
          if (partner && !isSettled) rig.gesturing.stepInto(spot, partner.targetX, partner.targetZ, rig.freeSides.length > 0, partner.freeSides.length > 0);
          rig.petting.step(zaplatka.isPettedBy(avatar.id) && !isSettled && !rig.standing.isActive && rig.freeSides.length > 0, dt);
          if (rig.petting.isActive) rig.petting.stepUp(spot, zaplatka.fur);
          exteriorRef.current?.cellarParty.stepUp(avatar.id, spot);
          rig.cradling.step(zaplatka.moodWith(avatar.id), dt);
          zaplatka.notice(avatar.id, spot);
          if (rig.cradling.isActive) rig.cradling.stepUp(spot, zaplatka.bed);
          const faced = partner && !isSettled ? partner.root : rig.petting.isActive || (rig.cradling.isActive && rig.cradling.lifted === 0) ? zaplatka.root : null;
          const attentiveStand = Boolean(listenerTarget && seat && !townSeat);
          const { x: seatX, z: seatZ, yaw: seatYaw } = townSeat ?? { x: spot.x, z: spot.z, yaw: seatRot ?? rig.currentYaw };
          const chair = seat && seat.height !== null ? { floor: seat.floor, height: seat.height, posture: seat.posture, x: seatX, z: seatZ, yaw: seatYaw } : null;
          if (townSeat && isCarried) {
            rig.seating.ride(townSeat);
            [rig.root.position.x, rig.root.position.z] = isSelf && pos ? [spot.x, spot.z] : slideOnto(rig.root.position, townSeat, dt);
          } else if (!rig.seating.move(rig.root.position, spot, chair, attentiveStand || seat?.height === 0, rig.currentYaw, rig.bearer, dt)) {
            const catchUp = isSelf && pos ? 1 : Math.min(1, dt * 12);
            rig.root.position.x += (spot.x - rig.root.position.x) * catchUp;
            rig.root.position.z += (spot.z - rig.root.position.z) * catchUp;
          }

          const rigLayoutX = isSelf && pos ? pos.x : toLayoutX(rig.root.position.x);
          const rigLayoutY = isSelf && pos ? pos.y : toLayoutY(rig.root.position.z);
          const insideBuildingNow = Boolean(sittingId || isPointInsideBuilding(rigLayoutX, rigLayoutY, layout, 0));
          const skateSurf =
            !insideBuildingNow
              ? sampleSkateparkSurface(rigLayoutX, rigLayoutY, layout)
              : null;
          const elevation = avatar.perch && !ridden ? 0 : avatar.elev;
          const footY = isSelf ? skateparkAirRef.current.airY : elevation;
          const standing = isSelf && pos ? standingOf(pos) : { x: rig.targetX, z: rig.targetZ, floor: avatar.floor };
          const rise = riseOf(standing);
          const walkerFloorY = getWalkerFloorY(rig.root);
          const roofY = ridden ? (roofs!.under([rig.root.position.x, rig.root.position.z], walkerFloorY + footY, ridden)?.height ?? walkerFloorY) - walkerFloorY : 0;
          const furnSupportY = sittingId
            ? 0
            : Math.max(
                roofY,
                sampleColliderSupportY(rigLayoutX, rigLayoutY, PLAYER_COLLISION_RADIUS, collidersRef.current.around(rigLayoutX, rigLayoutY), rise + footY, rise) - rise,
              );
          if (rig.riddenId !== (ridden?.id ?? null) && footY <= furnSupportY + 0.02) {
            rig.riddenId = ridden?.id ?? null;
            if (ridden?.crew && ridden.asset in FLEET) soundEngine.at(rig.root.position, HEARD_FROM.horn).play(HONK);
          }
          let rampExtraY = Math.max(skateSurf ? skateSurf.surfaceY : 0, furnSupportY);
          let rampSlopePitch = 0;
          if (isSelf && pos) {
            const air = skateparkAirRef.current;
            const groundSurfY = Math.max(skateSurf ? skateSurf.surfaceY : 0, furnSupportY);
            const speedLayout = Math.hypot(pos.vx, pos.vy);
            const speedRatio = Math.min(1.35, speedLayout / 440);
            if (!skated && (air.airY > groundSurfY + 0.02 || air.airVy > 0)) {
              air.airVy -= 20.5 * bearing.gravity * dt;
              air.airY += air.airVy * dt;
              if (air.airY <= groundSurfY) {
                air.airY = groundSurfY;
                air.airVy = 0;
              }
            } else if (!skated) {
              const droppedFromRamp =
                air.prevSurfaceY > 0.35 && groundSurfY < air.prevSurfaceY - 0.18;
              const hitVertLip =
                Boolean(skateSurf?.isLip) &&
                groundSurfY > 0.85 &&
                speedRatio > 0.45 &&
                air.prevSurfaceY <= groundSurfY;
              if ((droppedFromRamp || hitVertLip) && speedRatio > 0.35) {
                const factor = Math.max(air.prevLaunchFactor, skateSurf?.launchSpeedFactor ?? 1.2);
                air.airY = Math.max(air.prevSurfaceY, groundSurfY);
                air.airVy = Math.min(12.2, Math.max(4.4, speedRatio * factor * 4.76));
                propsRef.current.soundEngine.cue(isRider ? "trick" : "jump");
              } else {
                air.airY = groundSurfY;
                air.airVy = 0;
              }
            }
            if (skateSurf?.isRail && speedLayout > 90) {
              const nowMs = performance.now();
              if (nowMs - air.lastRailSparkAt > 55) {
                air.lastRailSparkAt = nowMs;
                spawnInteractionBurst(
                  rig.root.position.x,
                  -0.28 + groundSurfY + 0.08,
                  rig.root.position.z,
                  3,
                  [0xfbbf24, 0x38bdf8, 0xfef08a],
                );
              }
            }
            air.prevSurfaceY = groundSurfY;
            air.prevWasLip = Boolean(skateSurf?.isLip);
            air.prevLaunchFactor = skateSurf?.launchSpeedFactor ?? 0;
            rampExtraY = air.airY;
          } else if (!sittingId && elevation > rampExtraY) {
            rampExtraY = elevation;
          }
          if (skateSurf && rampExtraY <= skateSurf.surfaceY + 0.08 && (skateSurf.slopeWorldX !== 0 || skateSurf.slopeWorldZ !== 0)) {
            const forwardX = Math.sin(rig.currentYaw);
            const forwardZ = Math.cos(rig.currentYaw);
            const alongSlope = skateSurf.slopeWorldX * forwardX + skateSurf.slopeWorldZ * forwardZ;
            const steepest = isRider ? Math.PI / 2 : 0.55;
            rampSlopePitch = -Math.max(-steepest, Math.min(steepest, Math.atan(alongSlope)));
          }
        const footing = standing.floor === GROUND_FLOOR ? (exteriorRef.current?.open.footingAt(rig.root.position.x, rig.root.position.z) ?? 0) : 0;
        const floorY = rig.seating.floor ?? (isSelf ? sampleFloorOf(getGroundWorld(), standing, epochSec) : sampleFloorUnderway(getGroundWorld(), rig.root.position, standing, rig.floorY, epochSec)) + footing;
        const aboveFloor = rig.seating.floor === null ? rampExtraY : 0;
        const wasAboveFloor = rig.root.position.y - rig.floorY;
        const settling = Math.min(1, dt * 18);
        rig.floorY += townSeat?.rose ?? 0;
        rig.floorY = THREE.MathUtils.clamp(rig.floorY + (floorY - rig.floorY) * settling, floorY - FLOOR_LAG, floorY + FLOOR_LAG);
          if (isSelf && (rampExtraY > 0.01 || skateparkAirRef.current.airVy > 0)) {
            rig.root.position.y = floorY + aboveFloor;
          } else {
            rig.root.position.y = rig.floorY + wasAboveFloor + (aboveFloor - wasAboveFloor) * settling;
          }
          const isWading = footing < 0 && rig.root.position.y < WATER_Y;
          if (isWading && !rig.isWading) things.effects.plunge(rig.root.position.clone().setY(WATER_Y));
          rig.isWading = isWading;

          const mvx = rig.root.position.x - rig.lastX;
          const mvz = rig.root.position.z - rig.lastZ;
          const speedDist = Math.hypot(mvx, mvz);
          const moving = !rig.seating.isDown && (rig.seating.isWalking || (isSelf ? selfMoving : speedDist > 0.6 * dt));
          rig.lastX = rig.root.position.x;
          rig.lastZ = rig.root.position.z;

          const stunLeftMs = Math.max(
            (avatar.stunnedUntil ?? 0) - Date.now() - (propsRef.current.serverClockOffsetMs ?? 0),
            isSelf ? crashStunUntilRef.current - performance.now() : 0,
          );
          const isStunned = stunLeftMs > 0;
        const fallsForward = isSelf ? fallsForwardRef.current : avatar.fallsForward;
        rig.fallen = stepFallen(rig.fallen, stunLeftMs, fallsForward, dt);

          let desiredYaw = rig.currentYaw;
          if (isStunned) {
            if (isSelf && pos) desiredYaw = pos.angle;
          else if (speedDist > 0.5 * dt) desiredYaw = getFallYaw(mvx, mvz, fallsForward);
        } else if (rig.seating.yaw !== null) {
          desiredYaw = rig.seating.yaw;
        } else if (townSeat) {
          desiredYaw = townSeat.yaw;
        } else if (boardFacing !== null && !(isSelf && moving)) {
          desiredYaw = boardFacing;
          } else if (attending && !moving) {
            desiredYaw = attending.yaw;
          } else if (speakTarget && !moving) {
            desiredYaw = Math.atan2(
              speakTarget.x - rig.root.position.x,
              speakTarget.z - rig.root.position.z,
            );
            if (isSelf && pos) pos.angle = desiredYaw;
          } else if (faced && !isWithin && !(isSelf && moving)) {
            desiredYaw = Math.atan2(faced.position.x - rig.root.position.x, faced.position.z - rig.root.position.z);
            if (isSelf && pos) pos.angle = desiredYaw;
          } else if (listenerTarget && !moving) {
            desiredYaw = Math.atan2(
              listenerTarget.x - rig.root.position.x,
              listenerTarget.z - rig.root.position.z,
            );
          } else if (sittingId && seatRot !== null) {
            desiredYaw = seatRot;
          } else if (isSelf && pos) {
            desiredYaw = pos.angle;
          } else if (speedDist > 0.5 * dt) {
            desiredYaw = Math.atan2(mvx, mvz);
          }

          rig.currentYaw = turnToward(rig.currentYaw, desiredYaw, dt);
          rig.bodyPivot.rotation.y = rig.currentYaw;
          rig.bodyPivot.rotation.z = 0;
          const usesLegs =
            !rig.seating.isDown &&
          !isRider &&
            rig.fallen === 0 &&
            !isStunned;
          if (!usesLegs) {
          rig.gait.release();
            rig.running = 0;
          }

          const inhaling = isSelf ? smokingLocalRef.current.active : avatar.smoking;
          rig.cigarette.visible = inhaling;
          const voice = avatarStore.voiceOf(avatar.id);
          rig.person.voice = inhaling ? 0 : voice || (shouting ? Math.abs(Math.sin(t * 18)) : 0);

        const sitsOn = rig.seating.seatedOn(rig.bearer);
        const sway = townSeat && sitsOn ? exteriorRef.current!.open.carry(townSeat) : STILL;
        const seatOffset = sitsOn ? headDrop(sitsOn, rig.person.skeleton) : -rig.standing.loweredBy(rig.bearer);

          if (shouting && !inhaling) {
            const pulse = Math.abs(Math.sin(t * 18));
            rig.headPivot.rotation.x = -0.14 - pulse * 0.12;
            rig.headPivot.rotation.y = Math.sin(t * 9) * 0.14;
            if (now - rig.lastShoutAt > 210) {
              rig.lastShoutAt = now;
              spawnSpeechSymbol(
                rig.root.position.x,
                1.44 + seatOffset,
                rig.root.position.z,
                rig.currentYaw,
                rig.color,
              );
            }
          } else if (listenerTarget && !moving && !attending) {
            rig.headPivot.rotation.x = Math.sin(t * 6.2) * 0.12;
            rig.headPivot.rotation.y = 0;
          } else {
            rig.person.expression.turnHead(dt, isWithin ? 0 : moving ? 0.45 : 1, rainFactor > 0 && exteriorRef.current ? gazeInRain(rig.idle.idling, rainFactor, coverOf(rig.root.position, avatar.id), epochSec % DAY_SECONDS, randomOf(avatar.id)()) : rig.idle.idling, attending?.nod ?? 0);
          }

          const jointLerp = Math.min(1, dt * 14);
          const lerpJoint = (obj: THREE.Object3D | null, tx: number, ty: number, tz: number) => {
            if (!obj) return;
            obj.rotation.x += (tx - obj.rotation.x) * jointLerp;
            obj.rotation.y += (ty - obj.rotation.y) * jointLerp;
            obj.rotation.z += (tz - obj.rotation.z) * jointLerp;
          };

          const heldDrink = avatar.heldDrink ?? null;
          let isDrinking = false;
          if (isSelf) {
            const drinkKey = heldDrink ? `${heldDrink.kind}:${heldDrink.name}` : "";
            if (!heldDrink) {
              drinkingLocalRef.current.active = false;
              drinkingLocalRef.current.level = 0;
              drinkingLocalRef.current.drinkKey = "";
            } else {
              if (
                drinkingLocalRef.current.drinkKey !== drinkKey ||
                heldDrink.sipsLeft > drinkingLocalRef.current.level + 2
              ) {
                drinkingLocalRef.current.drinkKey = drinkKey;
                drinkingLocalRef.current.level = heldDrink.sipsLeft;
              }
              const wantsDrink =
                drinkingLocalRef.current.active || Boolean(propsRef.current.externalDrinking);
              if (wantsDrink && drinkingLocalRef.current.level > 0) {
                isDrinking = true;
                drinkingLocalRef.current.level = Math.max(
                  0,
                  drinkingLocalRef.current.level - dt * 34,
                );
                const rounded = Math.ceil(drinkingLocalRef.current.level);
                if (drinkingLocalRef.current.level <= 0) {
                  drinkingLocalRef.current.active = false;
                  isDrinking = false;
                  propsRef.current.onDrinkState?.(false, 0);
                } else if (now - drinkingLocalRef.current.lastSyncAt >= 90) {
                  drinkingLocalRef.current.lastSyncAt = now;
                  propsRef.current.onDrinkState?.(true, rounded);
                }
              }
            }
          } else {
            isDrinking = Boolean(heldDrink && avatar.drinking);
          }

          let targetLeftArmX = 0;
          let targetLeftArmY = 0;
          let targetLeftArmZ = 0;
          let targetLeftElbowX = 0;
          let targetLeftElbowZ = 0;
          let targetRightArmX = 0;
          let targetRightArmY = 0;
          let targetRightArmZ = 0;
          let targetRightElbowX = 0;
          let targetRightElbowZ = 0;
          let targetLeftLegX = 0;
          let targetRightLegX = 0;
          let targetLeftKneeX = 0;
          let targetRightKneeX = 0;

        if (sitsOn) {
          const { leg, knee } = bendLegs(sitsOn, sway);
          [targetLeftLegX, targetRightLegX, targetLeftKneeX, targetRightKneeX] = [leg, leg, knee, knee];
            if (shouting && !inhaling) {
              targetLeftArmX = -1.25 + Math.sin(t * 16) * 0.35;
              targetRightArmX = -1.25 - Math.sin(t * 16) * 0.35;
              targetLeftElbowX = -0.55;
              targetRightElbowX = -0.55;
            } else {
            const { arm, elbow } = sitsOn.posture;
            [targetLeftArmX, targetRightArmX, targetLeftElbowX, targetRightElbowX] = [arm, arm, elbow, elbow];
            }
          } else if (moving) {
            ({ arm: targetLeftArmX, elbow: targetLeftElbowX } = planArmSwing(rig.leftLead, rig.running));
            ({ arm: targetRightArmX, elbow: targetRightElbowX } = planArmSwing(-rig.leftLead, rig.running));
            rig.bodyPivot.position.y = 0;
          } else if (shouting && !inhaling) {
            targetLeftArmX = -1.35 + Math.sin(t * 17) * 0.38;
            targetRightArmX = -1.35 - Math.sin(t * 17) * 0.38;
            targetLeftElbowX = -0.62;
            targetRightElbowX = -0.62;
            rig.bodyPivot.position.y = Math.abs(Math.sin(t * 12)) * 0.05;
          } else {
          const [left, right] = hangArms(t);
          ({ arm: targetLeftArmX, spread: targetLeftArmZ, elbow: targetLeftElbowX } = left);
          ({ arm: targetRightArmX, spread: targetRightArmZ, elbow: targetRightElbowX } = right);
            rig.bodyPivot.position.y = Math.sin(t * 2.2) * 0.016;
          }

          if (inhaling) {
            const charge = isSelf
              ? Math.min(1, (now - smokingLocalRef.current.startedAt) / 2000)
              : 0.7;
            targetRightArmX = -1.1;
            targetRightArmY = 0.1;
            targetRightArmZ = -0.2;
            targetRightElbowX = -2.05;
            targetRightElbowZ = -0.6;
            rig.bodyPivot.rotation.x = -0.03 - charge * 0.035;
            rig.headPivot.rotation.x = -0.06 - charge * 0.08;
            rig.emberMat.emissiveIntensity = 1.2 + charge * 1.6 + Math.sin(t * 22) * 0.2;
            rig.cigLightIntensity = 0.14 + charge * 0.28 + Math.sin(t * 22) * 0.04;
            const fwdX = Math.sin(rig.currentYaw);
            const fwdZ = Math.cos(rig.currentYaw);
            lampVolume.shine({ x: rig.root.position.x + fwdX * 0.2, y: 1.42 + seatOffset, z: rig.root.position.z + fwdZ * 0.2, color: 0xff6b2b, reach: 1.35, decay: 2.0, strength: rig.cigLightIntensity });
            if (Math.random() < 0.24 && particlePool.totalActive < 180) {
              const rightX = Math.cos(rig.currentYaw);
              const rightZ = -Math.sin(rig.currentYaw);
              const baseScale = 0.13 + Math.random() * 0.06;
              particlePool.spawn({
                kind: "smoke",
                x: rig.root.position.x + fwdX * 0.2 + rightX * 0.05 + (Math.random() - 0.5) * 0.02,
                y: 1.44 + seatOffset + (Math.random() - 0.5) * 0.02,
                z: rig.root.position.z + fwdZ * 0.2 + rightZ * 0.05 + (Math.random() - 0.5) * 0.02,
                vx: fwdX * 0.08 + (Math.random() - 0.5) * 0.08,
                vy: 0.42 + Math.random() * 0.2,
                vz: fwdZ * 0.08 + (Math.random() - 0.5) * 0.08,
                colorHex: 0xe2e8f0,
                opacity: 0.16,
                baseScale,
                grow: 1.25,
                spin: (Math.random() - 0.5) * 0.8,
                windCurl: Math.random() * Math.PI * 2,
                maxAge: 0.85 + Math.random() * 0.25,
              });
            }
          } else {
            rig.cigLightIntensity = 0;
            rig.bodyPivot.rotation.x = 0;
          }
        if (sitsOn) lowerOnto(sitsOn, rig.person.skeleton, rig.currentYaw, sway);
        else [rig.bodyPivot.position.x, rig.bodyPivot.position.z] = [0, 0];

          if (heldDrink) {
            rig.drinkGroup.visible = true;
            rig.drinkBodyMat.color.set(heldDrink.color);
            rig.drinkBodyMat.metalness = heldDrink.kind === "soda" ? 0.65 : 0.12;
            rig.drinkBodyMat.roughness = heldDrink.kind === "soda" ? 0.22 : 0.48;
            rig.drinkRim.visible = heldDrink.kind === "soda";
          } else {
            rig.drinkGroup.visible = false;
          }
          if (isDrinking && heldDrink && (!rig.wasDrinking || now - rig.lastSipSoundAt > 680)) {
            rig.lastSipSoundAt = now;
            soundEngine.at(rig.root.position, SIPS_WITHIN).play(DRINKS[heldDrink.kind]);
            const fwdX = Math.sin(rig.currentYaw);
            const fwdZ = Math.cos(rig.currentYaw);
            const sipX = rig.root.position.x + fwdX * 0.16;
            const sipZ = rig.root.position.z + fwdZ * 0.16;
            const isCoffee = heldDrink.kind === "coffee";
            const sipColors = isCoffee
              ? [0xf8fafc, 0xd6d3d1]
              : [0xe0f2fe, 0xfef08a, 0x38bdf8];
            const sipCount = isCoffee ? 4 : 6;
            for (let si = 0; si < sipCount; si += 1) {
              if (particlePool.totalActive >= 220) break;
              const opacity = isCoffee ? 0.22 : 0.62;
              const baseScale = isCoffee ? 0.08 + Math.random() * 0.04 : 0.07 + Math.random() * 0.03;
              particlePool.spawn({
                kind: isCoffee ? "smoke" : "spark",
                x: sipX + (Math.random() - 0.5) * 0.07,
                y: 1.44 + seatOffset + (Math.random() - 0.5) * 0.04,
                z: sipZ + (Math.random() - 0.5) * 0.07,
                vx: fwdX * 0.1 + (Math.random() - 0.5) * 0.22,
                vy: isCoffee ? 0.36 + Math.random() * 0.18 : 0.42 + Math.random() * 0.3,
                vz: fwdZ * 0.1 + (Math.random() - 0.5) * 0.22,
                colorHex: sipColors[si % sipColors.length]!,
                opacity,
                baseScale,
                grow: isCoffee ? 1.05 : -0.35,
                spin: isCoffee ? 0.4 : 4.2,
                windCurl: isCoffee ? Math.random() * Math.PI * 2 : undefined,
                maxAge: isCoffee ? 0.8 + Math.random() * 0.24 : 0.4 + Math.random() * 0.16,
              });
            }
          }
          rig.wasDrinking = isDrinking;
          if (isDrinking) {
            targetLeftArmX = -1.1;
            targetLeftArmY = 0.05;
            targetLeftArmZ = 0.2;
            targetLeftElbowX = -2.0;
            targetLeftElbowZ = 0.55;
            rig.drinkGroup.rotation.set(2.15, 0, -0.25);
            if (!inhaling) {
              rig.headPivot.rotation.x = -0.14;
            }
          } else if (heldDrink && !shouting) {
            targetLeftArmX = -0.25;
            targetLeftArmY = 0;
            targetLeftArmZ = 0.05;
            targetLeftElbowX = -1.15;
            targetLeftElbowZ = 0;
            rig.drinkGroup.rotation.set(Math.PI / 2, 0, 0);
          } else {
            rig.drinkGroup.rotation.set(Math.PI / 2, 0, 0);
          }

          const carriedKind = avatar.carriedFurnitureKind ?? null;
          const carriedAgentZoneId = avatar.carriedAgentZoneId ?? null;
          if (rig.carriedKind !== carriedKind || rig.carriedAgentZoneId !== carriedAgentZoneId) {
            while (rig.carryMount.children.length > 0) {
              const oldChild = rig.carryMount.children[0]!;
              rig.carryMount.remove(oldChild);
              disposeObjectSafe(oldChild);
            }
            rig.carriedKind = carriedKind;
            rig.carriedAgentZoneId = carriedAgentZoneId;
            if (carriedKind) {
              const carriedMesh = createFurnitureMesh(carriedKind, false);
              carriedMesh.scale.setScalar(0.68);
              carriedMesh.position.set(0, 0, 0);
              carriedMesh.updateMatrixWorld(true);
              rig.carryMount.add(carriedMesh);
            } else if (carriedAgentZoneId && carriedAgentZoneId !== JANITOR_ID) {
              const carriedZone = layout.zones.find((z) => z.id === carriedAgentZoneId) ?? null;
              const brand = detectAgentBrand(
                carriedZone?.provider ?? null,
                carriedZone?.subtitle ?? null,
              );
              const agentMesh = createDepartingAgentMesh(brand, carriedZone?.kind !== "cubicle");
              agentMesh.scale.setScalar(0.84);
              agentMesh.position.set(0, -0.05, 0);
              agentMesh.rotation.z = 0.28;
              agentMesh.updateMatrixWorld(true);
              rig.carryMount.add(agentMesh);
            }
          }
          const carryingSomething = carriedKind !== null || carriedAgentZoneId !== null;
          rig.carryMount.visible = carryingSomething;

        const holdingMop = Boolean(avatar.holdingMop) && !carryingSomething && !seat;
          const isScrubbingMop =
            holdingMop &&
            ((isSelf && activeMopScrubRef.current.active) || now < rig.mopScrubUntil);
          rig.mop.root.visible = holdingMop;

        const isOutOfTheWay = atBoard !== null && atBoard === openBoard;
        rig.root.visible = !isOutOfTheWay && gate.isWithYou(avatar) && (!isWithin || (things.bearers.hasHandsOut(avatar.id) && !isAtMachine()) || (isCarried && !isInCabin()) || rig.gesturing.isActive || rig.standing.isActive || rig.petting.isActive || rig.cradling.isActive || exteriorRef.current?.open.shops.venues.isBending(avatar.id) === true || things.stage.uses.isPressing(avatar.id));

          if (isSelf) {
            const paint = paintHeldBy(avatar.id);
            rig.selfRing.visible = !gate.isAway;
            const selfRingMat = rig.selfRing.material as THREE.MeshBasicMaterial;
            if (isStunned) {
              selfRingMat.color.setHex(0xfacc15);
            } else if (paint) {
              selfRingMat.color.set(paint.hex);
            } else {
              selfRingMat.color.setHex(PLAYER_SELF_RING_COLOR);
            }
          }

          if (carryingSomething) {
            targetLeftArmX = -2.65;
            targetRightArmX = -2.65;
            targetLeftElbowX = -0.35;
            targetRightElbowX = -0.35;
            targetLeftArmZ = 0.14;
            targetRightArmZ = -0.14;
          } else if (holdingMop && !inhaling) {
            let reachT = 0;
            if (isScrubbingMop) {
              const targetWX =
                isSelf && activeMopScrubRef.current.active
                  ? activeMopScrubRef.current.worldX
                  : rig.mopTargetWorldX;
              const targetWZ =
                isSelf && activeMopScrubRef.current.active
                  ? activeMopScrubRef.current.worldZ
                  : rig.mopTargetWorldZ;
              if (targetWX !== null && targetWZ !== null) {
                const distW = Math.hypot(
                  targetWX - rig.root.position.x,
                  targetWZ - rig.root.position.z,
                );
                reachT = Math.max(0, Math.min(1, (distW - 0.55) / 0.8));
              }
            }
            const sweep = isScrubbingMop
              ? Math.sin(t * 14)
              : moving
                ? Math.sin(t * 7.5) * 0.25
                : Math.sin(t * 2.1) * 0.05;
            targetRightArmX = -1.02 - reachT * 0.16 + sweep * 0.14;
            targetRightArmY = -0.18 + sweep * 0.26;
            targetRightArmZ = 0.28 - reachT * 0.12;
            targetRightElbowX = -0.82 + reachT * 0.64;
            targetLeftArmX = -0.58 - reachT * 0.34 - sweep * 0.18;
            targetLeftArmY = 0.28 + sweep * 0.28;
            targetLeftArmZ = -0.22 + reachT * 0.08;
            targetLeftElbowX = -0.42 + reachT * 0.27;
          }

        layDown(rig.bodyPivot, rig.fallen, fallsForward && stunLeftMs > GET_UP_MS);
          rig.stunStarsGroup.visible = isStunned;
          if (isStunned) {
            rig.stunStarsGroup.rotation.y = t * 5.6;
            rig.headPivot.getWorldPosition(rig.stunStarsGroup.position);
            rig.root.worldToLocal(rig.stunStarsGroup.position);
            rig.stunStarsGroup.position.y += 0.42;
            rig.headPivot.rotation.z = Math.sin(t * 5) * 0.12;
            targetLeftArmX = 0.06;
            targetLeftArmZ = -1.25;
            targetRightArmX = 0.06;
            targetRightArmZ = 1.6;
            targetLeftLegX = -0.35;
            targetRightLegX = 0.02;
          } else {
            rig.headPivot.rotation.z *= 0.82;
            rig.bodyPivot.rotation.z *= 0.82;
          }

          const isBusy = rig.gesturing.isActive || rig.standing.isActive || rig.petting.isActive || rig.cradling.isActive || shouting || inhaling || heldDrink || holdingMop || carryingSomething || listenerTarget || things.bearers.hasHandsOut(avatar.id);
          const isAtEase = usesLegs && !moving && !isBusy && !isWithin;
          const isFree = usesLegs && !moving && sittingId === null && !rig.gesturing.isActive && !rig.standing.isActive && boardFacing === null && !holdingMop && !things.bearers.isOccupied(avatar.id);
          standers.push({ id: avatar.id, x: rig.root.position.x, z: rig.root.position.z, isFree, voice: rig.person.voice });
          rig.idle.step(avatar.look, serverNow / 1000, isAtEase, dt);
          lerpJoint(rig.leftArm, targetLeftArmX, targetLeftArmY, targetLeftArmZ);
          lerpJoint(rig.leftElbow, targetLeftElbowX, 0, targetLeftElbowZ);
          lerpJoint(rig.rightArm, targetRightArmX, targetRightArmY, targetRightArmZ);
          lerpJoint(rig.rightElbow, targetRightElbowX, 0, targetRightElbowZ);
        if (usesLegs) {
            const isAirborne = isSelf
              ? skateparkAirRef.current.airY > skateparkAirRef.current.prevSurfaceY + 0.02
              : elevation > Math.max(skateSurf ? skateSurf.surfaceY : 0, furnSupportY) + 0.05;
            const gaitFrame = rig.gait.step(dt, !isAirborne, partner && !isWithin ? rig.gesturing.posture : rig.standing.isActive ? rig.standing.posture : rig.idle.idling);
            rig.leftLead = gaitFrame.leftLead;
            rig.running = gaitFrame.running;
            if (gaitFrame.landed && moving && gate.isWithYou(avatar)) playStep(rig.root, rig.floorY);
            rig.standing.step(avatar.stance ?? (isWithin ? null : exteriorRef.current?.cellarParty.stanceAt(rig.root.position)) ?? null, moving, things.effects.beatAt(rig.root.position)?.beat ?? ownBeat(serverNow / 1000), dt);
          } else {
            rig.standing.getUp();
            lerpJoint(rig.leftLeg, targetLeftLegX, 0, 0);
            lerpJoint(rig.rightLeg, targetRightLegX, 0, 0);
            lerpJoint(rig.leftKnee, targetLeftKneeX, 0, 0);
            lerpJoint(rig.rightKnee, targetRightKneeX, 0, 0);
            rig.seating.bend(rig.bearer, rig.currentYaw, sway, dt);
          }

        rig.idle.reach(rig.bearer);
          const view = isWithin ? viewpoint.frame : null;
          rig.freeSides = SIDES.filter((side) => things.bearers.isHandFree(avatar.id, side) && !(side < 0 ? heldDrink : inhaling));
          rig.standing.pose(rig.bearer, rig.freeSides, view);
          rig.petting.pose(rig.bearer, rig.freeSides, zaplatka.fur);
          rig.cradling.pose(rig.bearer, zaplatka.bed);
          if (rig.cradling.isActive) rig.freeSides = [];
          const impact = rig.gesturing.reach(rig.bearer, rig.freeSides, partner, view);
          if (impact) {
            const isHeard = impact.kind !== "palms" || avatar.id < partnerId!;
            if (isHeard) soundEngine.at(impact.at, HEARD_FROM.clap).play(CLAP, CLAP_LOUDNESS[impact.kind]);
            if (isHeard && impact.kind === "palms") spawnInteractionBurst(impact.at.x, impact.at.y - 0.3, impact.at.z, 18, [0xfacc15, 0xfff3b0, 0xf472b6]);
          }
        rig.person.wear(avatar.look, things.bearers.wearsHat(avatar.id));
        rig.person.wetness = things.effects.wetnessOf(avatar.id);
        things.bearers.pose(avatar.id, { body: rig.bearer, distance: speedDist, yaw: rig.currentYaw, slope: rampSlopePitch, isAloft: rampExtraY > Math.max(skateSurf?.surfaceY ?? 0, furnSupportY) + 0.06, dt, view, isGesturing: rig.gesturing.isActive || rig.standing.isActive || rig.petting.isActive || rig.cradling.isActive, around: () => ({ walls: sittingId ? [] : [...collidersRef.current.around(rigLayoutX, rigLayoutY), ...elbowsAround({ id: avatar.id, at: rig.root.position }, company, rise)], rise }) });
        things.stage.uses.pose(avatar.id, rig.bearer, rig.freeSides);
          if (townSeat) motoringRef.current?.sit(townSeat.id, rig.person.skeleton, rig.bearer);
          exteriorRef.current?.cellarParty.reach(avatar.id, rig.bearer);
        whiteboards.pose(avatar.id, atBoard, rig.bearer, isSelf && openBoard !== null, dt);
        gongs.pose(avatar.id, rig.bearer);
        mailCornerRef.current?.pose(avatar.id, avatar.isReading, rig.bearer, isWithin, dt);
          if (townSeat && isMachine(townSeat.id)) exteriorRef.current!.open.shops.poseAtMachine(townSeat.id, rig.person.skeleton, rig.bearer);
          exteriorRef.current?.open.shops.venues.bend(avatar.id, rig.person.skeleton, rig.bearer);
          const voiceActive = isSelf
            ? Boolean(avatar.holdingPtt || isSelfTalking)
            : Boolean(avatar.holdingPtt);
          rig.selfRing.visible = !isCarried;
          if (voiceActive && !isCarried) {
            rig.pttRing.visible = true;
            rig.pttRing.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
          } else {
            rig.pttRing.visible = false;
          }
          gate.living?.bend(avatar.id, rig.person.skeleton, rig.bearer);
          rig.person.skeleton.head.scale.setScalar(isSelf ? bearing.head : 1);
          renderGraph.pose(rig.root);
          if (holdingMop) {
            rig.rightHandAttach.getWorldPosition(SCRATCH_MOP_RIGHT);
            rig.leftHandAttach.getWorldPosition(SCRATCH_MOP_LEFT);
            rig.bodyPivot.worldToLocal(SCRATCH_MOP_RIGHT);
            rig.bodyPivot.worldToLocal(SCRATCH_MOP_LEFT);
            let floorTarget: THREE.Vector3 | null = null;
            if (isSelf && activeMopScrubRef.current.active) {
              SCRATCH_MOP_TARGET.set(
                activeMopScrubRef.current.worldX,
                rig.root.position.y,
                activeMopScrubRef.current.worldZ,
              );
              rig.bodyPivot.worldToLocal(SCRATCH_MOP_TARGET);
              floorTarget = SCRATCH_MOP_TARGET;
            } else if (
              now < rig.mopScrubUntil &&
              rig.mopTargetWorldX !== null &&
              rig.mopTargetWorldZ !== null
            ) {
              SCRATCH_MOP_TARGET.set(rig.mopTargetWorldX, rig.root.position.y, rig.mopTargetWorldZ);
              rig.bodyPivot.worldToLocal(SCRATCH_MOP_TARGET);
              floorTarget = SCRATCH_MOP_TARGET;
            }
            rig.mop.updateFromHands(
              SCRATCH_MOP_RIGHT,
              SCRATCH_MOP_LEFT,
              floorTarget,
              !floorTarget && moving,
            );
            rig.mop.root.updateMatrixWorld(true);
          }
          let yawDelta = Math.abs(rig.currentYaw - prevYaw);
          if (yawDelta > Math.PI) yawDelta = Math.PI * 2 - yawDelta;
          if (
            isInShadowBounds(rig.root.position.x, rig.root.position.z) &&
            ((!townSeat && speedDist > 0.0008) ||
              moving ||
              shouting ||
              yawDelta > 0.012 ||
              Math.abs(rig.bodyPivot.position.y - prevBodyY) > 0.012)
          ) {
            shadowCasterMoved = true;
          }

          const labelEl = playerLabelElsRef.current.get(avatar.id);
          if (labelEl) {
            labelEl.style.visibility = "";
            const labelY = 2.02 + seatOffset;
            projectAltLabel(labelEl, rig.root.position.x, labelY, rig.root.position.z);
          }
        }
        circles.step(standers, serverNow / 1000, dt);
      };
      stepAvatars();

      things.bearers.forget((avatarId) => playerRigsRef.current.has(avatarId));
      whiteboards.leave((avatarId) => playerRigsRef.current.has(avatarId));
      whiteboards.live(cameraTargetRef.current, dt);
      gongs.leave((avatarId) => playerRigsRef.current.has(avatarId));
      if (gongs.live(dt)) shadowCasterMoved = true;
      pageBoards.live(cameraTargetRef.current, viewpoint.isHoldingMouse ? camera : null, dt);
      mailCornerRef.current?.leave((avatarId) => playerRigsRef.current.has(avatarId));
      if (world) mailCornerRef.current?.live(world.vakhterBooth, getMailEyes(), nightFactor, dt);
      if (things.stage.animate()) shadowCasterMoved = true;
      if (exteriorRef.current?.open.live(dt)) shadowCasterMoved = true;
      const catNews = propsRef.current.catNewsRef.current;
      const catCarrier = catNews?.carrier && playerRigsRef.current.get(catNews.carrier.id);
      const catBelow = gate.living?.cat;
      if (catBelow) zaplatka.appear(catBelow);
      else if (catNews && zaplatka.follow(catNews, catCarrier && catCarrier.cradling.isActive ? catCarrier.cradling : null, Date.now() + (propsRef.current.serverClockOffsetMs ?? 0))) shadowCasterMoved = true;
      const balloon = exteriorRef.current?.balloon;
      if (balloon?.live() && isInShadowBounds(...balloon.spot)) shadowCasterMoved = true;
      if (balloon?.takeRoar()) soundEngine.at({ x: balloon.spot[0], z: balloon.spot[1] }, HEARD_FROM.burner).play(BURNER);
      exteriorRef.current?.fireflies.live(nightFactor, { x: camX, z: camZ });
      exteriorRef.current?.life.live(dt, { x: camX, z: camZ }, things, (x, z) => soundEngine.at({ x, z }, HEARD_FROM.quack).play(QUACK));
      const listener = playerRigsRef.current.get(propsRef.current.selfId ?? "")?.root.position;
      if (listener) exteriorRef.current?.cellarParty.live({ board: propsRef.current.switchboard, selfId: propsRef.current.selfId, now: Date.now() + (propsRef.current.serverClockOffsetMs ?? 0), listener, eye: camera.position, sounds: soundEngine });
      const handsWorld = getHandsWorld();
      if (handsWorld && things.live(handsWorld, { dt, rain: rainFactor, clock: (Date.now() + (propsRef.current.serverClockOffsetMs ?? 0)) / 1000, particles: particlePool, facing: camera.quaternion, coverOf, isForDucks: (at) => exteriorRef.current!.life.isFedFrom(at), concert: exteriorRef.current!.cellarParty })) shadowCasterMoved = true;
      if (sceneReadyReported) {
        townClock ??= new TownClock();
        const gate = exteriorRef.current?.plan.buildings.find(({ kind }) => kind === "gate");
        if (townClock.tick(Date.now() + (propsRef.current.serverClockOffsetMs ?? 0)) && gate) soundEngine.at({ x: gate.x, z: gate.z }, HEARD_FROM.towerBell).play(TOWER_BELL);
      }
      if (now - thingHintAt > THING_HINT_EVERY_MS) {
        thingHintAt = now;
        if (pos && whiteboards.near(toWorldX(pos.x), toWorldZ(pos.y))) void import("./WhiteboardDesk.tsx");
        const tag = propsRef.current.needsCursor || viewpoint.isPeering ? null : chooseTag(findOffers());
        const hint = tag?.label ?? null;
        setThingHint((shown) => (JSON.stringify({ ...shown, at: null }) === JSON.stringify({ ...hint, at: null }) ? shown : hint));
        thingHintAnchor = hint?.at ?? null;
        noticedThing = tag?.shines ?? null;
        const { eggs } = worldStage;
        const nextBanner = eggs?.banner ?? null;
        setEggBanner((prev) => (prev?.id === nextBanner?.id ? prev : nextBanner));
        setIsInMatrix(eggs !== null && eggs.fx.matrix > 0);
        setHasEggHud(eggs !== null && eggs.hud !== null);
      }
      things.stage.shine(noticedThing, dt);
      if (thingHintElRef.current && thingHintAnchor) projectLabel(thingHintElRef.current, ...viewpoint.keepInSight(thingHintAnchor));

      const throwsList = activeThrowsRef.current;
      let throwWrite = 0;
      for (let i = 0; i < throwsList.length; i += 1) {
        const th = throwsList[i]!;
        th.age += dt;
        const p = Math.min(1, th.age / th.durationSec);
        const curX = th.fromX + (th.toX - th.fromX) * p;
        const curZ = th.fromZ + (th.toZ - th.fromZ) * p;
        const arcY = 1.55 * (1 - p) + 0.35 * p + Math.sin(p * Math.PI) * 1.45;
        th.mesh.position.set(curX, arcY, curZ);
        th.mesh.rotation.x += dt * 11;
        th.mesh.rotation.y += dt * 8.5;
        th.mesh.updateMatrixWorld(true);
        if (isInShadowBounds(curX, curZ)) {
          shadowCasterMoved = true;
        }
        if (p >= 1) {
          scene.remove(th.mesh);
          disposeObjectSafe(th.mesh);
          soundEngine.cue(th.hitPlayer ? "bonk" : "furnitureCrash", { at: { x: th.toX, z: th.toZ } });
          if (th.hitPlayer) worldStage.eggs?.fell("Bonked by flying office furniture");
          spawnInteractionBurst(
            th.toX,
            th.hitPlayer ? 1.35 : 0.45,
            th.toZ,
            th.hitPlayer ? 22 : 10,
            th.hitPlayer ? [0xfacc15, 0xfef08a, 0xf97316, 0xef4444] : [0xd6d3d1, 0xfbbf24],
          );
          continue;
        }
        throwsList[throwWrite++] = th;
      }
      throwsList.length = throwWrite;

      const people = [...playerRigsRef.current.values(), ...(janitorRigRef.current ? [janitorRigRef.current.rig] : [])];
      const surroundings: WalkSurroundings = {
        walkers: [...departingAgentsRef.current, ...arrivingAgentsRef.current, ...(robotVisitsRef.current?.walkers ?? [])],
        people: people.map(({ root }) => root.position),
        stepAside,
        isFree: (worldX, worldZ) => {
          const x = toLayoutX(worldX);
          const y = toLayoutY(worldZ);
          const free = resolveCircleCollisions(x, y, AGENT_BODY_RADIUS, collidersRef.current.around(x, y));
          return free.x === x && free.y === y;
        },
      };

      robotVisitsRef.current ??= new RobotVisits(scene);
      const { robotCallsRef, meetingsRef } = propsRef.current;
      const personAt = (id: string) => playerRigsRef.current.get(id)?.root.position ?? null;
      robotVisitsRef.current.step(listErrands(robotCallsRef.current, meetingsRef.current, furniture, personAt), {
        surroundings,
        now: Date.now() + (propsRef.current.serverClockOffsetMs ?? 0),
        rigOf: (zoneId) => world?.agentRigByZoneId.get(zoneId) ?? null,
        isElsewhere: (zoneId) =>
          arrivingZoneIdsRef.current.has(zoneId) ||
          activeAgentThrowsRef.current.some((thrown) => thrown.zoneId === zoneId) ||
          [...avatarStore.values()].some(({ carriedAgentZoneId }) => carriedAgentZoneId === zoneId),
        findRoute: (from, to) => findWalkRoute(buildOfficeNavGrid(layout, furniture), from, to),
        floorAt: getWalkerFloorY,
      }, dt);
      for (const { mesh } of robotVisitsRef.current.walkers) {
        if (isInShadowBounds(mesh.position.x, mesh.position.z)) shadowCasterMoved = true;
      }

      const agentThrows = activeAgentThrowsRef.current;
      let agentThrowWrite = 0;
      for (let i = 0; i < agentThrows.length; i += 1) {
        const at = agentThrows[i]!;
        at.age += dt;
        if (at.phase === "flight") {
          const p = Math.min(1, at.age / at.flightSec);
          const curX = at.fromX + (at.toX - at.fromX) * p;
          const curZ = at.fromZ + (at.toZ - at.fromZ) * p;
          const arcY = 1.55 * (1 - p) + 0.25 * p + Math.sin(p * Math.PI) * 1.65;
          at.mesh.position.set(curX, arcY, curZ);
          at.mesh.rotation.x += dt * 10.5;
          at.mesh.rotation.y += dt * 7.2;
          at.mesh.updateMatrixWorld(true);
          if (p >= 1) {
            at.phase = "dizzy";
            at.age = 0;
            at.mesh.position.set(at.toX, 0, at.toZ);
            at.mesh.position.y = getWalkerFloorY(at.mesh);
            at.mesh.rotation.set(0.32, Math.atan2(at.toX - at.fromX, at.toZ - at.fromZ), 0.16);
            at.stars.visible = true;
            soundEngine.cue("bonk", { at: { x: at.toX, z: at.toZ } });
            spawnInteractionBurst(
              at.toX,
              0.7,
              at.toZ,
              18,
              [0xfacc15, 0xfef08a, 0x38bdf8, 0xf97316],
            );
          }
        } else if (at.phase === "dizzy") {
          at.stars.visible = true;
          at.stars.rotation.y = t * 5.8;
          at.mesh.rotation.z = Math.sin(t * 14) * 0.22;
          at.mesh.rotation.x = 0.26 + Math.cos(t * 11) * 0.08;
          at.mesh.position.y = getWalkerFloorY(at.mesh);
          at.mesh.updateMatrixWorld(true);
          if (at.age >= at.dizzySec) {
            at.phase = "return";
            at.age = 0;
            at.stars.visible = false;
            at.mesh.rotation.set(0, at.mesh.rotation.y, 0);
            at.yaw = at.mesh.rotation.y;
            const navGrid = buildOfficeNavGrid(layout, furniture, outdoorNavOptions());
            const rig = world?.agentRigByZoneId.get(at.zoneId);
            at.waypoints = findWalkRoute(
              navGrid,
              at.mesh.position,
              rig ? findSpotBesideDesk(rig, at.mesh.position) : { x: at.fromX, z: at.fromZ },
            );
          }
        } else if (at.boarding.phase === "sittingDown") {
          if (stepDeskHop(at, dt)) {
            scene.remove(at.mesh);
            disposeObjectSafe(at.mesh);
            continue;
          }
        } else {
          const isHome = stepWalk(at, at.waypoints.at(-1)!, surroundings, dt);
          poseWalkAloud(at, getWalkerFloorY(at.mesh), dt);
          const rig = world?.agentRigByZoneId.get(at.zoneId);
          if (isHome && rig) takeChair(at, rig);
          if (isHome && !rig) {
            scene.remove(at.mesh);
            disposeObjectSafe(at.mesh);
            continue;
          }
        }
        if (isInShadowBounds(at.mesh.position.x, at.mesh.position.z)) {
          shadowCasterMoved = true;
        }
        agentThrows[agentThrowWrite++] = at;
      }
      agentThrows.length = agentThrowWrite;

      const bubbleMap = propsRef.current.bubbleAnchorElsRef?.current;
      if (bubbleMap && bubbleMap.size > 0) {
        const w = viewW;
        const h = viewH;
        const pinBubble = (el: HTMLElement, sx: number, sy: number) => {
          el.style.display = "";
          el.style.setProperty("--anchor-x", `${Math.round(sx)}px`);
          el.style.setProperty("--anchor-y", `${Math.round(sy)}px`);
        };
        const placeBubble = (el: HTMLElement, wx: number, wy: number, wz: number) => {
          projVec.set(wx, wy, wz);
          projVec.project(camera);
          if (projVec.z > 1) {
            el.style.display = "none";
            return;
          }
          pinBubble(el, (projVec.x * 0.5 + 0.5) * w, (-projVec.y * 0.5 + 0.5) * h);
        };
        for (const [key, el] of bubbleMap.entries()) {
          if (key.startsWith("avatar:")) {
            const aid = key.slice(7);
            const rig = playerRigsRef.current.get(aid);
            if (aid === propsRef.current.selfId && viewpoint.isInsideHead) {
              pinBubble(el, w / 2, h);
            } else if (rig) {
              placeBubble(el, rig.root.position.x, rig.root.position.y + 1.88, rig.root.position.z);
            } else {
              el.style.display = "none";
            }
          } else if (key === "vakhter" && worldRef.current) {
            const booth = worldRef.current.vakhterBooth;
            placeBubble(el, booth.worldX, 2.05, booth.worldZ);
          } else if (key.startsWith("agent:") || key.startsWith("ask:")) {
            const zid = key.slice(key.indexOf(":") + 1);
            const agentRig = worldRef.current?.agentRigByZoneId.get(zid);
            const visitor = robotVisitsRef.current?.positionOf(zid);
            const call = propsRef.current.robotCallsRef.current.find(({ zoneId }) => zoneId === zid);
            const person = call && playerRigsRef.current.get(call.personId)?.root.position;
            if (visitor && person) {
              placeBubble(el, visitor.x, visitor.y + 1.5, visitor.z);
              const aside = projVec.setFromMatrixColumn(camera.matrixWorld, 0).dot(visitor) - projVec.dot(person);
              if (!el.dataset.side || Math.abs(aside) > SIDE_SWITCH) el.dataset.side = aside < 0 ? "left" : "right";
            } else {
              delete el.dataset.side;
              if (visitor) placeBubble(el, visitor.x, visitor.y + 2.3, visitor.z);
              else if (agentRig) placeBubble(el, agentRig.worldX, 2.05, agentRig.worldZ);
              else el.style.display = "none";
            }
          }
        }
      }

      pulseByFurnitureId.clear();
      const fxList = activeFxRef.current;
      let fxWrite = 0;
      for (let i = 0; i < fxList.length; i += 1) {
        const fx = fxList[i]!;
        fx.age += dt;
        const item = furnitureByIdRef.current.get(fx.furnitureId);
        const mesh = furnitureMeshesRef.current.get(fx.furnitureId);
        if (!item || !mesh || fx.age >= fx.duration) {
          if (mesh) {
            const resetBaseY = item ? getFurnitureBaseY(item.x, item.y, getGroundWorld()) : 0;
            mesh.position.y = resetBaseY;
            mesh.rotation.z = 0;
            mesh.updateMatrixWorld();
            if (isInShadowBounds(mesh.position.x, mesh.position.z)) {
              shadowCasterMoved = true;
            }
          }
          fx.el.remove();
          continue;
        }

        const wx = toWorldX(item.x);
        const wz = toWorldZ(item.y);
        const animNodes = mesh.userData.animNodes as FurnitureAnimNodes | undefined;

        if (fx.kind === "slot_machine") {
          const lever = animNodes?.lever ?? null;
          if (lever) {
            lever.rotation.x = fx.age < 0.42 ? Math.sin((fx.age / 0.42) * Math.PI) * 0.75 : 0;
            lever.updateMatrixWorld();
            if (fx.age < 0.42 && isInShadowBounds(wx, wz)) shadowCasterMoved = true;
          }
          const revealTimes = [0.72, 1.22, 1.72];
          for (let r = 0; r < 3; r += 1) {
            const reelObj = animNodes?.reels[r] ?? null;
            if (fx.age < revealTimes[r]!) {
              if (reelObj) {
                reelObj.rotation.x += dt * (18 - r * 2.5);
                reelObj.updateMatrixWorld();
              }
            } else if (fx.revealedReels <= r) {
              fx.revealedReels = r + 1;
              if (fx.reelEls[r]) {
                fx.reelEls[r]!.textContent = fx.reels[r] ?? "🍒";
              }
              soundEngine.cue("button", { at: { x: wx, z: wz }, semitones: r * 3 });
            }
          }
          if (fx.age < 1.72 && fx.age >= fx.nextTickAt) {
            fx.nextTickAt = fx.age + 0.075;
            fx.tickStep += 1;
            for (let r = fx.revealedReels; r < 3; r += 1) {
              if (fx.reelEls[r]) {
                fx.reelEls[r]!.textContent =
                  SLOT_SYMBOLS[(fx.tickStep + r * 2) % SLOT_SYMBOLS.length]!;
              }
            }
            soundEngine.cue("slotTick", { at: { x: wx, z: wz }, semitones: fx.tickStep * 0.3 });
          }
          if (fx.age >= 1.72 && !fx.resultTriggered) {
            fx.resultTriggered = true;
            if (fx.labelEl) fx.labelEl.textContent = fx.label;
            if (fx.outcome === "jackpot") {
              fx.el.classList.add("is-jackpot");
              soundEngine.cue("slotJackpot", { at: { x: wx, z: wz } });
              spawnInteractionBurst(wx, 1.55, wz, 28, [0xfacc15, 0xfef08a, 0x38bdf8, 0xf472b6]);
            } else if (fx.outcome === "win") {
              fx.el.classList.add("is-win");
              soundEngine.cue("slotWin", { at: { x: wx, z: wz } });
              spawnInteractionBurst(wx, 1.5, wz, 14, [0x34d399, 0xfde047]);
            } else {
              soundEngine.cue("slotLose", { at: { x: wx, z: wz } });
            }
          }
          if (fx.resultTriggered && (fx.outcome === "jackpot" || fx.outcome === "win")) {
            pulseByFurnitureId.set(
              fx.furnitureId,
              (fx.outcome === "jackpot" ? 3.2 : 1.8) * Math.abs(Math.sin(t * 16)),
            );
          } else {
            pulseByFurnitureId.set(fx.furnitureId, 1.1 * Math.abs(Math.sin(t * 12)));
          }
          projectLabel(fx.el, wx, 2.35, wz);
        } else {
          if (fx.kind === "plant") {
            mesh.rotation.z = Math.sin(fx.age * 16) * 0.08 * (1 - fx.age / fx.duration);
            mesh.updateMatrixWorld();
            if (isInShadowBounds(wx, wz)) shadowCasterMoved = true;
          } else if (fx.kind === "coffee_table" || fx.kind === "meeting_table") {
            mesh.position.y = fx.age < 0.25 ? Math.sin(fx.age * 42) * 0.03 : 0;
            mesh.updateMatrixWorld();
            if (fx.age < 0.25 && isInShadowBounds(wx, wz)) shadowCasterMoved = true;
          } else if (fx.kind === "espresso_bar" && fx.age < 1.1 && fx.age - fx.lastSteamAt > 0.16) {
            fx.lastSteamAt = fx.age;
            spawnInteractionBurst(wx, 1.15, wz, 2, [0xf8fafc, 0xe2e8f0], true);
          } else if (fx.kind === "arcade") {
            pulseByFurnitureId.set(fx.furnitureId, 1.8 * Math.abs(Math.sin(t * 14)));
          } else if (fx.kind === "ping_pong") {
            const ball = animNodes?.pingPongBall ?? null;
            if (ball) {
              const rally = fx.age * 4.2;
              ball.position.x = Math.sin(rally) * 0.92;
              ball.position.y = 0.82 + Math.abs(Math.cos(rally * 2)) * 0.28;
              ball.position.z = Math.sin(rally * 0.7) * 0.28;
              ball.updateMatrixWorld();
              if (isInShadowBounds(wx, wz)) shadowCasterMoved = true;
            }
          } else if (fx.kind === "aquarium") {
            pulseByFurnitureId.set(fx.furnitureId, 1.4 * Math.abs(Math.sin(fx.age * 8)));
            if (fx.age < 1.2 && fx.age - fx.lastSteamAt > 0.14) {
              fx.lastSteamAt = fx.age;
              spawnInteractionBurst(wx, 1.25, wz, 2, [0x67e8f9, 0xe0f2fe]);
            }
          } else if (fx.kind === "chess_table") {
            const piece = animNodes?.chessPiece ?? null;
            if (piece) {
              const hop = Math.sin(Math.min(1, fx.age / 0.45) * Math.PI);
              const idx = chessMoveStepRef.current % 4;
              const sq = [
                [-0.14, -0.08],
                [0.12, 0.06],
                [-0.06, 0.14],
                [0.16, -0.1],
              ][idx]!;
              piece.position.x = sq[0]!;
              piece.position.z = sq[1]!;
              piece.position.y = 0.82 + hop * 0.18;
              piece.updateMatrixWorld();
              if (isInShadowBounds(wx, wz)) shadowCasterMoved = true;
            }
          } else if (fx.kind === "vending_machine" || fx.kind === "synth_station") {
            pulseByFurnitureId.set(fx.furnitureId, 2.2 * Math.abs(Math.sin(t * 15)));
          }
          const rise = Math.min(0.45, fx.age * 0.32);
          projectLabel(fx.el, wx, 1.85 + rise, wz);
        }
        fxList[fxWrite++] = fx;
      }
      fxList.length = fxWrite;

      const selfWorldX = pos ? toWorldX(pos.x) : camX;
      const selfWorldZ = pos ? toWorldZ(pos.y) : camZ;
      const burningFireplaces: WalkPoint[] = [];
      const furnitureLightNight = 0.34 + 0.66 * Math.max(nightFactor, rainFactor * 0.38);

      for (let i = 0; i < furniture.length; i += 1) {
        const item = furniture[i]!;
        const mesh = furnitureMeshesRef.current.get(item.id);
        if (!mesh) continue;
        const lit = item.lit ?? true;
        let pulse = pulseByFurnitureId.get(item.id) ?? 0;
        const animNodes = mesh.userData.animNodes as FurnitureAnimNodes | undefined;

        if (item.kind === "fireplace") {
          const flames = animNodes?.flames;
          if (flames) {
            for (let fi = 0; fi < flames.length; fi += 1) {
              const flame = flames[fi]!;
              flame.visible = lit;
              if (lit) {
                const flick = 0.82 + Math.sin(t * (13 + fi * 3.7) + item.x) * 0.24;
                flame.scale.set(0.92 + Math.sin(t * 9 + fi) * 0.1, flick, 0.92 + Math.cos(t * 11 + fi) * 0.1);
                flame.updateMatrixWorld();
              }
            }
          }
          if (lit) {
            pulse += 0.55 + Math.sin(t * 14 + item.x) * 0.35 + Math.sin(t * 23) * 0.2;
            burningFireplaces.push({ x: toWorldX(item.x), z: toWorldZ(item.y) });
          }
        } else if (item.kind === "aquarium") {
          const fishList = animNodes?.fish;
          if (fishList) {
            const sinceFed = (performance.now() - (fishFedAtRef.current.get(item.id) ?? -Infinity)) / 1000;
            const appetite = THREE.MathUtils.smoothstep(sinceFed, 0.3, 1.5) * (1 - THREE.MathUtils.smoothstep(sinceFed, 6, 8));
            for (let fi = 0; fi < fishList.length; fi += 1) {
              const fish = fishList[fi]!;
              const phase = t * (0.75 + fi * 0.22) + fi * 2.1 + item.x * 0.05;
              const fx = Math.sin(phase) * 0.42;
              const fz = Math.sin(phase * 2) * 0.12;
              const fy = 1.02 + (fi - 1) * 0.11 + Math.cos(phase * 1.4) * 0.04;
              const dx = Math.cos(phase) * 0.42;
              const dz = Math.cos(phase * 2) * 0.24;
              fish.position.set(fx, fy, fz).lerp(SCRATCH_FOOD.set((fi - 1) * 0.12 + Math.sin(t * 3 + fi) * 0.03, 1.28 + Math.sin(t * 6 + fi * 2) * 0.012, 0.02), appetite);
              fish.rotation.y = Math.atan2(dx, dz);
              fish.updateMatrixWorld();
            }
          }
        } else if (item.kind === "jukebox" && lit) {
          const disc = animNodes?.vinylDisc ?? null;
          if (disc) {
            disc.rotation.y += dt * 3.8;
            disc.updateMatrixWorld();
          }
        }

        const lightIntensity = applyFurnitureLightState(mesh, lit, furnitureLightNight, pulse);
        if (lightIntensity > 0.04) {
          const spec = mesh.userData.lightSpec as FurnitureLightSpec | undefined;
          if (spec) {
            lampVolume.shine({ x: mesh.position.x + Math.sin(item.rotation) * 0.22, y: mesh.position.y + spec.y, z: mesh.position.z + Math.cos(item.rotation) * 0.22, color: spec.color, reach: spec.distance, decay: spec.decay, strength: lightIntensity });
          }
        }
      }
      if (shouldUpdateAudio) {
        soundEngine.updateSurroundings({
          isSheltered,
          hush: gate.gloom.share,
          rain: rainFactor,
          day: dayFactor,
          car: findClosest(roadVehicles, selfWorldX, selfWorldZ),
          fire: findClosest(burningFireplaces, selfWorldX, selfWorldZ),
          workstation: closestWorkstation,
        });
      }

      for (const { at: { x, y, z }, color, reach, strength } of things.effects.lights) lampVolume.shine({ x, y, z, color, reach, decay: 1.4, strength });
      if (qualityTier === 0 || frameIndex % (qualityTier === 1 ? 2 : 3) === 0) {
        particlePool.update(qualityTier === 0 ? dt : dt * (qualityTier === 1 ? 2 : 3));
      }

      const depList = departingAgentsRef.current;
      let depWrite = 0;
      for (let i = 0; i < depList.length; i += 1) {
        const ag = depList[i]!;
        const { x: agentX, z: agentZ } = ag.mesh.position;
        if (ag.boarding.phase !== "seated" && isInShadowBounds(agentX, agentZ)) shadowCasterMoved = true;
        if (ag.boarding.phase === "atDesk") {
          const { worker } = ag.rig;
          ag.delay -= dt;
          worker?.step(dt, "resting", 0);
          followDeskWorker(ag.mesh, ag.standing, ag.rig);
          if (ag.delay <= 0 && (!worker || worker.isRolledBack)) {
            const { x, z } = ag.waypoints[0]!;
            leaveChair(ag, ag.standing, ag.rig, new THREE.Vector3(x, ag.baseY, z));
          }
          ag.mesh.updateMatrixWorld();
          depList[depWrite++] = ag;
          continue;
        }
        if (ag.boarding.phase === "standingUp") {
          if (stepDeskHop(ag, dt)) ag.boarding = { phase: "walking" };
          ag.mesh.updateMatrixWorld();
          depList[depWrite++] = ag;
          continue;
        }
        const road = exteriorRef.current?.pickupRoad;
        const isAtKerb = ag.waypointIdx >= ag.waypoints.length;
        if (!road || ag.boarding.phase === "seated") {
          depList[depWrite++] = ag;
          continue;
        }
        const kerb = getWaitingSpot(ag, road, vehicleRidesRef.current);
        const isAtSpot = Math.hypot(kerb.x - agentX, kerb.z - agentZ) < 0.2;
        if (ag.boarding.phase !== "walking" || (isAtKerb && isAtSpot)) {
          const groundY = getWalkerFloorY(ag.mesh);
          stepBoarding(ag, kerb, vehicleSeatsByRideRef.current.get(ag.ride), depList, groundY, dt);
          ag.mesh.updateMatrixWorld();
          depList[depWrite++] = ag;
          continue;
        }
        stepWalk(ag, kerb, surroundings, dt);
        ag.exitedRoom ||= ag.waypointIdx > ag.doorWaypointIndex;
        poseWalkAloud(ag, getWalkerFloorY(ag.mesh), dt);
        ag.mesh.updateMatrixWorld();
        depList[depWrite++] = ag;
      }
      depList.length = depWrite;

      const disList = dissolvingRoomsRef.current;
      let disWrite = 0;
      let finishedDissolve = false;
      for (let i = 0; i < disList.length; i += 1) {
        const entry = disList[i]!;
        if (!entry.dissolving) {
          const stillInside = depList.some((a) => a.groupId === entry.roomId && !a.exitedRoom);
          if (!stillInside) {
            entry.dissolving = true;
            entry.snapshot.beginDissolve();
          }
        }
        if (entry.dissolving) {
          entry.dissolveAge += dt;
          const p = Math.min(1, entry.dissolveAge / entry.dissolveDuration);
          const fade = Math.max(0, 1 - p * p);
          for (const item of entry.snapshot.materials) {
            item.mat.opacity = item.baseOpacity * fade;
          }
          entry.snapshot.root.position.y = -p * 0.22;
          entry.snapshot.root.updateMatrixWorld();
          if (isInShadowBounds(entry.cx, entry.cz)) shadowCasterMoved = true;
          if (now - entry.lastSparkAt > 65) {
            entry.lastSparkAt = now;
            spawnWindDissolveBurst(
              entry.cx,
              entry.cz,
              entry.halfW * 0.95,
              entry.halfD * 0.95,
              0.2,
              1.85,
              5 + Math.floor(Math.random() * 3),
              [0x38bdf8, 0xfef08a, 0xc4956a, 0x64748b, 0xe2e8f0],
            );
          }
          if (entry.dissolveAge >= entry.dissolveDuration) {
            scene.remove(entry.snapshot.root);
            entry.snapshot.dispose();
            finishedDissolve = true;
            continue;
          }
        }
        disList[disWrite++] = entry;
      }
      disList.length = disWrite;
      let finishedCubicleDissolve = false;

      const cubList = dissolvingCubiclesRef.current;
      let cubWrite = 0;
      for (let i = 0; i < cubList.length; i += 1) {
        const entry = cubList[i]!;
        if (!entry.dissolving) {
          entry.delay -= dt;
          if (entry.delay <= 0) {
            entry.dissolving = true;
            entry.snapshot.beginDissolve();
          } else {
            cubList[cubWrite++] = entry;
            continue;
          }
        }
        entry.age += dt;
        const p = Math.min(1, entry.age / entry.duration);
        const fade = Math.max(0, 1 - p * p);
        for (const item of entry.snapshot.materials) {
          item.mat.opacity = item.baseOpacity * fade;
        }
        entry.snapshot.root.position.y = p * 0.05;
        entry.snapshot.root.updateMatrixWorld();
        if (isInShadowBounds(entry.snapshot.worldX, entry.snapshot.worldZ)) {
          shadowCasterMoved = true;
        }
        if (now - entry.lastParticleAt >= 55 && p < 0.95) {
          entry.lastParticleAt = now;
          spawnWindDissolveBurst(
            entry.snapshot.worldX,
            entry.snapshot.worldZ,
            entry.snapshot.halfW,
            entry.snapshot.halfD,
            0.1,
            1.2,
            4 + Math.floor(Math.random() * 3),
            [0xc4956a, 0x64748b, 0xe2e8f0, entry.snapshot.accentHex],
          );
        }
        if (p >= 1) {
          scene.remove(entry.snapshot.root);
          entry.snapshot.dispose();
          finishedCubicleDissolve = true;
          continue;
        }
        cubList[cubWrite++] = entry;
      }
      cubList.length = cubWrite;

      if (finishedDissolve || finishedCubicleDissolve) {
        if (dissolvingRoomsRef.current.length === 0 && dissolvingCubiclesRef.current.length === 0) {
          const thawedFrom = frozenLayoutRef.current;
          frozenLayoutRef.current = null;
          const pos = localPosRef.current;
          if (thawedFrom && pos && !pos.sittingOnId) {
            const shifted = reanchorPointForLayoutShift(
              pos.x,
              pos.y,
              thawedFrom,
              propsRef.current.layout,
            );
            if (shifted) {
              pos.x = shifted.x;
              pos.y = shifted.y;
            }
          }
        }
        const maxAniso = Math.min(8, renderer.maxAnisotropy);
        rebuildWorldWithReservedBounds(propsRef.current.layout, maxAniso);
      }

      if (world && materializingZonesRef.current.size > 0) {
        for (const [zoneId, entry] of materializingZonesRef.current) {
          const rig = world.agentRigByZoneId.get(zoneId);
          if (!rig) {
            materializingZonesRef.current.delete(zoneId);
            continue;
          }
          entry.age += dt;
          const p = Math.min(1, entry.age / entry.duration);
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const inv = p - 1;
          const eased = 1 + c3 * inv * inv * inv + c1 * inv * inv;
          const sxz = 0.85 + 0.15 * eased;
          const sy = Math.max(0.02, 0.02 + 0.98 * eased);
          rig.stationGroup.scale.set(sxz, sy, sxz);
          rig.stationGroup.position.y = -0.14 * (1 - Math.min(1, eased));
          if (now - entry.lastSparkAt >= 65 && p < 0.9 && particlePool.totalActive < 220) {
            entry.lastSparkAt = now;
            for (let si = 0; si < 3; si += 1) {
              const angle = Math.random() * Math.PI * 2;
              const rad = Math.max(rig.halfW, rig.halfD) * (0.85 + Math.random() * 0.45);
              const startX = rig.stationGroup.position.x + Math.cos(angle) * rad;
              const startZ = rig.stationGroup.position.z + Math.sin(angle) * rad;
              const startY = 0.12 + Math.random() * 1.15;
              const toCenterX = rig.stationGroup.position.x - startX;
              const toCenterZ = rig.stationGroup.position.z - startZ;
              const colorHex = si % 2 === 0 ? rig.accentHex : 0xe2e8f0;
              const opacity = si % 2 === 0 ? 0.82 : 0.54;
              particlePool.spawn({
                kind: "spark",
                x: startX,
                y: startY,
                z: startZ,
                vx: toCenterX * 1.85,
                vy: 0.45 + Math.random() * 0.4,
                vz: toCenterZ * 1.85,
                colorHex,
                opacity,
                baseScale: 0.48 + Math.random() * 0.35,
                grow: 0,
                shrink: 0.72,
                spin: 5.5,
                maxAge: 0.46 + Math.random() * 0.16,
              });
            }
          }
          if (p >= 1) {
            rig.stationGroup.scale.set(1, 1, 1);
            rig.stationGroup.position.y = 0;
            materializingZonesRef.current.delete(zoneId);
          }
          rig.stationGroup.updateMatrixWorld();
          if (isInShadowBounds(rig.stationGroup.position.x, rig.stationGroup.position.z)) {
            shadowCasterMoved = true;
          }
        }
      }

      const arrList = arrivingAgentsRef.current;
      let arrWrite = 0;
      for (let i = 0; i < arrList.length; i += 1) {
        const ag = arrList[i]!;
        if (ag.boarding.phase === "seated" || ag.boarding.phase === "hoppingOut") {
          const vehicle = vehicleSeatsByRideRef.current.get(ag.ride);
          const exterior = exteriorRef.current;
          if (vehicle && exterior) {
            const { x, z } = getKerbSpot(exterior.pickupRoad, ag.ride, ag.seat, 0);
            stepAlighting(ag, new THREE.Vector3(x, sampleGroundUnderRamps(getGroundWorld(), x, z), z), vehicle, arrList, dt);
            ag.mesh.updateMatrixWorld();
          }
          arrList[arrWrite++] = ag;
          continue;
        }
        if (stepDeskHop(ag, dt)) {
          if (isInShadowBounds(ag.mesh.position.x, ag.mesh.position.z)) shadowCasterMoved = true;
          const rig = settleArrivingAgent(ag);
          if (rig) {
            if (isInShadowBounds(rig.worldX, rig.worldZ)) shadowCasterMoved = true;
            for (let si = 0; si < 6; si += 1) {
              if (particlePool.totalActive >= 220) break;
              const colorHex = si % 2 === 0 ? ag.accentHex : 0xe2e8f0;
              const angle = (si / 6) * Math.PI * 2 + Math.random() * 0.4;
              particlePool.spawn({
                kind: "spark",
                x: rig.worldX + Math.cos(angle) * 0.32,
                y: 0.65 + Math.random() * 0.65,
                z: rig.worldZ + Math.sin(angle) * 0.32,
                vx: Math.cos(angle) * 0.35,
                vy: 0.75 + Math.random() * 0.4,
                vz: Math.sin(angle) * 0.35,
                colorHex,
                opacity: 0.75,
                baseScale: 0.36 + Math.random() * 0.22,
                grow: 0,
                shrink: 0.82,
                spin: 4.5,
                maxAge: 0.48 + Math.random() * 0.16,
              });
            }
          }
          continue;
        }
        if (ag.boarding.phase === "walking") {
          const hasArrived = stepWalk(ag, ag.waypoints.at(-1)!, surroundings, dt);
          ag.enteredRoom ||= ag.waypointIdx > ag.doorWaypointIndex;
          poseWalkAloud(ag, getWalkerFloorY(ag.mesh), dt);
          const rig = worldRef.current?.agentRigByZoneId.get(ag.zoneId);
          if (hasArrived && rig) takeChair(ag, rig);
        }
        ag.mesh.updateMatrixWorld();
        if (isInShadowBounds(ag.mesh.position.x, ag.mesh.position.z)) {
          shadowCasterMoved = true;
        }
        arrList[arrWrite++] = ag;
      }
      arrList.length = arrWrite;

      const doorWorld = worldRef.current;
      const stepDoorsAndJanitor = () => {
        if (doorWorld && doorWorld.animatedDoors.length > 0) {
          const doorActors: DoorActorProximity[] = [];
          for (let i = 0; i < departingAgentsRef.current.length; i += 1) {
            const ag = departingAgentsRef.current[i]!;
            if (ag.boarding.phase !== "walking") continue;
            doorActors.push({
              x: ag.mesh.position.x,
              y: ag.mesh.position.y,
              z: ag.mesh.position.z,
              vx: Math.sin(ag.yaw),
              vz: Math.cos(ag.yaw),
            });
          }
          for (let i = 0; i < arrList.length; i += 1) {
            const ag = arrList[i]!;
            if (ag.boarding.phase !== "walking") continue;
            doorActors.push({
              x: ag.mesh.position.x,
              y: ag.mesh.position.y,
              z: ag.mesh.position.z,
              vx: Math.sin(ag.yaw),
              vz: Math.cos(ag.yaw),
            });
          }
          for (const { mesh, pace, yaw } of robotVisitsRef.current?.walkers ?? []) {
            if (pace > 0) doorActors.push({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, vx: Math.sin(yaw), vz: Math.cos(yaw) });
          }
          for (const [avatarId, rig] of playerRigsRef.current.entries()) {
            const isSelfActor = avatarId === selfId && pos !== null;
            doorActors.push({
              x: rig.root.position.x,
              y: rig.root.position.y,
              z: rig.root.position.z,
              vx: isSelfActor ? pos.vx * WORLD_SCALE : rig.targetX - rig.lastX,
              vz: isSelfActor ? pos.vy * WORLD_SCALE : rig.targetZ - rig.lastZ,
            });
          }
          if (zaplatka.isUnderWay) {
            const { position, rotation } = zaplatka.root;
            doorActors.push({ x: position.x, y: position.y, z: position.z, vx: Math.sin(rotation.y), vz: Math.cos(rotation.y) });
          }
          const jState = propsRef.current.janitorRef?.current ?? null;
          if (doorWorld.janitorBucketMop) {
            doorWorld.janitorBucketMop.visible = !jState?.holdingMop && !jState?.droppedMop;
          }
          const janitorRoom = layout.janitorRoom;
          if (jState && janitorRoom && shadowTexRef.current) {
            let jEntry = janitorRigRef.current;
            if (!jEntry) {
              const jAvatar: AvatarState = {
                id: JANITOR_ID,
                name: "Уборщик",
                color: "#0284c7",
              look: JANITOR_LOOK,
                x: jState.x,
                y: jState.y,
                elev: 0,
                perch: null,
                floor: GROUND_FLOOR,
                elsewhere: null,
                facing: "down",
                activeZoneId: null,
                typing: false,
                holdingPtt: false,
                smoking: false,
                drinking: false,
                heldDrink: null,
                sittingOnId: null,
                seatSlot: null,
                seatRotation: null,
                stance: null,
                atBoard: null,
                isReading: false,
                carriedFurnitureKind: null,
                carriedAgentZoneId: null,
                holdingMop: false,
                stunnedUntil: null,
              fallsForward: false,
              doNotDisturb: false,
                voiceSource: "browser",
                personalT3HostId: null,
              };
            const jRig = createPlayerRig(jAvatar, false, shadowTexRef.current, crowd);
              const janitorCap = cloneModel("janitor/janitor_cap") ?? new THREE.Group();
              jRig.headPivot.add(janitorCap);
              const bedtime = new Bedtime(jRig, janitorCap);
              scene.add(bedtime.props);
              jRig.selfRing.visible = false;
              jRig.pttRing.visible = false;
              scene.add(jRig.root);
              const labelEl = document.createElement("div");
              labelEl.className = "world-tag world-tag-player";
              labelLayerRef.current?.appendChild(labelEl);
              const droppedMop = createDroppedMop();
              scene.add(droppedMop);
              jEntry = {
                rig: jRig,
                labelEl,
                body: createJanitorBodyAnimator(jRig),
                bedtime,
                droppedMop,
                lastZzzAt: 0,
              };
              janitorRigRef.current = jEntry;
            }
            const jRig = jEntry.rig;
            const jAside = stepAside(toWorldX(jState.x), toWorldZ(jState.y));
            const jTargetX = toWorldX(jState.x) + jAside.x;
            const jTargetZ = toWorldZ(jState.y) + jAside.z;
            const jServerNow = Date.now() + (propsRef.current.serverClockOffsetMs ?? 0);
            stepDroppedMop(jEntry.droppedMop, jState, jServerNow);
            if (jState.knockout) jEntry.bedtime.leaveAtOnce();
            else jEntry.bedtime.move({ phase: jState.phase, room: janitorRoom, target: SCRATCH_SPOT.set(jTargetX, 0, jTargetZ), time: jServerNow / 1000 }, dt);
            const jvx = jRig.root.position.x - jRig.lastX;
            const jvz = jRig.root.position.z - jRig.lastZ;
            const jSpeed = Math.hypot(jvx, jvz);
            jRig.lastX = jRig.root.position.x;
            jRig.lastZ = jRig.root.position.z;
            jRig.targetX = jTargetX;
            jRig.targetZ = jTargetZ;

            const { isInBed } = jEntry.bedtime;
            let labelY = isInBed ? 1.38 : 2.02;
            const isScrubbing = jState.phase === "scrubbing";
            const isWalking = !isInBed && jSpeed > 0.4 * dt;

          if (jState.knockout || isInBed) jRig.gait.release();
            if (!isInBed) jEntry.bedtime.settle(janitorRoom, t);
            if (jState.knockout) {
              const carrier = [...propsRef.current.avatarStore.values()].find(
                (a) => a.carriedAgentZoneId === JANITOR_ID,
              );
              const carrierRig = carrier ? playerRigsRef.current.get(carrier.id) : undefined;
              const bodyFrame = jEntry.body.step({
                state: jState,
                serverNow: jServerNow,
                dt,
                time: t,
                carrier: carrierRig
                  ? {
                      mount: carrierRig.carryMount,
                      yaw: carrierRig.currentYaw,
                      speed: jSpeed / Math.max(0.016, dt),
                    }
                  : null,
              });
              jRig.currentYaw = jState.knockout.angle + Math.PI;
              jRig.mop.root.visible = false;
              labelY = bodyFrame.labelY;
              if (bodyFrame.hitFloor) {
                soundEngine.cue("bodyFall", { at: jRig.root.position });
                spawnInteractionBurst(
                  jRig.root.position.x,
                  0.12,
                  jRig.root.position.z,
                  3,
                  [0xd6d3d1, 0xe7e5e4],
                  true,
                );
              }
              if (isInShadowBounds(jRig.root.position.x, jRig.root.position.z)) {
                shadowCasterMoved = true;
              }
            } else if (isInBed) {
              jEntry.bedtime.lie({ time: jServerNow / 1000 }, dt);
              jRig.mop.root.visible = false;
              if (jRig.person.isAsleep && now - jEntry.lastZzzAt > 1100) {
                jEntry.lastZzzAt = now;
                const { x, y, z } = jRig.headPivot.getWorldPosition(SCRATCH_SPOT);
                spawnInteractionBurst(x, y + 0.35, z, 2, [0xbae6fd, 0xf8fafc], true);
              }
            } else {
              jRig.root.position.y = 0;
              jRig.headPivot.rotation.set(0, 0, 0);
              jRig.currentYaw = turnToward(jRig.currentYaw, jEntry.bedtime.yaw ?? jState.angle, dt);
              jRig.bodyPivot.rotation.set(0, jRig.currentYaw, 0);
              jRig.bodyPivot.position.set(0, 0, 0);
              const { leftLead, running, landed } = jRig.gait.step(dt, true);
              if (isWalking && landed) playStep(jRig.root);
              jRig.running = running;
              const stride = leftLead * -0.6;
              if (jState.holdingMop) {
                const activelyScrubbing = isScrubbing && !isWalking;
                if (activelyScrubbing) {
                  const sweep = Math.sin(t * 15);
                jRig.rightArm.rotation.set(-1.0 + sweep * 0.14, -0.18 + sweep * 0.25, 0.26);
                jRig.rightElbow.rotation.set(-0.8, 0, 0);
                jRig.leftArm.rotation.set(-0.58 - sweep * 0.18, 0.28 + sweep * 0.26, -0.2);
                jRig.leftElbow.rotation.set(-0.42, 0, 0);
                } else {
                  const bob = stride * 0.12;
                jRig.rightArm.rotation.set(-0.42 + bob, 0, 0.08);
                jRig.rightElbow.rotation.set(-0.65, 0, 0);
                jRig.leftArm.rotation.set(-stride * 0.45, 0, 0);
                jRig.leftElbow.rotation.set(-0.2, 0, 0);
                }
              } else {
              for (const joint of [jRig.leftArm, jRig.rightArm, jRig.leftElbow, jRig.rightElbow]) joint.rotation.set(0, 0, 0);
                swingArms(jRig, leftLead, jRig.running);
              }
              jRig.mop.root.visible = jState.holdingMop;
            }

            renderGraph.pose(jRig.root);
            renderGraph.pose(jEntry.bedtime.props);
            if (!jState.knockout) jEntry.body.reset(jEntry.bedtime.tilt);
            if (!isInBed && jState.holdingMop) {
              jRig.rightHandAttach.getWorldPosition(SCRATCH_MOP_RIGHT);
              jRig.leftHandAttach.getWorldPosition(SCRATCH_MOP_LEFT);
              jRig.bodyPivot.worldToLocal(SCRATCH_MOP_RIGHT);
              jRig.bodyPivot.worldToLocal(SCRATCH_MOP_LEFT);
              const activelyScrubbing =
                !isWalking && isScrubbing && jState.scrubTargetX !== null && jState.scrubTargetY !== null;
              let targetLocal: THREE.Vector3 | null = null;
              if (activelyScrubbing && jState.scrubTargetX !== null && jState.scrubTargetY !== null) {
                const sweepOff = Math.sin(t * 15) * 0.16;
                SCRATCH_MOP_TARGET.set(
                  toWorldX(jState.scrubTargetX) + Math.cos(jRig.currentYaw) * sweepOff,
                  0,
                  toWorldZ(jState.scrubTargetY) - Math.sin(jRig.currentYaw) * sweepOff,
                );
                jRig.bodyPivot.worldToLocal(SCRATCH_MOP_TARGET);
                targetLocal = SCRATCH_MOP_TARGET;
              }
              jRig.mop.updateFromHands(
                SCRATCH_MOP_RIGHT,
                SCRATCH_MOP_LEFT,
                targetLocal,
                !activelyScrubbing,
              );
              jRig.mop.root.updateMatrixWorld(true);
            }

            if (!isInBed && !jState.knockout) {
              doorActors.push({
                x: jRig.root.position.x,
                y: jRig.root.position.y,
                z: jRig.root.position.z,
                vx: jvx / Math.max(0.016, dt),
                vz: jvz / Math.max(0.016, dt),
              });
            }

            const phaseLabel =
              jState.phase === "sleeping"
                ? `Уборщик · Zzz ${Math.max(1, Math.ceil(jState.sleepRemainingMs / 1000))}с`
                : jState.phase === "unconscious" && jState.knockout
                  ? `Уборщик · Без сознания ${Math.max(1, Math.ceil((jState.knockout.wakeAt - jServerNow) / 1000))}с`
                  : jState.phase === "recovering"
                    ? "Уборщик · Приходит в себя"
                    : jState.phase === "scrubbing"
                      ? "Уборщик · Моет граффити"
                      : jState.phase === "grabbing_mop"
                        ? "Уборщик · Берёт швабру"
                        : jState.phase === "returning_mop"
                          ? "Уборщик · Ставит швабру"
                          : jState.phase === "returning_bed" || jState.phase === "lying_down"
                            ? "Уборщик · Идёт спать"
                            : "Уборщик · Обход";
            setPlayerLabelContent(jEntry.labelEl, phaseLabel, "#38bdf8", false);
            projectAltLabel(
              jEntry.labelEl,
              jRig.root.position.x,
              labelY,
              jRig.root.position.z,
            );
            if (isInShadowBounds(jRig.root.position.x, jRig.root.position.z) && jSpeed > 0.001) {
              shadowCasterMoved = true;
            }
          }
          for (let i = 0; i < doorWorld.animatedDoors.length; i += 1) {
            const d = doorWorld.animatedDoors[i]!;
            const wasAjar = Math.abs(d.currentAngle) > DOOR_AJAR_RAD;
            const hasMoved = stepAnimatedDoubleDoor(d, doorActors, dt);
            const isAjar = Math.abs(d.currentAngle) > DOOR_AJAR_RAD;
            if (isAjar !== wasAjar) soundEngine.cue(isAjar ? "doorOpen" : "doorClose", { at: { x: d.cx, z: d.cz } });
            if (hasMoved && isInShadowBounds(d.cx, d.cz)) {
              shadowCasterMoved = true;
            }
          }
        for (const { x, z } of exteriorRef.current?.open.shops.stepDoors(doorActors, dt) ?? []) {
          soundEngine.cue("shopBell", { at: { x, z } });
        }
        if (exteriorRef.current?.cellarDoor.step(doorActors, dt)) {
          soundEngine.at(exteriorRef.current.cellarDoor.placements[0], HEARD_FROM.cellarDoor).play(strikeSteel(0.7), 0.6);
        }
        exteriorRef.current?.open.houses.stepDoors(doorActors, (flat) => exteriorRef.current!.open.shops.venues.isLocked(flat), dt);
        }
      };
      stepDoorsAndJanitor();

      if (
        stepShadowSync(
          shadowSync,
          camX,
          camZ,
          sSun.az,
          sSun.el,
          now,
          qualityTier,
          shadowCasterMoved,
          renderer.shadowMap.needsUpdate,
        )
      ) {
        const orbitR = 36;
        const sunOX = Math.cos(sSun.az) * orbitR;
        const sunOZ = Math.sin(sSun.az) * orbitR;
        sun.position.set(shadowSync.snappedX + sunOX, sSun.el, shadowSync.snappedZ + sunOZ);
        sun.updateMatrixWorld();
        sun.target.position.set(shadowSync.snappedX, 0, shadowSync.snappedZ);
        sun.target.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
      }

      const place = exteriorRef.current;
      if (isSettled && place?.approach(cameraTargetRef.current.x, cameraTargetRef.current.z)) {
        const { layout, furniture } = propsRef.current;
        settleThings(layout, place);
        gatherColliders(layout, furnitureForLayout(layout, furniture));
      }
      if (worldRef.current && place) {
        if (selfId && isSettled) gate.step({ dt, clock: epochSec, hour, day: dayFactor, visitors: findTravellers(), selfId, overhead: people.map(({ root }) => root.position), sounds: soundEngine, crowd, place });
        if (gate.root.parent !== scene) scene.add(gate.root);
        place.floors.stand(gate.living?.floors ?? null);
        worldStage.sync({
          gloom: gate.gloom,
          isAway: gate.isAway,
          world: worldRef.current,
          place,
          walkers: [
            ...people.map(({ root }) => root.position),
            ...[...departingAgentsRef.current, ...arrivingAgentsRef.current].map(({ mesh }) => mesh.position),
          ],
          layout: propsRef.current.layout,
          things: things.stage,
          lamps: motoringRef.current?.motors.lamps() ?? [],
          crowd,
          placed: propsRef.current.furniture,
          focus: localPosRef.current && !viewpoint.isPeering
            ? walkerSpot.set(toWorldX(localPosRef.current.x), cameraTargetRef.current.y, toWorldZ(localPosRef.current.y))
            : cameraTargetRef.current,
          peek: viewpoint.isPeering || roofWalk.vehicle ? "shut" : findRide()?.carrier === place.balloon ? "inBasket" : motoringRef.current?.motors.isAboard(pos?.sittingOnId ?? "") ? "inCar" : "onFoot",
          sun,
          rim,
          hemi,
          day: dayFactor,
          rain: rainFactor,
          wet,
          rainbow,
          timeSec: now * 0.001,
          clockSec: epochSec,
          hour,
          eggs: selfId ? { you: findYou(), others: findTravellers().filter(({ id, elsewhere }) => id !== selfId && !elsewhere).map(({ id, name, spot: { x, y, z } }) => ({ id, name, x, y, z })), flying: things.stage.airborne, cars: findCars(), outside: outsideEggs } : null,
          venues: isSettled ? { visitors: findVisitors(), selfId: propsRef.current.selfId, sounds: soundEngine, benches: props.benchStore, crowd, gate, wares: things.wares } : null,
        });
      }

      zaplatka.step(camera, kitUniforms.uNight.value, dt);
      const isExposing = handsWorld !== null && things.darkroom.look(handsWorld.selfId, camera);
      if (isExposing) things.poseForPhoto(camera.position);
      crowd.update(dt);
      if (isCoveringWorld) return;
      renderGraph.update(camera);
      const drawsFrame =
        sceneReadyReported ||
        (isFirstFrameCompiled() &&
          worldRef.current !== null &&
          worldStage.isReady &&
          !propsRef.current.covered &&
          (propsRef.current.selfId === null || localPosRef.current !== null));
      if (drawsFrame) {
        renderGraph.uploadTextures(renderer);
        hideUncompiled();
        lampVolume.paint(renderer, cameraTargetRef.current);
        atmosphere.render();
        if (isExposing) {
          void things.darkroom.expose(renderer.domElement).then((jpeg) => {
            const world = getHandsWorld();
            if (world) things.hands.print(jpeg, world);
          });
        }
      }
      if (drawsFrame && !sceneReadyReported) {
        sceneReadyReported = true;
        reachLaunchStage("shaders");
        void whenGpuFinishes(renderer).then(() => {
          propsRef.current.onSceneReady?.();
          return finishBehindTheScenes();
        }).then(() => {
          isSettled = true;
          return zaplatka.enter(crowd);
        });
      }
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      unmounted = true;
      cancelAnimationFrame(frameId);
      motoringRef.current?.dispose();
      motoringRef.current = null;
      stopWatchingGraphics();
      unsubModels();
      unsubFurnitureModel();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", refreshCanvasRect);
      window.removeEventListener("resize", refreshCanvasRect);
      mailCornerRef.current?.dispose();
      mailCornerRef.current = null;
      gongs.dispose();
      gongsRef.current = null;
      whiteboards.dispose();
      whiteboardsRef.current = null;
      window.removeEventListener("keyup", liftKey);
      window.removeEventListener("blur", liftKey);
      viewpoint.dispose();
      viewpointRef.current = null;
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("auxclick", onAuxClick);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("wheel", onWheel);
      clearDeleteHighlight();
      if (deleteRingRef.current) {
        scene.remove(deleteRingRef.current);
        deleteRingRef.current = null;
      }
      for (const entry of standMeshesRef.current.values()) {
        scene.remove(entry.handle.group);
        entry.handle.dispose();
      }
      standMeshesRef.current.clear();
      hoveredStandKeyRef.current = null;
      for (const el of worldLabelElsRef.current.values()) el.remove();
      worldLabelElsRef.current.clear();
      for (const el of playerLabelElsRef.current.values()) el.remove();
      playerLabelElsRef.current.clear();
      for (const fx of activeFxRef.current) fx.el.remove();
      activeFxRef.current = [];
      worldRef.current?.dispose();
      worldRef.current = null;
      skateparkRef.current = null;
      exteriorRef.current = null;
      lampVolume.dispose();
      particlePool.dispose();
      particlePoolRef.current = null;
      for (const rig of playerRigsRef.current.values()) dismissPlayerRig(scene, rig);
      playerRigsRef.current.clear();
      if (janitorRigRef.current) {
        scene.remove(janitorRigRef.current.droppedMop, janitorRigRef.current.bedtime.props);
        dismissPlayerRig(scene, janitorRigRef.current.rig);
        janitorRigRef.current.labelEl.remove();
        janitorRigRef.current = null;
      }
      for (const mesh of furnitureMeshesRef.current.values()) {
        disposeObjectSafe(mesh);
      }
      furnitureMeshesRef.current.clear();
      if (ghostRef.current) {
        disposeObjectSafe(ghostRef.current);
        ghostRef.current = null;
      }
      clearRides();
      for (const entry of dissolvingRoomsRef.current) {
        scene.remove(entry.snapshot.root);
        entry.snapshot.dispose();
      }
      dissolvingRoomsRef.current = [];
      for (const entry of dissolvingCubiclesRef.current) {
        scene.remove(entry.snapshot.root);
        entry.snapshot.dispose();
      }
      dissolvingCubiclesRef.current = [];
      materializingZonesRef.current.clear();
      frozenLayoutRef.current = null;
      sunRef.current = null;
      rimRef.current = null;
      shadowTex.dispose();
      rainfall.dispose();
      renderGraph.dispose();
      crowd.dispose();
      crowdRef.current = null;
      worldStage.dispose();
      gate.dispose();
      things.stage.dispose();
      things.effects.dispose();
      atmosphere.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  return (
    <div className="stage-wrap" ref={containerRef}>
      <div className="world-label-layer" ref={labelLayerRef} />
      {isPeering && !isWriting && <TelescopeView />}
      {thingHint && !isWriting && <ThingHintLabel ref={thingHintElRef} {...thingHint} />}
      {isWriting && <NotePad onWrite={writeNote} onClose={() => setIsWriting(false)} />}
      <EggOverlay banner={eggBanner} isInMatrix={isInMatrix} readHud={hasEggHud ? () => worldStageRef.current?.eggs?.hud ?? null : null} />
      {mouseMode !== "orbit" && <FirstPersonHud mouse={mouseMode} isCovered={needsCursor || isPeering} />}
    </div>
  );
});
