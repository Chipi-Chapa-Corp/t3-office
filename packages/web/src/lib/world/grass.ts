import * as THREE from "three";
import type { Quad } from "./plan.ts";
import { seeded } from "./random.ts";
import { NOISE_GLSL } from "./surfaces.ts";
import { FOOTFALL_GLSL, footfallUniforms } from "./footfall.ts";
import { WIND_GLSL, windUniforms } from "./wind.ts";

const PATCH = 4;
const MASK_SIZE = 1024;

const BLADES = 1500;
const FULL_WITHIN = 18;
const GROWING_SHARE = 0.3;

export function neededBlades(distance: number): number {
  return BLADES * Math.min(1, ((1 + GROWING_SHARE) * FULL_WITHIN) / distance);
}

export const GRASS_LEVELS = [
  { from: 0, steps: 3 },
  { from: 9, steps: 2 },
  { from: 32, steps: 1 },
  { from: 45, steps: 1 },
  { from: 64, steps: 1 },
  { from: 90, steps: 1 },
  { from: 128, steps: 1 },
].map(({ from, steps }) => ({ from, steps, blades: Math.ceil(neededBlades(from)) }));

export function levelAt(distance: number): number {
  return GRASS_LEVELS.findLastIndex(({ from }) => distance >= from);
}

type Tuft = Pick<THREE.InstancedBufferGeometry, "attributes" | "index">;

function growTuft(steps: number, blades: number): Tuft {
  const rnd = seeded(77);
  const corners = steps * 2 + 1;
  const triangles = steps * 2 - 1;
  const blade = new Float32Array(blades * corners * 4);
  const root = new Float32Array(blades * corners * 4);
  const index = new Uint16Array(blades * triangles * 3);
  const clumps = Array.from({ length: Math.ceil(BLADES / 9) }, () => [rnd() * PATCH, rnd() * PATCH, rnd()] as const);
  for (let i = 0; i < blades; i += 1) {
    const [cx, cz, hue] = clumps[i % clumps.length]!;
    const angle = rnd() * Math.PI * 2;
    const spread = Math.sqrt(rnd()) * 0.2;
    const x = (cx + Math.cos(angle) * spread + PATCH) % PATCH;
    const z = (cz + Math.sin(angle) * spread + PATCH) % PATCH;
    const seed = rnd();
    const first = i * corners;
    for (let corner = 0; corner < corners; corner += 1) {
      const at = (first + corner) * 4;
      const isTip = corner === corners - 1;
      blade[at] = isTip ? 0 : (corner % 2) * 2 - 1;
      blade[at + 1] = Math.floor(corner / 2) / steps;
      blade[at + 2] = angle;
      blade[at + 3] = seed;
      root[at] = x;
      root[at + 1] = z;
      root[at + 2] = hue;
      root[at + 3] = i / BLADES;
    }
    for (let k = 0, to = i * triangles * 3; k < triangles; k += 1, to += 3) {
      const low = first + k - (k % 2);
      index[to] = low;
      index[to + 1] = k % 2 ? low + 3 : low + 1;
      index[to + 2] = k % 2 || k === triangles - 1 ? low + 2 : low + 3;
    }
  }
  return {
    attributes: {
      position: new THREE.BufferAttribute(new Float32Array(blades * corners * 3), 3),
      normal: new THREE.BufferAttribute(new Int8Array(blades * corners * 3), 3),
      blade: new THREE.BufferAttribute(blade, 4),
      root: new THREE.BufferAttribute(root, 4),
    },
    index: new THREE.BufferAttribute(index, 1),
  };
}

