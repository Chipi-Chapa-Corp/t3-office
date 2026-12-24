import * as THREE from "three";
import { createProductionAtmospherePipeline } from "../../atmosphereEngine.ts";
import { SceneRenderer } from "../../render/gl/sceneRenderer.ts";
import { ShaderPass } from "../../render/gl/screenPasses.ts";
import { LampVolume } from "../../render/lampVolume.ts";
import { SHADOW_ONLY_LAYER } from "../../render/drawBatch.ts";
import { Carver } from "../carver.ts";
import { cutawayUniforms } from "../cutaway.ts";
import { KitBatch, kitUniforms } from "../kitBatch.ts";
import { joinKits, KIT_UNIT, packModel } from "../kitFormat.ts";
import { Kit } from "../kitMesh.ts";
import { LightField } from "../lightField.ts";
import { PaintPass } from "../paintPass.ts";
import type { Placement } from "../plan.ts";
import { lampsIn } from "../shopRooms.ts";
import { Sky } from "../sky.ts";
import { THEME } from "../theme.ts";
import { carveGallery, type Exhibit } from "./gallery.ts";

const ROOM = { x: 0, y: 0, z: 0, rotY: 0, halfWidth: 3.2, back: -6, height: 2.86 } as const;
const SPOT = { x: 0, z: -2.6 } as const;
const TABLE = 0.85;
const ON_TABLE = 0.7;
const OUTDOORS = 2.6;
const ARM = 1;
const WIDEST = 34;
const FILL = 0.84;
const SIGHT = new THREE.Vector3(0.5, 0.42, 1).normalize();
const CAPTION = 40;
const RULERS = [1, 0.1, 0.01] as const;
const NOWHERE = 1e4;
const FLOOR = "studio_floor";
const WALL = "studio_wall";

export interface Order {
  readonly models: readonly string[] | null;
  readonly columns: number;
  readonly rows: number;
  readonly side: number;
  readonly isFromAfar: boolean;
}

export interface Label {
  readonly pack: string;
  readonly model: string;
  readonly corners: number;
  readonly size: readonly [number, number, number];
}

export interface Prints {
  readonly sheets: readonly string[];
  readonly records: readonly Label[];
  readonly carvingMs: number;
  readonly printingMs: number;
}

declare global {
  interface Window {
    photographModels: (order: Order) => Prints;
  }
}

function carveBackdrop(color: number, turn: number): Carver {
  const a = new Carver(1, 0);
  a.box([1, 1, 0.01], [0, 0, -0.005], color, 0, { turn: [turn, 0, 0] });
  return a;
}

class Studio {
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(WIDEST, 1, 0.05, 300);
  readonly #renderer = new SceneRenderer({ powerPreference: "high-performance" });
  readonly #atmosphere: ReturnType<typeof createProductionAtmospherePipeline>;
  readonly #lamps = new LampVolume();
  readonly #sun = new THREE.DirectionalLight(0xfff4e2, 2.9);
  readonly #kit: Kit;

