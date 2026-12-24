import * as THREE from "three";
import { type FlapMessage, changeFlapMessage, layoutFlapText } from "./flapText.ts";

export interface FlapBoardSpec {
  readonly id: string;
  readonly zoneId: string;
  title: string;
  colorHex: number;
  readonly x: number;
  y: number;
  readonly z: number;
  readonly align: "start" | "center";
  hang: "below" | "above";
  readonly maxColumns: number;
  readonly maxRows: number;
}

export interface FlapBoards {
  readonly root: THREE.Group;
  setTitle(id: string, title: string): void;
  standHangingBoardsOn(y: number): void;
  setStatusColor(zoneId: string, hex: number): void;
  update(): void;
}

export const FLAP_WIDTH = 0.26;
const FLAP_FONT = '"Nunito Sans Variable"';
const FLAP_HEIGHT = 0.42;
const FRAME = 0.075;
const FRAME_DEPTH = 0.2;
const CORE_DEPTH = 0.12;
const LAMP = 0.08;
const STEP_SECONDS = 0.075;
const GRID = 16;
const GLYPH_WIDTH = 72;
const GLYPH_HEIGHT = 120;
const SHUFFLE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЫЭЮЯ0123456789";

export async function loadFlapFont(): Promise<void> {
  try {
    await document.fonts.load(`850 1rem ${FLAP_FONT}`, "AaЯя");
  } catch (error) {
    console.warn("Task boards use the system font", error);
  }
}

const messages = new Map<string, FlapMessage>();
const clock = { value: 0 };
const now = () => performance.now() / 1000;

class GlyphSheet {
  readonly texture: THREE.CanvasTexture;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #indexByGlyph = new Map<string, number>([[" ", 0]]);

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = GRID * GLYPH_WIDTH;
    canvas.height = GRID * GLYPH_HEIGHT;
    this.#ctx = canvas.getContext("2d")!;
    this.#ctx.font = `850 ${GLYPH_HEIGHT * 0.86}px ${FLAP_FONT}, system-ui, sans-serif`;
    this.#ctx.textAlign = "center";
    this.#ctx.textBaseline = "alphabetic";
    this.#ctx.fillStyle = "#fff1d2";
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 8;
    for (const glyph of SHUFFLE_GLYPHS) this.index(glyph);
  }

  index(glyph: string): number {
    const known = this.#indexByGlyph.get(glyph);
    if (known !== undefined) return known;
    const index = this.#indexByGlyph.size;
    if (index >= GRID * GRID) return 0;
    this.#indexByGlyph.set(glyph, index);
    const ctx = this.#ctx;
    ctx.save();
    ctx.translate(((index % GRID) + 0.5) * GLYPH_WIDTH, (Math.floor(index / GRID) + 0.8) * GLYPH_HEIGHT);
    ctx.scale(Math.min(1, (GLYPH_WIDTH * 0.8) / ctx.measureText(glyph).width), 1);
    ctx.fillText(glyph, 0, 0);
    ctx.restore();
    this.texture.needsUpdate = true;
    return index;
  }
}

let sharedSheet: GlyphSheet | null = null;
let sharedFlapMaterial: THREE.MeshStandardMaterial | null = null;

function createFlapMaterial(sheet: GlyphSheet): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => "flap_board_v1";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFlapTime = clock;
    shader.uniforms.uGlyphs = { value: sheet.texture };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aPart;
