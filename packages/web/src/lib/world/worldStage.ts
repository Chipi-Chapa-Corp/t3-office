import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { OfficeLayout, PlacedFurniture } from "@t3-office/protocol";
import { GROUND_Y } from "./cityPlan.ts";
import { type Garden, planGarden } from "./gardenPlan.ts";
import { findZones, furnishOffice, OfficePlan, paveOffice, type ThemedZone, WORK_WALLS, ZONE_WALLS } from "./officePlan.ts";
import type { Glow, Placement, Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { ProductionAtmospherePipeline } from "../atmosphereEngine.ts";
import { type BuiltOfficeWorld, getOfficeSharedMaterials } from "../office3dBuilder.ts";
import { getBacksideInkOutlineMaterial, getInkOutlineMaterial } from "../stylizedToon.ts";
import { type Architecture, raiseBuildings } from "./architecture.ts";
import { growFlora } from "./flora.ts";
import { Grass } from "./grass.ts";
import { type Kit, KitBatch, kitUniforms, loadKits } from "./kitBatch.ts";
import { buildStreetFurniture } from "./street.ts";
import { LightField } from "./lightField.ts";
import type { Neighbourhood } from "./neighbourhood.ts";
import { enableLitChannel, PaintPass } from "./paintPass.ts";
import { PaletteSnap } from "./paletteSnap.ts";
import { SurfaceBuilder, surfaceUniforms } from "./surfaces.ts";
import { windUniforms } from "./wind.ts";

const MAX_ANISOTROPY = 8;
const MODULE_WIDTH = 1.6;
const HALL_WALL_TOP = 0.965;
const PARK_PAINT = new Map([
  [0x334155, 0xc9c4bb],
  [0x1e293b, 0xc7a27a],
  [0x0f172a, 0x4a5a73],
  [0x38bdf8, 0x5f8f8c],
  [0xf472b6, 0xc98652],
]);
const LIGHT_REACH = 74;
const PEEK_RADIUS = 2.1;
const HAZE_CLEARANCE = 24;
const BUILDING_LIFT = 0.05;
const SKIP_SNAP = ["skin", "hair", "eye", "hoodie", "logo", "screen", "glow", "neon", "glass", "water", "mouth", "ink"];

interface CharacterRig {
  readonly root: THREE.Object3D;
  readonly headPivot: THREE.Object3D;
}

export interface StageFrame {
  readonly world: BuiltOfficeWorld;
  readonly place: Neighbourhood;
  readonly layout: OfficeLayout;
  readonly furniture: ReadonlyMap<string, THREE.Object3D>;
  readonly placed: readonly PlacedFurniture[];
  readonly characters: Iterable<CharacterRig>;
  readonly focus: THREE.Vector3;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly day: number;
  readonly rain: number;
  readonly timeSec: number;
}

interface FacingWall {
  readonly nx: number;
  readonly nz: number;
  readonly tall: readonly number[];
  readonly low: readonly number[];
  isTall: boolean | null;
}

interface Interior {
  readonly world: BuiltOfficeWorld;
  readonly furnitureKey: string;
  readonly root: THREE.Group;
  readonly shell: KitBatch;
  readonly walls: readonly FacingWall[];
  readonly floor: THREE.Mesh;
  readonly glows: readonly Glow[];
}

interface Exterior {
  readonly world: BuiltOfficeWorld;
  readonly place: Neighbourhood;
  readonly root: THREE.Group;
  readonly garden: Garden;
  readonly surfaces: readonly THREE.Mesh[];
  readonly grass: Grass;
  readonly city: Architecture;
  batches: readonly KitBatch[];
}

export class WorldStage {
  readonly #scene: THREE.Scene;
  readonly #camera: THREE.PerspectiveCamera;
  readonly #renderer: THREE.WebGLRenderer;
  readonly #atmosphere: ProductionAtmospherePipeline;
  readonly #light = new LightField();
  readonly #pass: PaintPass;
  readonly #snap = new PaletteSnap();
  readonly #tint = new THREE.Color();
  readonly #haze = new THREE.Color();
  readonly #undo: (() => void)[] = [];
  readonly #fixtures = new Set<THREE.Material>(Object.values(getOfficeSharedMaterials(MAX_ANISOTROPY)).filter((m) => m instanceof THREE.Material));
  #snapQueue: THREE.Object3D[] = [];
  readonly #direction = new THREE.Vector3();
  #officeKit: Kit | null = null;
  #outdoorKit: Kit | null = null;
  #interior: Interior | null = null;
  #exterior: Exterior | null = null;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, atmosphere: ProductionAtmospherePipeline) {
    this.#undo.push(enableLitChannel());
    this.#scene = scene;
    this.#camera = camera;
    this.#renderer = renderer;
    this.#atmosphere = atmosphere;
    this.#pass = new PaintPass(camera, this.#light);
    for (const target of [atmosphere.composer.renderTarget1, atmosphere.composer.renderTarget2]) {
      target.depthTexture = new THREE.DepthTexture(target.width, target.height);
    }
    atmosphere.composer.insertPass(this.#pass, 1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    for (const ink of [getInkOutlineMaterial(), getBacksideInkOutlineMaterial()]) {
      ink.visible = false;
      this.#undo.push(() => {
        ink.visible = true;
      });
    }
    this.#paintFixtures();
    void this.#loadKits();
  }

  get isReady(): boolean {
    return this.#interior !== null;
  }

  async #loadKits(): Promise<void> {
    this.#officeKit = await loadKits(["office"]);
    this.#outdoorKit = new Map([...this.#officeKit, ...(await loadKits(["city"])), ...growFlora(), ...buildStreetFurniture()]);
  }

  sync(frame: StageFrame): void {
    if (!this.#officeKit) return;
    const isInteriorStale = this.#refreshInterior(this.#officeKit, frame);
    const isExteriorStale = this.#refreshExterior(frame);
    if (isInteriorStale || isExteriorStale) {
      this.#paintLight();
      this.#snapQueue = [frame.world.root, ...frame.furniture.values()];
      for (const object of this.#snapQueue.splice(0)) object.traverse(this.#snapMesh);
      this.#renderer.shadowMap.needsUpdate = true;
    }
    this.#snapNext(frame);
    this.#setAir(frame);
    this.#faceWalls(this.#interior!);
    this.#exterior!.grass.update(this.#camera, frame.focus);
    kitUniforms.uPeek.value.set(frame.focus.x, frame.focus.y + 0.7, frame.focus.z, PEEK_RADIUS);
    windUniforms.uWindTime.value = frame.timeSec % 3600;
    for (const rig of frame.characters) {
      rig.headPivot.scale.setScalar(THEME.headScale);
      rig.root.scale.set(...THEME.bodyScale);
    }
  }

  dispose(): void {
    this.#clearInterior();
    this.#clearExterior();
    this.#light.dispose();
    this.#pass.dispose();
    this.#snap.restore();
    for (const undo of this.#undo) undo();
  }

  #paintPark(world: BuiltOfficeWorld): void {
    world.root.getObjectByName("Skatepark")!.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
      const paint = PARK_PAINT.get(object.material.color.getHex());
      if (paint === undefined) return;
      object.material.color.set(paint);
      object.material.emissiveIntensity *= 0.25;
      object.material.metalness = 0;
    });
  }

  #paintFixtures(): void {
    const office = getOfficeSharedMaterials(MAX_ANISOTROPY);
    const paints = [
      [office.plinthMat, THEME.ink],
      [office.doorFrameMat, THEME.navy],
      [office.cubicleBackMat, 0x66788f],
      [office.slatFeltMat, THEME.navy],
      [office.slatWoodMat, THEME.oak],
      [office.stepMat, THEME.stone],
    ] as const;
    for (const [material, paint] of paints) {
      const original = material.color.getHex();
      material.color.set(paint);
      this.#undo.push(() => {
        material.color.set(original);
      });
    }
  }

  readonly #snapMesh = (object: THREE.Object3D): void => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial) || this.#fixtures.has(material) || material.transparent || material.map) continue;
      const name = material.name.toLowerCase();
      if (SKIP_SNAP.some((word) => name.includes(word)) || material.emissiveIntensity * material.emissive.r > 0.3) continue;
      if (material.vertexColors) this.#snap.applyGeometry(object.geometry as THREE.BufferGeometry);
      else this.#snap.applyMaterial(material);
    }
  };

  #snapNext(frame: StageFrame): void {
    if (this.#snapQueue.length === 0) this.#snapQueue = [...frame.world.root.children, ...frame.furniture.values()];
    this.#snapQueue.pop()?.traverse(this.#snapMesh);
  }

  #setAir(frame: StageFrame): void {
    const { day, rain, sun, hemi } = frame;
    const night = 1 - day;
    sun.color.lerp(this.#tint.set(THEME.sun), 0.25 + day * 0.5);
    sun.intensity *= 0.98;
    hemi.color.lerp(this.#tint.set(THEME.hemiSky), 0.3 + day * 0.5);
    hemi.groundColor.lerp(this.#tint.set(THEME.hemiGround), day * 0.75);
    hemi.intensity = Math.max(0.34, hemi.intensity) * 1.55;
    this.#scene.environmentIntensity *= 0.95;
    const background = this.#scene.background as THREE.Color;
    background.lerp(this.#tint.set(THEME.sky), day * 0.75 * (1 - rain * 0.7));
    this.#haze.copy(background).lerp(this.#tint.set(THEME.haze), day * 0.55 * (1 - rain * 0.6));
    this.#scene.fog!.color.copy(this.#haze);
    this.#pass.setAir(this.#haze, night, this.#camera.position.distanceTo(frame.focus) + HAZE_CLEARANCE);
    kitUniforms.uNight.value = night;
    kitUniforms.uSkyTone.value.copy(background);
    surfaceUniforms.uWet.value = rain;
    for (const pass of this.#atmosphere.composer.passes) {
      if ("strength" in pass && "threshold" in pass) {
        pass.strength = 0.1 + night * 0.24;
        pass.threshold = 1.02 - night * 0.22;
      }
      if (pass instanceof ShaderPass && pass.uniforms.uSaturation) pass.uniforms.uSaturation.value = 1;
    }
  }

  #faceWalls(interior: Interior): void {
    this.#camera.getWorldDirection(this.#direction);
    for (const wall of interior.walls) {
      const isTall = wall.nx * this.#direction.x + wall.nz * this.#direction.z < -0.05;
      if (isTall === wall.isTall) continue;
      wall.isTall = isTall;
      for (const id of wall.tall) interior.shell.setVisible(id, isTall);
      for (const id of wall.low) interior.shell.setVisible(id, !isTall);
      this.#renderer.shadowMap.needsUpdate = true;
    }
  }

  #clearInterior(): void {
    const interior = this.#interior;
    if (!interior) return;
    this.#interior = null;
    this.#scene.remove(interior.root);
    interior.shell.dispose();
    interior.floor.geometry.dispose();
  }

  #clearExterior(): void {
    const exterior = this.#exterior;
    if (!exterior) return;
    this.#exterior = null;
    this.#scene.remove(exterior.root);
    for (const batch of exterior.batches) batch.dispose();
    for (const mesh of exterior.surfaces) mesh.geometry.dispose();
    exterior.grass.dispose();
    exterior.city.dispose();
  }

  #refreshInterior(kit: Kit, { world, layout, placed }: StageFrame): boolean {
    const furnitureKey = placed.map((p) => `${p.id}:${p.x}:${p.y}`).join("|");
    if (this.#interior?.world === world && this.#interior.furnitureKey === furnitureKey) return false;
    this.#clearInterior();
    world.shell.visible = false;
    world.flapBoards.standHangingBoardsOn(HALL_WALL_TOP);
    this.#paintPark(world);
    const plan = new OfficePlan(layout);
    const zones = findZones(plan, placed);
    const shellPlacements: Placement[] = [];
    const walls = this.#raiseWalls(world, plan, zones, shellPlacements);
    const furnishing = furnishOffice(plan, zones, placed);
    const surfaces = new SurfaceBuilder();
    paveOffice(plan, zones, surfaces);
    const floor = surfaces.build();
    const shell = new KitBatch(kit, [...shellPlacements, ...furnishing.placements]);
    const root = this.#addStatic(floor, shell.root);
    this.#interior = { world, furnitureKey, root, shell, walls, floor, glows: furnishing.glows };
    return true;
  }

  #refreshExterior({ world, place, layout }: StageFrame): boolean {
    const isCurrent = this.#exterior?.world === world && this.#exterior.place === place;
    if (!isCurrent) {
      this.#clearExterior();
      const plan = new OfficePlan(layout);
      const yard = new SurfaceBuilder();
      const garden = planGarden(plan, place, yard);
      const surfaces = [place.surfaces.build(), yard.build()];
      const grass = this.#sow(plan, place, garden);
      const city = raiseBuildings(place.plan.buildings, GROUND_Y + BUILDING_LIFT);
      this.#exterior = { world, place, root: this.#addStatic(...surfaces, grass.root, city.root), garden, surfaces, grass, city, batches: [] };
    }
    const exterior = this.#exterior!;
    if (!this.#outdoorKit || exterior.batches.length > 0) return !isCurrent;
    exterior.batches = [
      new KitBatch(this.#outdoorKit, [...place.plan.placements, ...exterior.garden.placements], true),
      place.flow.attach(this.#outdoorKit),
    ];
    exterior.root.add(...exterior.batches.map((batch) => batch.root));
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

  #paintLight(): void {
    const { place, garden } = this.#exterior!;
    const { x0, x1, z0, z1 } = place.plan.garden;
    const x = (x0 + x1) / 2;
    const z = (z0 + z1) / 2;
    this.#light.paint({ x0: x - LIGHT_REACH, x1: x + LIGHT_REACH, z0: z - LIGHT_REACH, z1: z + LIGHT_REACH }, [
      ...place.plan.glows,
      ...garden.glows,
      ...this.#interior!.glows,
    ]);
  }

  #sow(plan: OfficePlan, place: Neighbourhood, garden: Garden): Grass {
    const { plan: city } = place;
    const yard = city.garden;
    const area: Quad = { x0: yard.x0 - 44, x1: yard.x1 + 58, z0: yard.z0 - 30, z1: yard.z1 + 30 };
    return new Grass(area, GROUND_Y, (context) => {
      const fill = (q: Quad, pad = 0) => context.fillRect(q.x0 - pad, q.z0 - pad, q.x1 - q.x0 + pad * 2, q.z1 - q.z0 + pad * 2);
      context.fillStyle = "rgb(176, 40, 0)";
      fill(area);
      for (const { x, z, r } of garden.shaggy) {
        const gradient = context.createRadialGradient(x, z, r * 0.3, x, z, r + 1.3);
        gradient.addColorStop(0, "rgba(255, 235, 0, 0.95)");
        gradient.addColorStop(1, "rgba(200, 90, 0, 0)");
        context.fillStyle = gradient;
        context.fillRect(x - r - 1.3, z - r - 1.3, r * 2 + 2.6, r * 2 + 2.6);
      }
      context.strokeStyle = context.fillStyle = "#000";
      for (const q of [...city.roads, ...city.raised]) fill(q, 0.02);
      for (const q of [...city.blocks, ...city.paved]) fill(q);
      fill(place.skatepark, 0.3);
      fill(plan.hall, 0.2);
      fill(plan.patio, 0.2);
      for (const { quad, isNorth } of plan.rooms) fill({ ...quad, z0: isNorth ? quad.z0 : plan.hall.z1, z1: isNorth ? plan.hall.z0 : quad.z1 }, 0.2);
      fill(garden.site, -0.7);
      const gate = { x0: yard.x0 - 0.2, x1: plan.hall.x0, z0: (plan.hall.z0 + plan.hall.z1) / 2 - 1.55, z1: (plan.hall.z0 + plan.hall.z1) / 2 + 1.55 };
      fill(gate);
      const middle = (gate.x0 + 0.2 + gate.x1) / 2;
      fill({ x0: middle - 2.05, x1: middle + 2.05, z0: gate.z0 - 1.7, z1: gate.z1 + 1.7 });
      context.lineJoin = context.lineCap = "round";
      for (const { points, width } of garden.paths) {
        context.lineWidth = width - 0.3;
        context.beginPath();
        points.forEach(([x, z], i) => (i === 0 ? context.moveTo(x, z) : context.lineTo(x, z)));
        context.stroke();
      }
      for (const { x, z, r } of garden.bare) {
        if (r < 3 || r > 3.4) continue;
        context.beginPath();
        context.ellipse(x, z, 3.1, 2.25, 0, 0, Math.PI * 2);
        context.fill();
      }
    });
  }

  #raiseWalls(world: BuiltOfficeWorld, plan: OfficePlan, zones: readonly ThemedZone[], shell: Placement[]): FacingWall[] {
    const walls: FacingWall[] = [];
    let decorIndex = 0;
    const add = (placement: Placement) => shell.push(placement) - 1;
    for (const segment of world.wallSegments) {
      const modules = Math.max(1, Math.round(segment.length / MODULE_WIDTH));
      const step = segment.length / modules;
      const scale: Placement["scale"] = [step / MODULE_WIDTH, 1, 1];
      const wall = plan.outsideWall(segment);
      const along = (t: number) => ({ x: segment.x + (segment.isHorizontal ? t : 0), z: segment.z + (segment.isHorizontal ? 0 : t) });
      if (!wall) {
        for (let i = 0; i < modules; i += 1) {
          add({ asset: "wall_mid", ...along((i + 0.5) * step - segment.length / 2), y: 0, rotY: segment.isHorizontal ? 0 : Math.PI / 2, scale });
        }
        continue;
      }
      const rotY = Math.atan2(wall.nx, wall.nz);
      const tall: number[] = [];
      const low: number[] = [];
      for (let i = 0; i < modules; i += 1) {
        const p = along((i + 0.5) * step - segment.length / 2);
        const isWindow = i % 3 !== 1 || modules < 3;
        tall.push(add({ asset: isWindow ? "wall_window" : "wall_tall", ...p, y: 0, rotY, scale }));
        low.push(add({ asset: "wall_low", ...p, y: 0, rotY, scale }));
        if (isWindow) continue;
        const zone = zones.find(({ quad }) => p.x > quad.x0 - 1.2 && p.x < quad.x1 + 1.2 && p.z > quad.z0 - 2.2 && p.z < quad.z1 + 2.2);
        const pool: readonly string[] = zone ? ZONE_WALLS[zone.theme] : WORK_WALLS;
        decorIndex += 1;
        tall.push(add({ asset: pool[decorIndex % pool.length]!, x: p.x + wall.nx * 0.1, y: 0, z: p.z + wall.nz * 0.1, rotY, scale: 1, isShadowless: true }));
      }
      walls.push({ nx: wall.nx, nz: wall.nz, tall, low, isTall: null });
    }
    const corners = new Map<string, readonly [number, number]>();
    for (const q of [plan.hall, ...plan.rooms.map((room) => room.quad)]) {
      for (const x of [q.x0, q.x1]) for (const z of [q.z0, q.z1]) corners.set(`${x.toFixed(1)}:${z.toFixed(1)}`, [x, z]);
    }
    for (const [x, z] of corners.values()) add({ asset: "post", x, y: 0, z, rotY: 0, scale: 1 });
    return walls;
  }
}