  constructor(kit: Kit, side: number) {
    this.#kit = kit;
    const background = new THREE.Color(THEME.sky);
    Object.assign(this.#scene, { background, fog: new THREE.Fog(THEME.haze, 72, 185), environmentIntensity: 0.57 });
    this.#renderer.setSize(side, side);
    this.#renderer.toneMapping = THREE.NeutralToneMapping;
    this.#renderer.toneMappingExposure = 1.06;
    this.#atmosphere = createProductionAtmospherePipeline(this.#renderer, this.#scene, this.#scene, this.#camera, side, side);
    const { composer } = this.#atmosphere;
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      target.depthTexture = new THREE.DepthTexture(target.width, target.height);
      target.resolveDepthBuffer = true;
    }
    const light = new LightField();
    light.paint({ x0: -1, x1: 1, z0: -1, z1: 1 }, [], []);
    const paint = new PaintPass(this.#camera, light, new Sky(), background);
    paint.setAir(0, 90, 0);
    composer.insertPass(paint, 1);
    this.#atmosphere.apply({ dayFactor: 1, nightFactor: 0, duskFactor: 0, rainFactor: 0 });
    for (const pass of composer.passes) if (pass instanceof ShaderPass) pass.uniforms.uSaturation!.value = 1;
    const sky = new THREE.HemisphereLight(0xebf0f7, 0xc6c4ac, 1.08);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.42);
    rim.position.set(22, 16, -24);
    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.setScalar(2048);
    this.#sun.shadow.bias = -0.00025;
    this.#sun.shadow.normalBias = 0.025;
    this.#sun.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
    this.#scene.add(sky, this.#sun, this.#sun.target, rim);
    kitUniforms.uSkyTone.value.copy(background);
    cutawayUniforms.uPeek.value.set(0, NOWHERE, 0, 1);
    for (const lamp of lampsIn(ROOM)) this.#lamps.shine(lamp);
    this.#lamps.paint(this.#renderer, new THREE.Vector3(SPOT.x, 0, SPOT.z));
  }

  photograph(name: string, tint: number): { readonly picture: HTMLCanvasElement; readonly metre: number } {
    const box = this.#kit.ranges[this.#kit.idOf(name)!]!.boundingBox.clone();
    box.min.multiplyScalar(KIT_UNIT);
    box.max.multiplyScalar(KIT_UNIT);
    const size = box.getSize(new THREE.Vector3());
    const reach = size.length() / 2;
    const isOutdoors = Math.max(size.x, size.y, size.z) > OUTDOORS;
    const ground = size.y < ON_TABLE && !isOutdoors ? TABLE : 0;
    const foot = new THREE.Vector3(SPOT.x - (box.min.x + box.max.x) / 2, ground - box.min.y, SPOT.z - (box.min.z + box.max.z) / 2);
    box.translate(foot);
    const wide = reach * 14 + 4;
    const stand: Placement[] = [
      { asset: name, ...foot, rotY: 0, scale: 1, tint },
      { asset: FLOOR, x: SPOT.x, y: ground, z: SPOT.z, rotY: 0, scale: [wide, 1, wide], isShadowless: true },
      { asset: WALL, x: SPOT.x, y: ground, z: SPOT.z - size.z / 2 - reach * 1.6, rotY: 0, scale: [wide, wide, 1], isShadowless: true },
    ];
    const batch = new KitBatch(this.#kit, stand, isOutdoors ? "street" : "shop");
    this.#scene.add(batch.root);
    this.#light(box, reach, isOutdoors);
    const metre = this.#aim(box, reach);
    this.#scene.updateMatrixWorld(true);
    this.#renderer.shadowMap.needsUpdate = true;
    this.#atmosphere.render();
    this.#scene.remove(batch.root);
    batch.dispose();
    return { picture: this.#renderer.domElement, metre };
  }

  #light(box: THREE.Box3, reach: number, isOutdoors: boolean): void {
    const { shadow, target } = this.#sun;
    box.getCenter(target.position);
    this.#sun.intensity = isOutdoors ? 2.9 : 0;
    this.#sun.position.set(-0.48, 0.68, 0.55).multiplyScalar(reach * 4 + 4).add(target.position);
    Object.assign(shadow.camera, { left: -reach * 2, right: reach * 2, top: reach * 2, bottom: -reach * 2, near: 0.1, far: reach * 8 + 8 });
    shadow.camera.updateProjectionMatrix();
  }

  #aim(box: THREE.Box3, reach: number): number {
    const camera = this.#camera;
    const middle = box.getCenter(new THREE.Vector3());
    const distance = Math.max(ARM, reach / Math.sin(THREE.MathUtils.degToRad(WIDEST / 2)));
    camera.position.copy(SIGHT).multiplyScalar(distance).add(middle);
    camera.near = distance * 0.1;
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.min.x : box.max.x, i & 2 ? box.min.y : box.max.y, i & 4 ? box.min.z : box.max.z).applyMatrix4(camera.matrixWorldInverse));
    const spread = Math.max(...corners.map(({ x, y, z }) => Math.max(Math.abs(x), Math.abs(y)) / -z)) / FILL;
    camera.fov = THREE.MathUtils.radToDeg(Math.atan(spread)) * 2;
    camera.updateProjectionMatrix();
    return 1 / (distance * spread * 2);
  }
}