attribute vec4 aFlip;
uniform float uFlapTime;
varying vec2 vCell;
varying float vGlyph;
varying float vShade;
float flapGlyph( float turn ) {
  if ( turn <= 0.0 ) return aFlip.x;
  if ( turn >= aFlip.w ) return aFlip.y;
  float noise = fract( sin( dot( vec3( instanceMatrix[ 3 ].xy, turn ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 );
  return 1.0 + floor( noise * ${SHUFFLE_GLYPHS.length.toFixed(1)} );
}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
float flapTime = clamp( ( uFlapTime - aFlip.z ) / ${STEP_SECONDS}, 0.0, aFlip.w );
float flapTurn = floor( flapTime );
float flapSwing = flapTime - flapTurn;
float flapAngle = flapSwing * flapSwing * PI;
bool flapIsOver = flapAngle > PI * 0.5;
float flapOld = flapGlyph( flapTurn );
float flapNew = flapGlyph( flapTurn + 1.0 );
vCell = position.xy / vec2( ${FLAP_WIDTH}, ${FLAP_HEIGHT} );
vGlyph = aPart < 0.5 ? flapNew : flapOld;
vShade = aPart > 0.5 && ! flapIsOver ? 1.0 - 0.35 * sin( flapAngle ) : 1.0;
if ( aPart > 1.5 ) {
  if ( flapIsOver ) {
    vCell.y = - vCell.y;
    vGlyph = flapNew;
  }
  objectNormal = vec3( 0.0, - sin( flapAngle ), cos( flapAngle ) );
}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
if ( aPart > 1.5 ) transformed = vec3( position.x, position.y * cos( flapAngle ), position.y * sin( flapAngle ) + 0.006 );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform sampler2D uGlyphs;
varying vec2 vCell;
varying float vGlyph;
varying float vShade;`,
      )
      .replace(
        "#include <map_fragment>",
        `float glyphIndex = floor( vGlyph + 0.5 );
vec2 glyphCell = vec2( mod( glyphIndex, ${GRID.toFixed(1)} ), floor( glyphIndex / ${GRID.toFixed(1)} ) );
vec4 glyph = texture2D( uGlyphs, ( glyphCell + vec2( vCell.x + 0.5, 0.5 - vCell.y ) ) / ${GRID.toFixed(1)} );
vec2 flapPoint = vCell * vec2( ${FLAP_WIDTH}, ${FLAP_HEIGHT} );
vec2 flapEdge = abs( flapPoint ) - vec2( ${FLAP_WIDTH / 2 - 0.042}, ${FLAP_HEIGHT / 2 - 0.042} );
float flapDistance = length( max( flapEdge, 0.0 ) ) - 0.03;
float flapSoft = max( fwidth( flapPoint.y ), 0.002 );
float flapBody = 1.0 - smoothstep( - flapSoft, flapSoft, flapDistance );
float flapSlit = max( smoothstep( 0.004, 0.006 + flapSoft, abs( flapPoint.y ) ), smoothstep( 0.006, 0.016, flapSoft ) );
float flapLight = vCell.y > 0.0 ? mix( 0.86, 1.12, vCell.y * 2.0 ) : mix( 1.06, 0.84, - vCell.y * 2.0 );
vec3 flapColor = mix( vec3( 0.026, 0.041, 0.078 ) * flapLight, glyph.rgb / max( glyph.a, 0.001 ), glyph.a );
diffuseColor.rgb = mix( vec3( 0.005, 0.007, 0.012 ), flapColor, flapBody * flapSlit ) * vShade;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * glyph.a * 0.4;`,
      );
  };
  return material;
}

function createFlapGeometry(): THREE.InstancedBufferGeometry {
  const halfW = FLAP_WIDTH / 2;
  const halfH = FLAP_HEIGHT / 2;
  const positions: number[] = [];
  const parts: number[] = [];
  const indices: number[] = [];
  for (const [part, bottom, top] of [[0, 0, halfH], [1, -halfH, 0], [2, 0, halfH]] as const) {
    const first = parts.length;
    positions.push(-halfW, bottom, 0, halfW, bottom, 0, halfW, top, 0, -halfW, top, 0);
    parts.push(part, part, part, part);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(parts.flatMap(() => [0, 0, 1]), 3));
  geometry.setAttribute("aPart", new THREE.Float32BufferAttribute(parts, 1));
  geometry.setIndex(indices);
  return geometry;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function buildBoxes(boxes: readonly Box[], material: THREE.Material, castShadow: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(UNIT_BOX, material, boxes.length);
  mesh.userData.sharedGeometry = true;
  mesh.userData.sharedMaterial = true;
  mesh.castShadow = castShadow;
  const matrix = new THREE.Matrix4();
  boxes.forEach((box, index) => {
    mesh.setMatrixAt(index, matrix.makeScale(box.sx, box.sy, box.sz).setPosition(box.x, box.y, box.z));
  });
  return mesh;
}

const CORE_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.8 });

interface BoardMeshes {
  readonly root: THREE.Group;
  readonly lamps: THREE.InstancedMesh;
  readonly flips: THREE.InstancedBufferAttribute;
  readonly cellsByZone: ReadonlyMap<string, readonly number[]>;
  dispose(): void;
}

function buildBoardMeshes(
  specs: readonly FlapBoardSpec[],
  frameMaterial: THREE.Material,
  lampMaterial: THREE.Material,
): BoardMeshes {
  sharedSheet ??= new GlyphSheet();
  sharedFlapMaterial ??= createFlapMaterial(sharedSheet);
  const sheet = sharedSheet;

  const cores: Box[] = [];
  const frames: Box[] = [];
  const lamps: Box[] = [];
  const cells: THREE.Matrix4[] = [];
  const flips: number[] = [];
  const cellsByZone = new Map<string, number[]>();
  const turnAround = new THREE.Matrix4().makeRotationY(Math.PI);

  for (const spec of specs) {
    const text = layoutFlapText(spec.title, spec.maxColumns, spec.maxRows);
    const message = changeFlapMessage(messages.get(spec.id), text, clock.value);
    messages.set(spec.id, message);
    const columns = Math.max(...text.map((line) => line.length));
    const innerW = columns * FLAP_WIDTH;
    const innerH = text.length * FLAP_HEIGHT;
    const width = innerW + FRAME * 2;
    const height = innerH + FRAME * 2;
    const { z } = spec;
    const x = spec.align === "start" ? spec.x + width / 2 : spec.x;
    const y = spec.hang === "below" ? spec.y - height / 2 : spec.y + height / 2;
    const lampY = y + (spec.hang === "below" ? -1 : 1) * (height + LAMP) / 2;

    cores.push({ x, y, z, sx: innerW, sy: innerH, sz: CORE_DEPTH });
    for (const side of [-1, 1]) {
      frames.push(
        { x, y: y + (side * (innerH + FRAME)) / 2, z, sx: width, sy: FRAME, sz: FRAME_DEPTH },
        { x: x + (side * (innerW + FRAME)) / 2, y, z, sx: FRAME, sy: innerH, sz: FRAME_DEPTH },
      );
    }
    lamps.push({ x, y: lampY, z, sx: width, sy: LAMP, sz: FRAME_DEPTH + 0.02 });

    const zoneCells = cellsByZone.get(spec.zoneId) ?? [];
    cellsByZone.set(spec.zoneId, zoneCells);
    for (let row = 0; row < text.length; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const glyph = sheet.index(text[row]![column] ?? " ");
        const before = sheet.index(message.previous[row]?.[column] ?? " ");
        const turns = glyph === before ? 0 : 4 + ((column * 7 + row * 5) % 5);
        for (const side of [1, -1]) {
          const cell = new THREE.Matrix4().makeTranslation(
            x + side * ((column + 0.5) * FLAP_WIDTH - innerW / 2),
            y + innerH / 2 - (row + 0.5) * FLAP_HEIGHT,
            z + side * (CORE_DEPTH / 2 + 0.008),
          );
          zoneCells.push(cells.length);
          cells.push(side === 1 ? cell : cell.multiply(turnAround));
          flips.push(before, glyph, message.changedAt + column * 0.03 + row * 0.09, turns);
        }
      }
    }
  }

  const coreMesh = buildBoxes(cores, CORE_MATERIAL, false);
  const frameMesh = buildBoxes(frames, frameMaterial, true);
  const lampMesh = buildBoxes(lamps, lampMaterial, false);
  const color = new THREE.Color();
  specs.forEach((spec, index) => lampMesh.setColorAt(index, color.setHex(spec.colorHex)));

  const geometry = createFlapGeometry();
  const flipAttribute = new THREE.InstancedBufferAttribute(new Float32Array(flips), 4);
  geometry.setAttribute("aFlip", flipAttribute);
  const flaps = new THREE.InstancedMesh(geometry, sharedFlapMaterial, cells.length);
  flaps.userData.sharedMaterial = true;
  cells.forEach((matrix, index) => flaps.setMatrixAt(index, matrix));

  const parts = [coreMesh, frameMesh, lampMesh, flaps];
  return {
    root: new THREE.Group().add(...parts),
    lamps: lampMesh,
    flips: flipAttribute,
    cellsByZone,
    dispose() {
      geometry.dispose();
      for (const part of parts) part.dispose();
    },
  };
}

export function buildFlapBoards(
  specs: readonly FlapBoardSpec[],
  frameMaterial: THREE.Material,
  lampMaterial: THREE.Material,
): FlapBoards {
  clock.value = now();
  const specById = new Map(specs.map((spec) => [spec.id, spec]));
  for (const id of messages.keys()) if (!specById.has(id)) messages.delete(id);

  const root = new THREE.Group();
  const color = new THREE.Color();
  let meshes = buildBoardMeshes(specs, frameMaterial, lampMaterial);
  let isStale = false;
  root.add(meshes.root);

  return {
    root,
    setTitle(id, title) {
      const spec = specById.get(id);
      if (!spec || spec.title === title) return;
      spec.title = title;
      isStale = true;
    },
    standHangingBoardsOn(y) {
      for (const spec of specs) {
        if (spec.hang === "above") continue;
        spec.hang = "above";
        spec.y = y;
        isStale = true;
      }
    },
    setStatusColor(zoneId, hex) {
      specs.forEach((spec, index) => {
        if (spec.zoneId !== zoneId) return;
        spec.colorHex = hex;
        meshes.lamps.setColorAt(index, color.setHex(hex));
        meshes.lamps.instanceColor!.needsUpdate = true;
      });
      const { flips } = meshes;
      meshes.cellsByZone.get(zoneId)?.forEach((index, order) => {
        const glyph = flips.getY(index);
        if (glyph !== 0) flips.setXYZW(index, glyph, glyph, clock.value + (order % 48) * 0.012, 3);
      });
      flips.needsUpdate = true;
    },
    update() {
      clock.value = now();
      if (!isStale) return;
      isStale = false;
      root.remove(meshes.root);
      meshes.dispose();
      meshes = buildBoardMeshes(specs, frameMaterial, lampMaterial);
      root.add(meshes.root);
    },
  };
}