export function growPatches(capacity: number): THREE.InstancedBufferGeometry[] {
  const tufts = new Map<number, Tuft>();
  return GRASS_LEVELS.map(({ steps, blades }) => {
    const tuft = tufts.get(steps) ?? growTuft(steps, blades);
    tufts.set(steps, tuft);
    const geometry = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(tuft.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(tuft.index);
    geometry.setDrawRange(0, blades * (steps * 2 - 1) * 3);
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    cells.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("cell", cells);
    geometry.instanceCount = 0;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    return geometry;
  });
}

const grassUniforms = {
  uMask: { value: null as THREE.Texture | null },
  uMaskArea: { value: new THREE.Vector4() },
  uGround: { value: 0 },
};

const VERTEX = `
#include <common>
attribute vec4 blade;
attribute vec4 root;
attribute vec2 cell;
uniform sampler2D uMask;
uniform vec4 uMaskArea;
uniform float uGround;
varying vec3 vBlade;
${WIND_GLSL}
${FOOTFALL_GLSL}
${NOISE_GLSL}
`;

const BEGIN = `
float turn = floor(hash21(cell + 0.5) * 4.0) * 1.570796;
mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
vec2 spot = (cell + 0.5) * ${PATCH}.0 + spin * (root.xy - ${PATCH / 2}.0);
vec4 mask = textureLod(uMask, (spot - uMaskArea.xy) * uMaskArea.zw, 0.0);
float t = blade.y;
float seed = blade.w;
float clump = softNoise(spot * 0.55 + 3.0);
float tall = mask.r * (0.55 + 0.75 * clump) * (0.6 + 0.7 * seed);
float reach = 0.17 + 0.42 * mask.g * smoothstep(0.35, 0.8, clump);
float height = tall * (0.2 + reach);
float keep = step(0.16, mask.r) * step(hash21(spot * 3.1), 0.25 + mask.r);
float share = ${FULL_WITHIN}.0 / distance(cameraPosition, vec3(spot.x, uGround, spot.y));
keep *= clamp((share * ${1 + GROWING_SHARE} - root.w) / (share * ${GROWING_SHARE}), 0.0, 1.0);
height *= keep * pow(min(1.0, share), -0.35);
float width = keep * 0.026 * (1.0 - t * 0.55) * (0.8 + 0.5 * seed) / min(1.0, share * ${1 + GROWING_SHARE / 2});
float facing = blade.z + turn;
vec2 side = vec2(cos(facing + 1.57), sin(facing + 1.57));
vec2 lean = vec2(cos(facing), sin(facing)) * (0.22 + 0.5 * seed);
vec3 wind = swayAt(spot, seed) * 0.62;
vec2 parted = share > 1.0 ? partAround(vec3(spot.x, uGround, spot.y), 0.85).xy : vec2(0.0);
float pressed = min(1.0, length(parted));
vec2 push = parted * 1.3;
float bend = pow(t, 1.6);
vec3 transformed = vec3(spot.x, uGround, spot.y);
transformed.xz += side * blade.x * width + (lean + wind.xz + push) * bend * height;
transformed.y += t * height * (1.0 - pressed * 0.6) * (1.0 - 0.2 * bend * dot(lean + wind.xz, lean + wind.xz));
vec3 low = lawnTone(spot) * 0.62;
vec3 high = lawnTone(spot + 1.3) * 1.42 + vec3(0.05, 0.05, 0.0);
high = mix(high, vec3(0.50, 0.66, 0.20), root.z * 0.35);
high = mix(high, vec3(0.80, 0.62, 0.26), step(0.93, hash21(vec2(seed, root.z) * 91.0)) * 0.7);
float gleam = gustAt(spot);
vBlade = mix(low, high, t * (0.75 + 0.25 * clump)) * (0.94 + gleam * 0.18 * t);
`;

const NORMAL = `
vec3 objectNormal = normalize(vec3(cos(blade.z) * 0.28, 1.0, sin(blade.z) * 0.28));
`;

export const grassMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
grassMaterial.customProgramCacheKey = () => "world-grass";
grassMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, grassUniforms, windUniforms, footfallUniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", VERTEX)
    .replace("#include <beginnormal_vertex>", NORMAL)
    .replace("#include <begin_vertex>", BEGIN);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vBlade;")
    .replace("#include <color_fragment>", "diffuseColor.rgb = vBlade;")
    .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;");
};

const frustum = new THREE.Frustum();
const viewProjection = new THREE.Matrix4();
const box = new THREE.Box3();

export type MaskPainter = (context: CanvasRenderingContext2D) => void;

export class Grass {
  readonly root = new THREE.Group();
  readonly #levels: readonly { readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; readonly cells: THREE.InstancedBufferAttribute }[];
  readonly #area: Quad;
  readonly #ground: number;
  readonly #mask: THREE.CanvasTexture;
  readonly #lawnCells: Uint8Array;
  readonly #columns: number;
  readonly #seen = new THREE.Matrix4();

