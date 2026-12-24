import * as THREE from "three";
import type { SceneRenderer } from "../render/gl/sceneRenderer.ts";
import { ShaderPass } from "../render/gl/screenPasses.ts";
import { type OfficeLayout, type PlacedFurniture, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
import { GROUND_Y } from "./cityPlan.ts";
import { CellarLid } from "./cellar/cellarLid.ts";
import { CellarRoom } from "./cellar/cellarRoom.ts";
import { HouseStage } from "./houses/open/houseStage.ts";
import type { Garden } from "./gardener.ts";
import { findZones, furnishOffice, layOfficeFloor, OfficePlan } from "./officePlan.ts";
import { POND } from "./parkLayout.ts";
import { type Glow, inQuad, padded, type Placement, type Quad } from "./plan.ts";
import { SEAT_POSES } from "./seatPoses.ts";
import { type TownSeat, TownSeats } from "./seats.ts";
import { THEME } from "./theme.ts";
import { Shelves } from "../things/goods.ts";
import { placeHome } from "../things/homes.ts";
import type { Offering } from "../offers/offer.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { Usables } from "../things/usables.ts";
import { partsOf } from "../things/uses.ts";
import type { ProductionAtmospherePipeline } from "../atmosphereEngine.ts";
import type { BuiltOfficeWorld } from "../office3dBuilder.ts";
import type { Gloom } from "../elsewhere/air.ts";
import type { Crowd } from "../people/crowd.ts";
import type { VenueFrame } from "../venues/livingVenue.ts";
import { type Lamp, shineLamps } from "./beam.ts";
import { isBehindBuilding } from "./viewpoint.ts";
import { GROUND_FLOOR } from "./floors.ts";
import { Footfall } from "./footfall.ts";
import { FountainJets } from "./fountainJets.ts";
import { Grass } from "./grass.ts";
import { orderKit } from "./kit.ts";
import { wakeHouseholds } from "./households.ts";
import type { Kit } from "./kitMesh.ts";
import { Cutaway, type Peek } from "./cutaway.ts";
import { type EasterEggBanner, type EasterEggBurst, type EasterEggFxState, EasterEggs, type EasterEggTriggerResult, type PlayRing } from "./easterEggs.ts";
import { type Fixture, KitBatch, kitUniforms } from "./kitBatch.ts";
import { LightField } from "./lightField.ts";
import type { Neighbourhood } from "./neighbourhood.ts";
import type { Bystander } from "../people/bystanders.ts";
import { Residents } from "../venues/residents.ts";
import { PaintPass } from "./paintPass.ts";
import type { Quarter } from "./quarters/quarter.ts";
import type { QuarterStage } from "./quarters/quarterStage.ts";
import { Shopkeepers } from "./shopkeepers.ts";
import { Sky } from "./sky.ts";
import { Songbirds } from "./songbirds.ts";
import { Bystanders } from "./stepAside.ts";
import { laySurface, surfaceUniforms } from "./surfaces.ts";
import { Town } from "./town.ts";
import { hourAt } from "./townClock.ts";
import { windUniforms } from "./wind.ts";

const HAZE_CLEARANCE = 24;
const CLEARER_ALOFT = 2.4;
const MIRROR_REACH = 1.6;
const GLOOM = 0.86;
const MIRROR_HINT_HEIGHT = 2.15;
const LIGHT = { reach: 90, step: 45 } as const;

export const EDGE = 0x93c5fd;

export interface StageFrame {
  readonly world: BuiltOfficeWorld;
  readonly place: Neighbourhood;
  readonly layout: OfficeLayout;
  readonly things: ThingStage;
  readonly lamps: readonly Lamp[];
  readonly crowd: Crowd;
  readonly placed: readonly PlacedFurniture[];
  readonly focus: THREE.Vector3;
  readonly peek: Peek;
  readonly walkers: readonly THREE.Vector3[];
  readonly sun: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly day: number;
  readonly rain: number;
  readonly wet: number;
  readonly rainbow: number;
  readonly timeSec: number;
  readonly clockSec: number;
  readonly hour: number;
  readonly gloom: Gloom;
  readonly isAway: boolean;
  readonly nowMs?: number;
  readonly playerSpot?: { readonly x: number; readonly z: number } | null;
  readonly burst?: EasterEggBurst;
  readonly onEasterEggTrigger?: (result: EasterEggTriggerResult) => void;
  readonly venues: Pick<VenueFrame, "visitors" | "selfId" | "sounds" | "benches"> | null;
}

interface Interior {
  readonly world: BuiltOfficeWorld;
  readonly furnitureKey: string;
  readonly root: THREE.Group;
  readonly placements: readonly Placement[];
  readonly floor: THREE.Mesh;
  readonly glows: readonly Glow[];
  readonly seats: TownSeats;
  readonly plan: OfficePlan;
  props: KitBatch | null;
}

interface Exterior {
  readonly world: BuiltOfficeWorld;
  readonly place: Neighbourhood;
  readonly root: THREE.Group;
  readonly garden: Garden;
  readonly surfaces: readonly THREE.Mesh[];
  readonly grass: Grass;
  batches: readonly Fixture[];
  street: KitBatch | null;
  bystanders: Bystanders | null;
  cellar: CellarRoom | null;
  readonly houses: HouseStage;
  readonly lid: CellarLid;
  jets: FountainJets | null;
  songbirds: Songbirds | null;
  easterEggs: EasterEggs | null;
}

function litAround({ x, z }: THREE.Vector3): Quad {
  const [middleX, middleZ] = [x, z].map((at) => Math.round(at / LIGHT.step) * LIGHT.step) as [number, number];
  return { x0: middleX - LIGHT.reach, x1: middleX + LIGHT.reach, z0: middleZ - LIGHT.reach, z1: middleZ + LIGHT.reach };
}

export function hintToLook({ x, y, z }: Placement): ThingHint {
  return { at: [x, y + MIRROR_HINT_HEIGHT, z], keys: [["E", "Change your look"]] };
}

export class WorldStage {
  readonly #scene: THREE.Scene;
  readonly #camera: THREE.PerspectiveCamera;
  readonly #renderer: SceneRenderer;
  readonly #atmosphere: ProductionAtmospherePipeline;
  readonly #playRing: PlayRing;
  readonly #light = new LightField();
  readonly #pass: PaintPass;
  readonly #sky: Sky;
  readonly #footfall = new Footfall();
  readonly #cutaway = new Cutaway();
  #seenAt = 0;
  readonly #sunward = new THREE.Vector3(0, 1, 0);
  readonly #sight = new THREE.Vector3();
  readonly #tint = new THREE.Color();
  readonly #haze = new THREE.Color();
  #kit: Kit | null = null;
  #isKitSettled = false;
  #interior: Interior | null = null;
  #exterior: Exterior | null = null;
  readonly #town = new Town();
  #quarters: readonly Quarter[] = [];
  #quarterStages: readonly QuarterStage[] = [];
  #openStage: ((quarter: Quarter) => QuarterStage) | null = null;
  #isStageOrdered = false;
  #lit = "";
  readonly #keepers = new Shopkeepers();
  readonly #residents = new Residents();

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: SceneRenderer, atmosphere: ProductionAtmospherePipeline, playRing: PlayRing) {
    this.#playRing = playRing;
    this.#scene = scene;
    this.#camera = camera;
    this.#renderer = renderer;
    this.#atmosphere = atmosphere;
    this.#sky = new Sky();
    this.#pass = new PaintPass(camera, this.#light, this.#sky, scene.background as THREE.Color);
    surfaceUniforms.tGlow.value = this.#light.texture;
    surfaceUniforms.uGlowArea.value = this.#light.area;
    for (const target of [atmosphere.composer.renderTarget1, atmosphere.composer.renderTarget2]) {
      target.depthTexture = new THREE.DepthTexture(target.width, target.height);
      target.resolveDepthBuffer = true;
    }
    atmosphere.composer.insertPass(this.#pass, 1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    this.#town.root.userData.staticWorld = true;
    scene.add(this.#town.root);
    void orderKit()
      .then((kit) => {
        this.#kit = kit;
      })
      .finally(() => {
        this.#isKitSettled = true;
      });
  }

  get isReady(): boolean {
    return this.#isKitSettled && this.#town.isSettled && this.#interior !== null && !this.#kit?.isShort;
  }

  get paintMaterial(): THREE.Material {
    return this.#pass.material;
  }

  openSky(): Promise<void> {
    return this.#sky.open(this.#renderer);
  }

  sync(frame: StageFrame): void {
    const [interior, exterior] = [this.#interior, this.#exterior];
    const dt = Math.max(0, frame.timeSec - this.#seenAt);
    const isInteriorStale = this.#refreshInterior(frame);
    const isExteriorStale = this.#refreshExterior(frame);
    const isSwitched = frame.things.uses.refresh(frame);
    frame.things.uses.run(frame);
    this.#paintLight(frame, isSwitched || this.#interior !== interior || this.#exterior !== exterior);
    const isTownNew = this.#town.sync(frame.place.plan.buildings, this.#kit);
    const isQuarterNew = this.#raiseQuarters(frame, dt);
    const isKitLarger = this.#kit?.serve(frame.focus);
    if (frame.things.refresh(this.#kit) || isKitLarger || isTownNew || isQuarterNew || isInteriorStale || isExteriorStale) this.#renderer.shadowMap.needsUpdate = true;
    this.#setAir(frame);
    this.#darken(frame);
    for (const root of [this.#interior!.root, this.#exterior!.root, this.#town.root, frame.world.root]) root.visible = !frame.isAway;
    this.#exterior!.street?.refine(this.#camera.position);
    this.#exterior!.jets?.update(this.#camera.position, frame.timeSec);
    this.#town.refine(this.#camera.position);
    const { cellar, houses, lid } = this.#exterior!;
    const { cellar: below } = frame.place.plan;
    const room = frame.place.roomAt(frame.focus.x, frame.focus.z, frame.focus.y);
    const isReady = room !== below || cellar?.isFitted === true;
    this.#cutaway.update(this.#camera.position, frame.focus, isBehindBuilding(frame.focus, this.#camera.position, frame.place.open.buildings), isReady ? room : null, frame.place.open.buildings, frame.peek, dt);
    frame.place.flow.draw(this.#camera.position, dt);
    this.#exterior!.street?.clearSight(this.#camera.position, frame.focus);
    this.#exterior!.bystanders?.react(this.#camera.position, frame.focus, dt);
    this.#footfall.update(frame.walkers, frame.focus, dt);
    this.#exterior!.songbirds?.update(frame.walkers, this.#camera, frame.focus, frame.rain, dt);
    this.#seenAt = frame.timeSec;
    shineLamps([...frame.things.lamps(), ...frame.place.balloon.lamps(), ...frame.lamps], frame.focus);
    houses.approach(frame.focus, this.#cutaway.opened, this.#kit);
    const { shops } = frame.place.open;
    shops.showDetailsNear(frame.focus);
    if (frame.venues) shops.venues.step({ ...frame.venues, things: frame.things, dt, clock: frame.clockSec, hour: hourAt(frame.hour), day: frame.day, focus: frame.focus });
    shops.stepBlinds(dt);
    this.#keepers.step(shops, frame.crowd, frame.walkers, frame.focus, frame.timeSec, dt);
    this.#residents.step(shops.venues.homes, frame.crowd, frame.focus, frame.clockSec, dt);
    if (cellar?.approach(frame.focus, frame.place.cellarDoor.openness > 0 || this.#cutaway.shareOf(below) > 0)) this.#renderer.shadowMap.needsUpdate = true;
    lid.lift(this.#camera.position, this.#cutaway.shareOf(below));
    this.#exterior!.grass.update(this.#camera, lid.hole);
    const eggs = this.#exterior!.easterEggs;
    if (eggs) {
      const triggered = eggs.update({
        dt,
        eye: this.#camera.position,
        focus: frame.focus,
        timeSec: frame.timeSec,
        nowMs: frame.nowMs ?? Date.now(),
        night: 1 - frame.day,
        clockMinute: Math.round(kitUniforms.uClock.value),
        player: frame.playerSpot ?? null,
        burst: frame.burst,
      });
      if (triggered) frame.onEasterEggTrigger?.(triggered);
      const fx = eggs.fx;
      this.#pass.setFx(fx.matrix, fx.golden, fx.wasted, fx.chaos);
    }
    windUniforms.uWindTime.value = frame.clockSec % 3600;
    wakeHouseholds(1 - frame.day, frame.hour, windUniforms.uWindTime.value);
  }

  *staff(): Iterable<Bystander> {
    yield* this.#keepers.present();
    yield* this.#residents.present();
  }

  dispose(): void {
    this.#clearInterior();
    this.#clearExterior();
    this.#town.dispose();
    this.#settleQuarters([]);
    this.#keepers.dispose();
    this.#residents.dispose();
    this.#light.dispose();
    this.#pass.dispose();
    this.#sky.dispose();
  }

  #setAir(frame: StageFrame): void {
    const { day, rain, rainbow, sun, hemi } = frame;
    const night = 1 - day;
    sun.color.lerp(this.#tint.set(THEME.sun), 0.25 + day * 0.5);
    sun.intensity *= 0.98;
    hemi.color.lerp(this.#tint.set(THEME.hemiSky), (0.3 + day * 0.5) * (1 - rain * 0.8));
    hemi.groundColor.lerp(this.#tint.set(THEME.hemiGround), day * 0.75);
    hemi.intensity = Math.max(0.34, hemi.intensity) * 1.55;
    this.#scene.environmentIntensity *= 0.95;
    const daylight = 1 - frame.place.cellarParty.gloom * GLOOM;
    sun.intensity *= daylight;
    hemi.intensity *= daylight;
    this.#scene.environmentIntensity *= daylight;
    const background = this.#scene.background as THREE.Color;
    background.lerp(this.#tint.set(THEME.sky), day * 0.75 * (1 - rain * 0.9));
    this.#haze.copy(background).lerp(this.#tint.set(THEME.haze), day * 0.55 * (1 - rain * 0.85));
    this.#scene.fog!.color.copy(this.#haze);
    this.#pass.setAir(night, this.#camera.position.distanceTo(frame.focus) + HAZE_CLEARANCE * (1 - rain * 0.7) + frame.focus.y * CLEARER_ALOFT, frame.timeSec % 36000);
    this.#sunward.copy(sun.position).sub(sun.target.position).normalize();
    this.#sky.update(this.#renderer, { sunward: this.#sunward, day, rain, rainbow, timeSec: frame.timeSec, isSeen: this.#seesSky() });
    kitUniforms.uNight.value = night;
    kitUniforms.uSkyHour.value = frame.hour;
    kitUniforms.uSunward.value.copy(this.#sunward);
    kitUniforms.uSkyTone.value.copy(background);
    surfaceUniforms.uWet.value = frame.wet;
    surfaceUniforms.uRain.value = rain;
    for (const pass of this.#atmosphere.composer.passes) {
      if ("strength" in pass && "threshold" in pass) {
        pass.strength = 0.1 + night * 0.24;
        pass.threshold = 1.02 - night * 0.22;
      }
      if (pass instanceof ShaderPass && pass.uniforms.uSaturation) pass.uniforms.uSaturation.value = 1 - rain * 0.3;
    }
  }

  #darken({ gloom: { air, share }, sun, rim, hemi, day }: StageFrame): void {
    rim.color.set(EDGE);
    if (share === 0) return;
    const mix = (from: number, to: number) => THREE.MathUtils.lerp(from, to, share);
    const background = this.#scene.background as THREE.Color;
    const fog = this.#scene.fog as THREE.Fog;
    this.#tint.set(air.fog.color);
    background.lerp(this.#tint, share);
    fog.color.lerp(this.#tint, share);
    [fog.near, fog.far] = [mix(fog.near, air.fog.from), mix(fog.far, air.fog.to)];
    this.#sky.shroud(this.#tint, share);
    sun.intensity *= 1 - share;
    rim.color.lerp(this.#tint.set(air.edge.color), share);
    rim.intensity = mix(rim.intensity, air.edge.strength);
    hemi.color.lerp(this.#tint.set(air.ambient.color), share);
    hemi.groundColor.lerp(this.#tint, share);
    hemi.intensity = mix(hemi.intensity, air.ambient.strength);
    this.#scene.environmentIntensity *= 1 - share;
    const night = mix(1 - day, air.dark);
    kitUniforms.uNight.value = night;
    kitUniforms.uSkyTone.value.copy(background);
    this.#pass.darken(mix(1 - day, air.moon));
    for (const pass of this.#atmosphere.composer.passes) if (pass instanceof ShaderPass && pass.uniforms.uSaturation) pass.uniforms.uSaturation.value = mix(pass.uniforms.uSaturation.value as number, air.colour);
  }

  #seesSky(): boolean {
    const elevation = Math.asin(this.#camera.getWorldDirection(this.#sight).y);
    return elevation + THREE.MathUtils.degToRad(this.#camera.fov) / 2 > 0;
  }

  #clearInterior(): void {
    const interior = this.#interior;
    if (!interior) return;
    this.#interior = null;
    this.#scene.remove(interior.root);
    interior.props?.dispose();
    interior.floor.geometry.dispose();
  }

  mirrorNear(x: number, z: number): Placement | undefined {
    return this.#interior?.placements.find((prop) => prop.asset === "mirror" && Math.hypot(prop.x - x, prop.z - z) < MIRROR_REACH);
  }

  seatOf(id: string): TownSeat | null {
    return this.#interior?.seats.get(id) ?? null;
  }

  seatNear(x: number, z: number, angle: number, isTaken: (id: string) => boolean): TownSeat | null {
    if (!this.#interior) return null;
    const { seats, plan } = this.#interior;
    return seats.nearest(x, z, angle, (seat) => !isTaken(seat.id) && plan.indoor.some((area) => inQuad(area, x, z) && inQuad(area, seat.x, seat.z)));
  }

  easterEggHintNear(x: number, z: number): ThingHint | null {
    return this.#exterior?.easterEggs?.hintNear(x, z) ?? null;
  }

  interactEasterEggNear(x: number, z: number, nowMs: number, burst?: EasterEggBurst): EasterEggTriggerResult | null {
    return this.#exterior?.easterEggs?.interactNear(x, z, nowMs, burst) ?? null;
  }

  onEasterEggKey(code: string, nowMs: number, player?: { readonly x: number; readonly z: number }, burst?: EasterEggBurst): boolean {
    return this.#exterior?.easterEggs?.onKeyCode(code, nowMs, player, burst) ?? false;
  }

  triggerWasted(nowMs: number, subtitle?: string): void {
    this.#exterior?.easterEggs?.triggerWasted(nowMs, subtitle);
  }

  get easterEggBanner(): EasterEggBanner | null {
    return this.#exterior?.easterEggs?.banner ?? null;
  }

  get easterEggFx(): EasterEggFxState {
    return this.#exterior?.easterEggs?.fx ?? { matrix: 0, golden: 0, wasted: 0, chaos: 0, bigHeadScale: 1 };
  }

  #clearExterior(): void {
    const exterior = this.#exterior;
    if (!exterior) return;
    this.#exterior = null;
    this.#scene.remove(exterior.root);
    for (const batch of exterior.batches) batch.dispose();
    exterior.jets?.dispose();
    exterior.easterEggs?.dispose();
    for (const mesh of exterior.surfaces) mesh.geometry.dispose();
    exterior.lid.dispose();
    exterior.grass.dispose();
  }

  #refreshInterior({ world, layout, placed, things }: StageFrame): boolean {
    const furnitureKey = placed.map((p) => `${p.id}:${p.x}:${p.y}`).join("|");
    const isCurrent = this.#interior?.world === world && this.#interior.furnitureKey === furnitureKey;
    if (!isCurrent) {
      this.#clearInterior();
      const plan = new OfficePlan(layout);
      const zones = findZones(plan, placed);
      const floor = laySurface(layOfficeFloor(plan, zones));
      const furnishing = furnishOffice(plan, zones, placed);
      this.#interior = { world, furnitureKey, root: this.#addStatic(floor), floor, ...furnishing, seats: new TownSeats(furnishing.placements, SEAT_POSES, `${TOWN_SEAT}office-`), plan, props: null };
    }
    const interior = this.#interior!;
    if (!this.#kit || interior.props) return !isCurrent;
    interior.props = new KitBatch(this.#kit, interior.placements, "office");
    things.uses.attach("office", interior.placements, interior.props, () => true);
    const shelves = new Shelves(this.#kit, () => null);
    shelves.add(interior.placements, interior.props);
    things.stock("office", shelves);
    interior.root.add(interior.props.root);
    interior.root.updateMatrixWorld(true);
    return true;
  }

  #refreshExterior({ world, place, things }: StageFrame): boolean {
    const isCurrent = this.#exterior?.world === world && this.#exterior.place === place;
    if (!isCurrent) {
      this.#clearExterior();
      this.#settleQuarters(place.quarters);
      const { garden } = place;
      const surfaces = place.ground.map(laySurface);
      const grass = this.#sow(place.office, place, garden);
      const lid = new CellarLid(place.plan.cellar, surfaces);
      this.#exterior = { world, place, root: this.#addStatic(...surfaces, grass.root, lid.root), garden, surfaces, grass, lid, batches: [], street: null, bystanders: null, cellar: null, houses: new HouseStage(place.houses, place.plan.buildings), jets: null, songbirds: null, easterEggs: null };
    }
    const exterior = this.#exterior!;
    if (!this.#kit || exterior.batches.length > 0) return !isCurrent;
    const { town } = place;
    const outdoors = town.placements.filter((placement) => !town.sways.placements.includes(placement)).flatMap((placement) => [placement, ...partsOf(placement)]);
    const homes = town.outdoorThings.map(placeHome);
    const street = new KitBatch(this.#kit, [...outdoors, ...homes], "street");
    things.attachHomes(town.outdoorThings, street, outdoors.length);
    things.uses.attach("outdoors", outdoors, street, () => true);
    const shelves = new Shelves(this.#kit, (x, z) => place.shops.roomAt(x, z));
    shelves.add(outdoors, street);
    const songbirds = new Songbirds(this.#kit, outdoors, place.footprint, town.canopies, (placement) => things.uses.isInviting(placement));
    const movers = [town.sways, place.life, place.fireflies, town.nets, place.balloon, songbirds, place.cellarDoor];
    const moving = new KitBatch(this.#kit, movers.flatMap(({ placements }) => placements), "street");
    let first = 0;
    for (const mover of movers) {
      mover.attach(moving, first);
      first += mover.placements.length;
    }
    exterior.street = street;
    exterior.bystanders = new Bystanders(this.#kit, street, outdoors, homes);
    exterior.jets = new FountainJets(outdoors);
    exterior.songbirds = songbirds;
    exterior.easterEggs = new EasterEggs(place.plan, exterior.garden, place.shops, this.#playRing);
    const cellar = new CellarRoom(place.plan.cellar, place.cellarParty, this.#kit, shelves);
    exterior.cellar = cellar;
    exterior.batches = [
      cellar,
      exterior.houses,
      street,
      moving,
      ...[...place.shops.attach(this.#kit, things)].filter((fixture) => fixture !== null),
      place.flow.attach(this.#kit),
    ];
    place.shops.stock(shelves);
    things.stock("town", shelves);
    exterior.root.add(exterior.jets.root, exterior.easterEggs.root, ...exterior.batches.map((batch) => batch.root));
    exterior.root.updateMatrixWorld(true);
    return true;
  }

  #addStatic(...children: readonly THREE.Object3D[]): THREE.Group {
    const root = new THREE.Group();
    root.userData.staticWorld = true;
    root.add(...children);
    root.updateMatrixWorld(true);
    this.#scene.add(root);
    return root;
  }

  #raiseQuarters({ things, focus, timeSec }: StageFrame, dt: number): boolean {
    if (!this.#isStageOrdered && this.#quarters.some(({ standing }) => standing)) {
      this.#isStageOrdered = true;
      void import("./quarters/quarterStage.ts").then(({ QuarterStage }) => {
        this.#openStage = (quarter) => new QuarterStage(quarter);
        this.#settleQuarters(this.#quarters);
      });
    }
    let isNew = false;
    if (this.#kit) for (const stage of this.#quarterStages) isNew = stage.sync(this.#kit, things, { eye: this.#camera.position, focus, seconds: timeSec, dt }) || isNew;
    return isNew;
  }

  #settleQuarters(quarters: readonly Quarter[]): void {
    this.#quarters = quarters;
    const openStage = this.#openStage;
    if (!openStage) return;
    const kept = new Map(this.#quarterStages.map((stage) => [stage.name, stage]));
    this.#quarterStages = quarters.map((quarter) => {
      const stage = kept.get(quarter.name) ?? openStage(quarter);
      stage.follow(quarter);
      kept.delete(quarter.name);
      this.#scene.add(stage.root);
      return stage;
    });
    for (const stage of kept.values()) stage.dispose();
  }

  #paintLight({ place, focus, things: { uses } }: StageFrame, isStale: boolean): void {
    const standing = place.quarters.flatMap((quarter) => quarter.standing ?? []);
    const area = standing.length === 0 ? place.plan.walkable : litAround(focus);
    const lit = [area.x0, area.z0, standing.length].join(" ");
    if (!isStale && lit === this.#lit) return;
    this.#lit = lit;
    this.#light.paint(area, [...place.plan.glows, ...place.garden.glows, ...standing.flatMap(({ blueprint }) => blueprint.plan.glows)], this.#interior!.glows.filter(({ from }) => !from || !uses.isDark(from)));
  }

  #sow(plan: OfficePlan, place: Neighbourhood, garden: Garden): Grass {
    const { plan: city } = place;
    const yard = city.garden;
    const area: Quad = { x0: yard.x0 - 44, x1: yard.x1 + 58, z0: yard.z0 - 44, z1: Math.min(yard.z1 + 44, ...place.quarters.map(({ ground }) => ground.z0)) };
    const covered = [
      ...[...city.roads, ...city.raised].map((q) => padded(q, 0.02)),
      ...city.blocks,
      ...city.paved,
      ...city.yards,
      padded(place.skatepark, 0.3),
      ...[plan.hall, plan.patio, ...plan.passages, ...plan.rooms.map((room) => room.quad)].map((q) => padded(q, 0.2)),
      padded(garden.site, -0.7),
      ...garden.paved.map((q) => padded(q, 0.05)),
      ...garden.bare,
    ];
    return new Grass(area, covered, city.lawns, GROUND_Y, (context) => {
      const fill = (q: Quad) => context.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0);
      context.fillStyle = "rgb(176, 40, 0)";
      fill(area);
      context.fillStyle = "rgb(104, 0, 0)";
      fill(yard);
      for (const { x, z, r } of garden.shaggy) {
        const gradient = context.createRadialGradient(x, z, r * 0.3, x, z, r + 1.3);
        gradient.addColorStop(0, "rgba(255, 235, 0, 0.95)");
        gradient.addColorStop(1, "rgba(200, 90, 0, 0)");
        context.fillStyle = gradient;
        context.fillRect(x - r - 1.3, z - r - 1.3, r * 2 + 2.6, r * 2 + 2.6);
      }
      context.strokeStyle = context.fillStyle = "#000";
      covered.forEach(fill);
      context.fillStyle = "rgb(200, 130, 0)";
      city.lawns.forEach(fill);
      context.fillStyle = "#000";
      context.lineJoin = context.lineCap = "round";
      for (const { points, width } of [...garden.walks, ...city.paths]) {
        context.lineWidth = width + 0.12;
        context.beginPath();
        points.forEach(([x, z], i) => (i === 0 ? context.moveTo(x, z) : context.lineTo(x, z)));
        context.stroke();
      }
      const pool = garden.pond ? [{ ...garden.pond, rx: POND.halfLength, rz: POND.halfWidth }] : [];
      for (const { x, z, rx, rz } of [...pool, ...garden.clearings.map(({ x, z, r }) => ({ x, z, rx: r, rz: r }))]) {
        context.beginPath();
        context.ellipse(x, z, rx + 0.05, rz + 0.05, 0, 0, Math.PI * 2);
        context.fill();
      }
    });
  }
}

export const offerMirror: Offering = ({ self, at, stage, props }) => {
  const mirror = self.sittingOnId ? undefined : stage.mirrorNear(...at);
  return mirror ? { label: hintToLook(mirror), press: props.onUseMirror } : null;
};

export const offerEasterEgg: Offering = ({ self, at, stage, body }) => {
  const label = stage.easterEggHintNear(...at);
  const press = () => {
    const teleportTo = stage.interactEasterEggNear(...at, performance.now(), body.burst)?.teleportTo;
    if (teleportTo) Object.assign(self, { x: teleportTo.x / WORLD_SCALE, y: teleportTo.z / WORLD_SCALE, floor: GROUND_FLOOR, vx: 0, vy: 0 });
  };
  return label && { label, press };
};