function caption(paint: CanvasRenderingContext2D, { model, pack, corners, size }: Label, metre: number, x: number, y: number, side: number): void {
  const ruler = RULERS.find((length) => length * metre < 0.7)!;
  const bar = ruler * metre * side;
  paint.fillStyle = "#1c2230";
  paint.fillRect(x + 10, y + side - 14, bar, 4);
  paint.font = "600 11px sans-serif";
  paint.fillText(ruler === 1 ? "1 m" : `${ruler * 100} cm`, x + 14 + bar, y + side - 8);
  paint.fillStyle = "#f4efe6";
  paint.font = "600 15px sans-serif";
  paint.fillText(model, x + 8, y + side + 16, side - 16);
  paint.fillStyle = "#a9b0bf";
  paint.font = "12px sans-serif";
  paint.fillText(`${pack}   ${corners} corners   ${size.map((length) => Math.round(length * 100)).join(" x ")} cm`, x + 8, y + side + 33, side - 16);
}

const nameOf = ({ pack, model }: Pick<Exhibit, "pack" | "model">): string => `${pack}:${model}`;

function describe(exhibit: Exhibit, kit: Kit): Label {
  const { pack, model, geometry } = exhibit;
  const { min, max } = kit.ranges[kit.idOf(nameOf(exhibit))!]!.boundingBox;
  const [width, height, depth] = max.clone().sub(min).multiplyScalar(KIT_UNIT).toArray();
  return { pack, model, corners: geometry.position.length / 4, size: [width, height, depth] };
}

window.photographModels = ({ models, columns, rows, side, isFromAfar }) => {
  const began = performance.now();
  const gallery = carveGallery(isFromAfar);
  const shown = models ? models.flatMap((wanted) => gallery.filter((exhibit) => wanted === exhibit.model || wanted === exhibit.pack || wanted === nameOf(exhibit))) : gallery;
  const backdrop = [packModel(FLOOR, carveBackdrop(0xcabfae, 0).build()), packModel(WALL, carveBackdrop(0xb4bcbc, Math.PI / 2).build())];
  const kit = new Kit(joinKits([...shown.map((exhibit) => packModel(nameOf(exhibit), exhibit.geometry)), ...backdrop]));
  const carved = performance.now();
  const studio = new Studio(kit, side * 2);
  const records = shown.map((exhibit) => describe(exhibit, kit));
  const perSheet = columns * rows;
  const sheets = Array.from({ length: Math.ceil(records.length / perSheet) }, (_, page) => {
    const first = page * perSheet;
    const onSheet = records.slice(first, first + perSheet);
    const sheet = document.createElement("canvas");
    sheet.width = columns * side;
    sheet.height = Math.ceil(onSheet.length / columns) * (side + CAPTION);
    const paint = sheet.getContext("2d")!;
    paint.fillStyle = "#1c2230";
    paint.fillRect(0, 0, sheet.width, sheet.height);
    paint.imageSmoothingQuality = "high";
    onSheet.forEach((record, i) => {
      const [x, y] = [(i % columns) * side, Math.floor(i / columns) * (side + CAPTION)];
      const { picture, metre } = studio.photograph(nameOf(record), shown[first + i]!.paint);
      paint.drawImage(picture, x, y, side, side);
      caption(paint, record, metre, x, y, side);
    });
    return sheet.toDataURL("image/jpeg", 0.92);
  });
  return { sheets, records, carvingMs: carved - began, printingMs: performance.now() - carved };
};