  constructor(area: Quad, ground: number, paint: MaskPainter) {
    this.#area = area;
    this.#ground = ground;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = MASK_SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.scale(MASK_SIZE / (area.x1 - area.x0), MASK_SIZE / (area.z1 - area.z0));
    context.translate(-area.x0, -area.z0);
    paint(context);
    this.#columns = Math.ceil((area.x1 - area.x0) / PATCH) + 1;
    this.#lawnCells = this.#findLawn(context);
    this.#mask = new THREE.CanvasTexture(canvas);
    this.#mask.flipY = false;
    this.#mask.generateMipmaps = false;
    this.#mask.minFilter = THREE.LinearFilter;
    grassUniforms.uMask.value = this.#mask;
    grassUniforms.uMaskArea.value.set(area.x0, area.z0, 1 / (area.x1 - area.x0), 1 / (area.z1 - area.z0));
    grassUniforms.uGround.value = ground;
    const lawnCount = this.#lawnCells.reduce((sum, isLawn) => sum + isLawn, 0);
    this.#levels = growPatches(lawnCount).map((geometry) => {
      const mesh = new THREE.Mesh(geometry, grassMaterial);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.sharedMaterial = true;
      this.root.add(mesh);
      return { mesh, cells: geometry.attributes.cell as THREE.InstancedBufferAttribute };
    });
  }

  #findLawn(context: CanvasRenderingContext2D): Uint8Array {
    const { data } = context.getImageData(0, 0, MASK_SIZE, MASK_SIZE);
    const rows = Math.ceil((this.#area.z1 - this.#area.z0) / PATCH) + 1;
    const cells = new Uint8Array(this.#columns * rows);
    const firstX = Math.floor(this.#area.x0 / PATCH);
    const firstZ = Math.floor(this.#area.z0 / PATCH);
    const unitX = (this.#area.x1 - this.#area.x0) / MASK_SIZE;
    const unitZ = (this.#area.z1 - this.#area.z0) / MASK_SIZE;
    for (let j = 0; j < MASK_SIZE; j += 2) {
      for (let i = 0; i < MASK_SIZE; i += 2) {
        if (data[(j * MASK_SIZE + i) * 4]! < 48) continue;
        const column = Math.floor((this.#area.x0 + i * unitX) / PATCH) - firstX;
        const row = Math.floor((this.#area.z0 + j * unitZ) / PATCH) - firstZ;
        cells[row * this.#columns + column] = 1;
      }
    }
    return cells;
  }

  update(camera: THREE.PerspectiveCamera): void {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (viewProjection.equals(this.#seen)) return;
    this.#seen.copy(viewProjection);
    frustum.setFromProjectionMatrix(viewProjection);
    const counts = this.#levels.map(() => 0);
    const rows = this.#lawnCells.length / this.#columns;
    const firstX = Math.floor(this.#area.x0 / PATCH);
    const firstZ = Math.floor(this.#area.z0 / PATCH);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < this.#columns; column += 1) {
        if (this.#lawnCells[row * this.#columns + column] === 0) continue;
        const x = (firstX + column) * PATCH;
        const z = (firstZ + row) * PATCH;
        box.min.set(x - 0.3, this.#ground, z - 0.3);
        box.max.set(x + PATCH + 0.3, this.#ground + 0.8, z + PATCH + 0.3);
        if (!frustum.intersectsBox(box)) continue;
        const level = levelAt(box.distanceToPoint(camera.position));
        this.#levels[level]!.cells.setXY(counts[level]!, firstX + column, firstZ + row);
        counts[level]! += 1;
      }
    }
    this.#levels.forEach(({ mesh, cells }, level) => {
      const count = counts[level]!;
      mesh.geometry.instanceCount = count;
      mesh.visible = count > 0;
      cells.clearUpdateRanges();
      cells.addUpdateRange(0, count * 2);
      cells.needsUpdate = count > 0;
    });
  }

  dispose(): void {
    this.#mask.dispose();
    for (const { mesh } of this.#levels) mesh.geometry.dispose();
  }
}
