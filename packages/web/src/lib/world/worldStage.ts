import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { OfficeLayout, PlacedFurniture } from "@t3-office/protocol";
import { BUILDING_LIFT, GROUND_Y } from "./cityPlan.ts";
import type { Garden } from "./gardenPlan.ts";
import { findZones, furnishOffice, OfficePlan, paveOffice } from "./officePlan.ts";
import type { Glow, Placement, Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { ProductionAtmospherePipeline } from "../atmosphereEngine.ts";
import { type BuiltOfficeWorld, getOfficeSharedMaterials } from "../office3dBuilder.ts";
import { getBacksideInkOutlineMaterial, getInkOutlineMaterial } from "../stylizedToon.ts";
import { type Architecture, raiseBuildings } from "./architecture.ts";
import { Footfall } from "./footfall.ts";
import { partitionGlass } from "./glass.ts";
import { Grass } from "./grass.ts";
import { type Kit, orderKit } from "./kit.ts";
import { KitBatch, kitUniforms } from "./kitBatch.ts";
import { LightField } from "./lightField.ts";
import type { Neighbourhood } from "./neighbourhood.ts";
import { enableLitChannel, PaintPass } from "./paintPass.ts";
import { Sky } from "./sky.ts";
import { SurfaceBuilder, surfaceUniforms } from "./surfaces.ts";
import { windUniforms } from "./wind.ts";

const MAX_ANISOTROPY = 8;
const PARK_PAINT = new Map([
  [0x334155, 0xc9c4bb],
  [0x1e293b, 0xc7a27a],
  [0x0f172a, 0x4a5a73],
  [0x38bdf8, 0x5f8f8c],
  [0xf472b6, 0xc98652],
]);
const LIGHT_REACH = 74;
const PEEK_RADIUS = 2.1;
const CLOSE_UP = 3.5;
const HAZE_CLEARANCE = 24;

export interface StageFrame {
  readonly world: BuiltOfficeWorld;
  readonly place: Neighbourhood;
  readonly layout: OfficeLayout;
  readonly placed: readonly PlacedFurniture[];
  readonly focus: THREE.Vector3;
  readonly walkers: readonly THREE.Vector3[];
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly day: number;
  readonly rain: number;
  readonly timeSec: number;
}

interface Interior {
  readonly world: BuiltOfficeWorld;
  readonly furnitureKey: string;
  readonly root: THREE.Group;
  readonly placements: readonly Placement[];
  readonly floor: THREE.Mesh;
  readonly glows: readonly Glow[];
  props: KitBatch | null;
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
  readonly #sky: Sky;
  readonly #footfall = new Footfall();
  #seenAt = 0;
  readonly #sunward = new THREE.Vector3(0, 1, 0);
  readonly #sight = new THREE.Vector3();
  readonly #tint = new THREE.Color();
  readonly #haze = new THREE.Color();
  readonly #undo: (() => void)[] = [];
  #kit: Kit | null = null;
  #isKitSettled = false;
  #interior: Interior | null = null;
  #exterior: Exterior | null = null;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, atmosphere: ProductionAtmospherePipeline) {
    this.#undo.push(enableLitChannel());
    this.#scene = scene;
    this.#camera = camera;
    this.#renderer = renderer;
    this.#atmosphere = atmosphere;
    this.#sky = new Sky(renderer);
    this.#pass = new PaintPass(camera, this.#light, this.#sky);
    for (const target of [atmosphere.composer.renderTarget1, atmosphere.composer.renderTarget2]) {
      target.depthTexture = new THREE.DepthTexture(target.width, target.height);
      target.resolveDepthBuffer = true;
    }
    atmosphere.composer.insertPass(this.#pass, 1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    for (const ink of [getInkOutlineMaterial(), getBacksideInkOutlineMaterial()]) {
      ink.visible = false;
      this.#undo.push(() => {
        ink.visible = true;
      });
    }
    void orderKit()
      .then((kit) => {
        this.#kit = kit;
      })
      .finally(() => {
        this.#isKitSettled = true;
      });
  }

  get isReady(): boolean {
    return this.#isKitSettled && this.#interior !== null;
  }

  sync(frame: StageFrame): void {
    const isInteriorStale = this.#refreshInterior(frame);
    const isExteriorStale = this.#refreshExterior(frame);
    if (isInteriorStale || isExteriorStale) {
      this.#paintLight();
      this.#renderer.shadowMap.needsUpdate = true;
    }
    this.#setAir(frame);
    this.#exterior!.grass.update(this.#camera);
    this.#footfall.update(frame.walkers, frame.focus, Math.max(0, frame.timeSec - this.#seenAt));
    this.#seenAt = frame.timeSec;
    const isCloseUp = this.#camera.position.distanceTo(frame.focus) < CLOSE_UP;
    kitUniforms.uPeek.value.set(frame.focus.x, frame.focus.y + 0.7, frame.focus.z, isCloseUp ? 0.01 : PEEK_RADIUS);
    windUniforms.uWindTime.value = frame.timeSec % 3600;
  }

  dispose(): void {
    this.#clearInterior();
    this.#clearExterior();
    this.#light.dispose();
    this.#pass.dispose();
    this.#sky.dispose();
    for (const undo of this.#undo) undo();
  }

  #glaze(world: BuiltOfficeWorld): void {
    const { wallGlassMat } = getOfficeSharedMaterials(MAX_ANISOTROPY);
    world.root.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material === wallGlassMat) object.material = partitionGlass;
    });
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
    this.#pass.setAir(night, this.#camera.position.distanceTo(frame.focus) + HAZE_CLEARANCE, frame.timeSec % 36000);
    this.#sunward.copy(sun.position).sub(sun.target.position).normalize();
    this.#sky.update(this.#renderer, { sunward: this.#sunward, day, rain, timeSec: frame.timeSec, isSeen: this.#seesSky() });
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

  #refreshInterior({ world, layout, placed }: StageFrame): boolean {
    const furnitureKey = placed.map((p) => `${p.id}:${p.x}:${p.y}`).join("|");
    const isCurrent = this.#interior?.world === world && this.#interior.furnitureKey === furnitureKey;
    if (!isCurrent) {
      this.#clearInterior();
      world.floors.visible = false;
      this.#glaze(world);
      this.#paintPark(world);
      const plan = new OfficePlan(layout);
      const zones = findZones(plan, placed);
      const surfaces = new SurfaceBuilder();
      paveOffice(plan, zones, surfaces);
      const floor = surfaces.build();
      this.#interior = { world, furnitureKey, root: this.#addStatic(floor), floor, ...furnishOffice(plan, zones, placed), props: null };
    }
    const interior = this.#interior!;
    if (!this.#kit || interior.props) return !isCurrent;
    interior.props = new KitBatch(this.#kit, interior.placements, "office");
    interior.root.add(interior.props.root);
    interior.root.updateMatrixWorld(true);
    return true;
  }

  #refreshExterior({ world, place }: StageFrame): boolean {
    const isCurrent = this.#exterior?.world === world && this.#exterior.place === place;
    if (!isCurrent) {
      this.#clearExterior();
      const { garden } = place;
      const surfaces = [place.surfaces.build(), place.yard.build()];
      const grass = this.#sow(place.office, place, garden);
      const city = raiseBuildings(place.plan.buildings, GROUND_Y + BUILDING_LIFT);
      this.#exterior = { world, place, root: this.#addStatic(...surfaces, grass.root, city.root), garden, surfaces, grass, city, batches: [] };
    }
    const exterior = this.#exterior!;
    if (!this.#kit || exterior.batches.length > 0) return !isCurrent;
    exterior.batches = [
      new KitBatch(this.#kit, [...place.plan.placements, ...exterior.garden.placements, ...exterior.city.outdoors], "street"),
      new KitBatch(this.#kit, exterior.city.indoors, "shop"),
      place.flow.attach(this.#kit),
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
      for (const q of [plan.hall, plan.patio, ...plan.passages, ...plan.rooms.map((room) => room.quad)]) fill(q, 0.2);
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
}
