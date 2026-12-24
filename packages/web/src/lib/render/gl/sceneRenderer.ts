import * as THREE from "three";
import { DrawBatch } from "../drawBatch.ts";
import { countLights, FrameBlock, type FrameSurroundings, type SceneLights } from "./frameBlock.ts";
import { GeometryStore } from "./geometryStore.ts";
import { GlState, type WebGL } from "./glState.ts";
import { readerOf } from "./materialReaders.ts";
import { openContext } from "./openContext.ts";
import { SceneProgram } from "./program.ts";
import { reflectanceTable } from "./reflectance.ts";
import { describeShader, hasBatchColors, isLitMaterial, type RawShader } from "./shaderSource.ts";
import { simpleLookOf, simplify } from "./simpleLook.ts";
import { TargetStore } from "./targets.ts";
import { TextureStore } from "./textures.ts";
import type { UniformSlot, UniformValue } from "./uniforms.ts";

export type Drawable = THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;

interface MultiDraw {
  multiDrawElementsWEBGL(
    mode: number,
    counts: Int32Array,
    countsOffset: number,
    type: number,
    offsets: Int32Array,
    offsetsOffset: number,
    drawCount: number,
  ): void;
}

interface KitDraws {
  readonly _multiDrawStarts: Int32Array;
  readonly _multiDrawCounts: Int32Array;
  readonly _multiDrawCount: number;
  readonly _matricesTexture: THREE.Texture;
  readonly _indirectTexture: THREE.Texture;
  readonly _colorsTexture: THREE.Texture | null;
}

type Uniforms = Record<string, { value: unknown }>;

interface TextureSource {
  readonly unit: number;
  readonly target: number;
  read(object: Drawable): THREE.Texture | null;
}

interface Skin {
  readonly program: SceneProgram;
  readonly uniforms: Uniforms;
  binding: SkinBinding | null;
}

interface SkinBinding {
  readonly values: readonly { readonly slot: UniformSlot; read(): UniformValue }[];
  readonly textures: readonly TextureSource[];
  readonly modelMatrix: UniformSlot | null;
  readonly normalMatrix: UniformSlot | null;
  readonly receiveShadow: UniformSlot | null;
  readonly center: UniformSlot | null;
  readonly firstDraw: UniformSlot | null;
  readonly drawIndex: UniformSlot | null;
}

interface MaterialSkins {
  readonly version: number;
  readonly byShape: Map<string, Skin>;
}

interface Look {
  readonly material: THREE.Material;
  readonly version: number;
  readonly geometry: THREE.BufferGeometry;
  readonly variant: number;
  readonly hasInstanceColors: boolean;
  readonly skin: Skin;
}

interface DrawCall {
  object: Drawable;
  material: THREE.Material;
  group: THREE.GeometryGroup | null;
  groupOrder: number;
  depth: number;
}

const SHADER_IDS: Readonly<Record<string, "basic" | "lambert" | "standard" | "physical" | "points" | "sprite" | "depth">> = {
  MeshBasicMaterial: "basic",
  MeshLambertMaterial: "lambert",
  MeshStandardMaterial: "physical",
  MeshPhysicalMaterial: "physical",
  LineBasicMaterial: "basic",
  PointsMaterial: "points",
  SpriteMaterial: "sprite",
  MeshDepthMaterial: "depth",
};

const SHADOW_SIDES: Readonly<Record<THREE.Side, THREE.Side>> = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

const EMPTY_SCENE = new THREE.Scene();
const SHADOW_VARIANT_TARGET = new THREE.WebGLRenderTarget(1, 1);
const OBJECT_UNIFORMS: ReadonlySet<string> = new Set(["modelMatrix", "normalWorldMatrix", "receiveShadow", "center", "firstDraw", "_gl_DrawID"]);
const NO_LIGHTS: SceneLights = { directional: [], point: [], hemisphere: [], shadowed: [], ambient: [] };
const NO_TURN = new THREE.Euler();
const NO_GROUPS: readonly THREE.GeometryGroup[] = [];
const depthPoint = new THREE.Vector4();
const viewProjection = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const normalMatrix = new THREE.Matrix3();

function compareOpaque(a: DrawCall, b: DrawCall): number {
  return (
    a.groupOrder - b.groupOrder ||
    a.object.renderOrder - b.object.renderOrder ||
    a.material.id - b.material.id ||
    Number(a.object instanceof THREE.InstancedMesh) - Number(b.object instanceof THREE.InstancedMesh) ||
    a.depth - b.depth ||
    a.object.id - b.object.id
  );
}

function compareTransparent(a: DrawCall, b: DrawCall): number {
  return (
    a.groupOrder - b.groupOrder ||
    a.object.renderOrder - b.object.renderOrder ||
    b.depth - a.depth ||
    a.object.id - b.object.id
  );
}

function isDrawable(object: THREE.Object3D): object is Drawable {
  return (
    object instanceof THREE.Mesh ||
    object instanceof THREE.Line ||
    object instanceof THREE.Points ||
    object instanceof THREE.Sprite
  );
}

function isDrawn(material: THREE.Material): boolean {
  return material.visible && (material.colorWrite || material.depthWrite);
}

function drawsOf(object: Drawable): KitDraws {
  return object as unknown as KitDraws;
}

function hasInstanceColors(object: THREE.Object3D): boolean {
  return object instanceof THREE.InstancedMesh && object.instanceColor !== null;
}

function describeShape(object: Drawable): string {
  const { attributes } = object.geometry as THREE.BufferGeometry;
  return [
    object.type,
    object instanceof THREE.InstancedMesh,
    object instanceof DrawBatch,
    object instanceof THREE.BatchedMesh,
    hasBatchColors(object),
    hasInstanceColors(object),
    "normal" in attributes,
    "uv" in attributes,
    "tangent" in attributes,
    attributes.color?.itemSize,
  ].join();
}

function isMirrored({ matrixWorld: { elements: m } }: THREE.Object3D): boolean {
  return (
    m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) -
      m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) +
      m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!) <
    0
  );
}

function instancesOf(object: Drawable): number | null {
  if (object instanceof THREE.InstancedMesh) return object.count;
  const geometry = object.geometry as THREE.BufferGeometry;
  if (!(geometry instanceof THREE.InstancedBufferGeometry)) return null;
  if (geometry.instanceCount !== Infinity) return geometry.instanceCount;
  return Math.min(
    ...Object.values(geometry.attributes).map((attribute) =>
      attribute instanceof THREE.InstancedBufferAttribute ? attribute.count * attribute.meshPerAttribute : Infinity,
    ),
  );
}

function depthFunctionOf(gl: WebGL, depthFunction: THREE.DepthModes): number {
  return gl.NEVER + [0, 7, 1, 3, 2, 6, 4, 5][depthFunction]!;
}

class DrawList {
  readonly #calls: DrawCall[] = [];
  readonly #active: DrawCall[] = [];
  #length = 0;

  clear(): void {
    this.#length = 0;
  }

  push(object: Drawable, material: THREE.Material, group: THREE.GeometryGroup | null, groupOrder: number, depth: number): void {
    let call = this.#calls[this.#length];
    if (call) {
      call.object = object;
      call.material = material;
      call.group = group;
      call.groupOrder = groupOrder;
      call.depth = depth;
    } else {
      call = { object, material, group, groupOrder, depth };
      this.#calls.push(call);
    }
    this.#length += 1;
  }

  sorted(compare: (a: DrawCall, b: DrawCall) => number): readonly DrawCall[] {
    const active = this.#active;
    active.length = this.#length;
    for (let i = 0; i < this.#length; i += 1) active[i] = this.#calls[i]!;
    return active.sort(compare);
  }
}

export class SceneRenderer {
  readonly domElement: HTMLCanvasElement;
  readonly shadowMap = { needsUpdate: true };
  readonly xr = { enabled: false };
  readonly coordinateSystem = THREE.WebGLCoordinateSystem;
  readonly reversedDepthBuffer = false;
  toneMapping: THREE.ToneMapping = THREE.NoToneMapping;
  toneMappingExposure = 1;
  autoClear = false;
  autoClearColor = true;
  autoClearDepth = true;
  autoClearStencil = false;

  readonly #gl: WebGL;
  readonly #state: GlState;
  readonly #textures: TextureStore;
  readonly #targets: TargetStore;
  readonly #geometries: GeometryStore;
  readonly #multiDraw: MultiDraw | null;
  readonly #programs = new Map<string, SceneProgram>();
  readonly #programList: SceneProgram[] = [];
  readonly #skins = new WeakMap<THREE.Material, MaterialSkins>();
  readonly #looks = new WeakMap<Drawable, Look[]>();
  readonly #variants = new Map<string, number>();
  readonly #blocks = new Map<THREE.Camera, FrameBlock>();
  readonly #opaque = new DrawList();
  readonly #transparent = new DrawList();
  readonly #casters: THREE.Object3D[] = [];
  readonly #depthMaterials = new Map<THREE.Side, THREE.MeshDepthMaterial>();
  readonly #cutoutDepthMaterials = new WeakMap<THREE.Material, THREE.MeshDepthMaterial>();
  readonly #clearColor = new THREE.Color(0x000000);
  readonly #loss: WEBGL_lose_context;
  #isLost = false;
  #pixelRatio = 1;
  #width = 0;
  #height = 0;
  #target: THREE.WebGLRenderTarget | null = null;
  #layer = 0;
  #level = 0;
  #surroundings: FrameSurroundings = this.#describeSurroundings(null, NO_LIGHTS);
  #environment: THREE.Texture | null = null;
  #variant = 0;
  look: "full" | "simple" = "full";

  constructor(options: { readonly powerPreference: WebGLPowerPreference }) {
    this.domElement = document.createElement("canvas");
    this.domElement.style.display = "block";
    const gl = openContext(this.domElement, options.powerPreference);
    if (!gl) throw new Error("WebGL 2 is not available");
    this.domElement.addEventListener("webglcontextlost", () => (this.#isLost = true));
    this.#gl = gl;
    this.#loss = gl.getExtension("WEBGL_lose_context")!;
    this.#multiDraw = gl.getExtension("WEBGL_multi_draw") as MultiDraw | null;
    this.#state = new GlState(gl);
    this.#textures = new TextureStore(this.#state);
    this.#targets = new TargetStore(this.#state, this.#textures);
    this.#geometries = new GeometryStore(this.#state);
  }

  get programs(): readonly SceneProgram[] {
    return this.#programList;
  }

  get maxAnisotropy(): number {
    return this.#textures.maxAnisotropy;
  }

  getContext(): WebGL {
    return this.#gl;
  }

  getPixelRatio(): number {
    return this.#pixelRatio;
  }

  setPixelRatio(ratio: number): void {
    this.#pixelRatio = ratio;
    this.#resize();
  }

  setSize(width: number, height: number): void {
    this.#width = width;
    this.#height = height;
    this.domElement.style.width = `${width}px`;
    this.domElement.style.height = `${height}px`;
    this.#resize();
  }

  getRenderTarget(): THREE.WebGLRenderTarget | null {
    return this.#target;
  }

  getActiveCubeFace(): number {
    return this.#layer;
  }

  getActiveMipmapLevel(): number {
    return this.#level;
  }

  getClearColor(target: THREE.Color): THREE.Color {
    return target.copy(this.#clearColor);
  }

  setRenderTarget(target: THREE.WebGLRenderTarget | null, layer = 0, level = 0): void {
    this.#target = target;
    this.#layer = layer;
    this.#level = level;
    if (target) this.#targets.bind(target, layer, level);
    else this.#state.bindFramebuffer(null);
    this.#applyViewport();
  }

  initTexture(texture: THREE.Texture): void {
    this.#textures.initialize(texture);
  }

  copyToLayer(picture: THREE.Texture, array: THREE.DataArrayTexture, layer: number): void {
    this.#textures.copyToLayer(picture, array, layer);
  }

  refreshMipmaps(array: THREE.DataArrayTexture): void {
    this.#textures.refreshMipmaps(array);
  }

  clear(color = true, depth = true): void {
    const { r, g, b } = this.#clearColor;
    this.#clear(color, depth, r, g, b, 1);
  }

  render(scene: THREE.Object3D, camera: THREE.Camera): void {
    if (this.#isLost) return;
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    const lights = this.#collect(scene, camera);
    if (scene instanceof THREE.Scene) {
      if (this.shadowMap.needsUpdate && this.look === "full") this.#drawShadows(camera, lights);
      this.#refreshTables(scene.children);
      const { background } = scene;
      if (background instanceof THREE.Color) this.#clear(true, true, background.r, background.g, background.b, 1);
      else if (this.autoClear) this.clear(this.autoClearColor, this.autoClearDepth);
    } else if (this.autoClear) this.clear(this.autoClearColor, this.autoClearDepth);
    this.#enterScene(scene, lights);
    this.#blockOf(camera).write(camera, this.#surroundings);
    for (const call of this.#opaque.sorted(compareOpaque)) this.#draw(call.object, call.material, call.group, camera);
    for (const call of this.#transparent.sorted(compareTransparent)) this.#draw(call.object, call.material, call.group, camera);
    if (this.#target && this.#level === 0) this.#targets.finish(this.#target);
  }

  compile(root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Object3D = root): void {
    this.#visitLooks(root, camera, scene, (object, material) => this.#skinOf(object, material));
  }

  missingShaders(root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Object3D): readonly RawShader[] {
    const missing = new Map<string, RawShader>();
    this.#visitLooks(root, camera, scene, (object, material) => {
      const { key, assemble } = this.#describe(object, material, this.#bodyOf(material).body);
      if (!this.#programs.has(key) && !missing.has(key)) missing.set(key, assemble());
    });
    return [...missing.values()];
  }

  #visitLooks(
    root: THREE.Object3D,
    camera: THREE.Camera,
    scene: THREE.Object3D,
    visit: (object: Drawable, material: THREE.Material) => void,
  ): void {
    const lights = this.#sortLights(this.#findLights(scene));
    this.#enterScene(scene, lights);
    root.traverse((object) => {
      if (!isDrawable(object)) return;
      if (object.layers.test(camera.layers)) {
        for (const material of [object.material].flat().filter(isDrawn)) if (!this.#isLeftOut(material)) visit(object, material);
      }
      if (object.castShadow && this.look === "full") this.#visitShadow(object, visit);
    });
  }

  dispose(): void {
    for (const program of this.#programs.values()) program.dispose();
    for (const block of this.#blocks.values()) block.dispose();
    for (const material of this.#depthMaterials.values()) material.dispose();
    this.#targets.dispose();
    this.#textures.dispose();
    this.#geometries.dispose();
    this.#programs.clear();
    this.#programList.length = 0;
    this.#blocks.clear();
    this.#loss.loseContext();
  }

  #resize(): void {
    this.domElement.width = Math.floor(this.#width * this.#pixelRatio);
    this.domElement.height = Math.floor(this.#height * this.#pixelRatio);
    this.#applyViewport();
  }

  #applyViewport(): void {
    const target = this.#target;
    if (!target) {
      const { width, height } = this.domElement;
      this.#state.setViewport(0, 0, width, height);
      this.#state.setScissor(false, 0, 0, 0, 0);
      return;
    }
    const { viewport, scissor } = target;
    this.#state.setViewport(viewport.x, viewport.y, viewport.z, viewport.w);
    this.#state.setScissor(target.scissorTest, scissor.x, scissor.y, scissor.z, scissor.w);
  }

  #clear(color: boolean, depth: boolean, r: number, g: number, b: number, a: number): void {
    const { gl } = this.#state;
    this.#state.setColorMask(true);
    this.#state.setDepth(true, true, gl.LEQUAL);
    this.#state.setClearColor(r, g, b, a);
    gl.clear((color ? gl.COLOR_BUFFER_BIT : 0) | (depth ? gl.DEPTH_BUFFER_BIT : 0));
  }

  #blockOf(camera: THREE.Camera): FrameBlock {
    let block = this.#blocks.get(camera);
    if (!block) {
      block = new FrameBlock(this.#state);
      this.#blocks.set(camera, block);
    }
    return block;
  }

  #describeSurroundings(scene: THREE.Scene | null, lights: SceneLights): FrameSurroundings {
    return {
      lights,
      fog: scene ? (scene.fog as THREE.Fog | null) : null,
      environmentIntensity: scene ? scene.environmentIntensity : 1,
      environmentRotation: scene ? scene.environmentRotation : NO_TURN,
      exposure: this.toneMappingExposure,
    };
  }

  #enterScene(root: THREE.Object3D, lights: SceneLights): void {
    const scene = root instanceof THREE.Scene ? root : null;
    this.#surroundings = this.#describeSurroundings(scene, lights);
    this.#environment = scene?.environment ?? null;
    const { directional, point, hemisphere, shadowed } = countLights(lights);
    const toneMapping = this.#target ? THREE.NoToneMapping : this.toneMapping;
    const key = [
      directional,
      point,
      hemisphere,
      shadowed,
      this.#surroundings.fog ? 1 : 0,
      this.#environment ? this.#environment.id : 0,
      toneMapping,
      this.#target ? 1 : 0,
      this.look,
    ].join();
    this.#variant = this.#variants.get(key) ?? this.#variants.size;
    this.#variants.set(key, this.#variant);
  }

  #findLights(scene: THREE.Object3D): THREE.Light[] {
    const lights: THREE.Light[] = [];
    scene.traverseVisible((object) => {
      if (object instanceof THREE.Light) lights.push(object);
    });
    return lights;
  }

  #sortLights(lights: readonly THREE.Light[]): SceneLights {
    if (lights.length === 0) return NO_LIGHTS;
    const directional = lights.filter((light) => light instanceof THREE.DirectionalLight);
    const shadowed = directional.filter((light) => light.castShadow);
    return {
      shadowed,
      directional: [...shadowed, ...directional.filter((light) => !light.castShadow)],
      point: lights.filter((light) => light instanceof THREE.PointLight),
      hemisphere: lights.filter((light) => light instanceof THREE.HemisphereLight),
      ambient: lights.filter((light) => light instanceof THREE.AmbientLight),
    };
  }

  #collect(scene: THREE.Object3D, camera: THREE.Camera): SceneLights {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    this.#opaque.clear();
    this.#transparent.clear();
    this.#casters.length = 0;
    const lights: THREE.Light[] = [];
    this.#visit(scene, camera, 0, lights);
    return this.#sortLights(lights);
  }

  #visit(object: THREE.Object3D, camera: THREE.Camera, parentOrder: number, lights: THREE.Light[]): void {
    if (!object.visible) return;
    let groupOrder = parentOrder;
    if (object.castShadow && isDrawable(object)) this.#casters.push(object);
    if (object.layers.test(camera.layers)) {
      if (object instanceof THREE.Group) groupOrder = object.renderOrder;
      else if (object instanceof THREE.Light) lights.push(object);
      else if (isDrawable(object) && (!object.frustumCulled || object.intersectsFrustum(frustum))) this.#enlist(object, groupOrder);
    }
    const { children } = object;
    for (let i = 0; i < children.length; i += 1) this.#visit(children[i]!, camera, groupOrder, lights);
  }

  #enlist(object: Drawable, groupOrder: number): void {
    const { material } = object;
    const depth = this.#depthOf(object);
    if (!Array.isArray(material)) {
      this.#enlistWith(object, material, null, groupOrder, depth);
      return;
    }
    for (const group of object.geometry.groups) {
      const groupMaterial = material[group.materialIndex!];
      if (groupMaterial) this.#enlistWith(object, groupMaterial, group, groupOrder, depth);
    }
  }

  #enlistWith(object: Drawable, material: THREE.Material, group: THREE.GeometryGroup | null, groupOrder: number, depth: number): void {
    if (isDrawn(material) && !this.#isLeftOut(material)) (material.transparent ? this.#transparent : this.#opaque).push(object, material, group, groupOrder, depth);
  }

  #depthOf(object: Drawable): number {
    if (object instanceof THREE.Sprite) depthPoint.set(0, 0, 0, 1);
    else {
      const holder = object instanceof THREE.InstancedMesh || object instanceof THREE.BatchedMesh ? object : object.geometry;
      if (holder.boundingSphere === null) holder.computeBoundingSphere();
      const { x, y, z } = holder.boundingSphere!.center;
      depthPoint.set(x, y, z, 1);
    }
    return depthPoint.applyMatrix4(object.matrixWorld).applyMatrix4(viewProjection).z;
  }

  #drawShadows(camera: THREE.Camera, lights: SceneLights): void {
    this.shadowMap.needsUpdate = false;
    const { gl } = this.#state;
    const returnTo = { target: this.#target, layer: this.#layer, level: this.#level };
    for (const light of lights.shadowed) {
      const { shadow } = light;
      const { width, height } = shadow.mapSize;
      if (!shadow.map) {
        const map = new THREE.WebGLRenderTarget(width, height);
        map.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
        map.depthTexture.compareFunction = THREE.LessEqualCompare;
        map.depthTexture.minFilter = THREE.LinearFilter;
        map.depthTexture.magFilter = THREE.LinearFilter;
        shadow.map = map;
        shadow.camera.updateProjectionMatrix();
      }
      shadow.updateMatrices(light);
      for (const caster of this.#casters) {
        if (caster instanceof DrawBatch) caster.select(shadow.camera);
      }
      this.#refreshTables(this.#casters);
      this.setRenderTarget(shadow.map as THREE.WebGLRenderTarget);
      this.#clear(false, true, 1, 1, 1, 1);
      this.#enterScene(EMPTY_SCENE, NO_LIGHTS);
      this.#blockOf(shadow.camera).write(shadow.camera, this.#surroundings);
      viewProjection.multiplyMatrices(shadow.camera.projectionMatrix, shadow.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProjection);
      const layers = shadow.camera.layers.mask > 1 ? shadow.camera.layers : camera.layers;
      this.#state.disableBlending();
      this.#state.setColorMask(false);
      this.#state.setDepth(true, true, gl.LEQUAL);
      for (const caster of this.#casters as Drawable[]) {
        if (!caster.layers.test(layers)) continue;
        if (caster.frustumCulled && !caster.intersectsFrustum(frustum)) continue;
        this.#drawShadow(caster, camera, shadow.camera);
      }
    }
    this.setRenderTarget(returnTo.target, returnTo.layer, returnTo.level);
  }

  #refreshTables(objects: readonly THREE.Object3D[]): void {
    const batch = objects.find((object) => object instanceof DrawBatch);
    if (!batch) return;
    const { places, surfaces, draws } = batch.tables;
    for (const { uniform } of [places, surfaces, draws]) this.#textures.refreshRows(uniform.value);
  }

  #drawShadow(caster: Drawable, camera: THREE.Camera, shadowCamera: THREE.Camera): void {
    const isGrouped = Array.isArray(caster.material);
    const groups = isGrouped ? caster.geometry.groups : NO_GROUPS;
    const materials = isGrouped ? groups.map(({ materialIndex }) => caster.material[materialIndex! as never] as THREE.Material) : [caster.material as THREE.Material];
    materials.forEach((material, index) => {
      if (!material?.visible) return;
      const depthMaterial = this.#depthMaterialFor(caster, material);
      const group = groups[index] ?? null;
      caster.onBeforeShadow(
        this as unknown as THREE.WebGLRenderer,
        EMPTY_SCENE,
        camera,
        shadowCamera,
        caster.geometry,
        depthMaterial,
        group as unknown as THREE.Group,
      );
      this.#submit(caster, depthMaterial, group);
    });
  }

  #visitShadow(caster: Drawable, visit: (object: Drawable, material: THREE.Material) => void): void {
    const returnTo = { surroundings: this.#surroundings, environment: this.#environment, variant: this.#variant };
    const target = this.#target;
    this.#target = SHADOW_VARIANT_TARGET;
    this.#enterScene(EMPTY_SCENE, NO_LIGHTS);
    for (const material of [caster.material].flat()) visit(caster, this.#depthMaterialFor(caster, material));
    this.#target = target;
    this.#surroundings = returnTo.surroundings;
    this.#environment = returnTo.environment;
    this.#variant = returnTo.variant;
  }

  #depthMaterialFor(caster: Drawable, material: THREE.Material): THREE.Material {
    if (caster.customDepthMaterial) return caster.customDepthMaterial;
    const side = material.shadowSide ?? SHADOW_SIDES[material.side];
    const { map, alphaMap } = material as THREE.MeshBasicMaterial;
    if (material.alphaTest > 0 && (map || alphaMap)) {
      let cutout = this.#cutoutDepthMaterials.get(material);
      if (!cutout) {
        cutout = new THREE.MeshDepthMaterial();
        this.#cutoutDepthMaterials.set(material, cutout);
      }
      if (cutout.map !== map || cutout.alphaMap !== alphaMap) cutout.needsUpdate = true;
      cutout.side = side;
      cutout.map = map;
      cutout.alphaMap = alphaMap;
      cutout.alphaTest = material.alphaTest;
      return cutout;
    }
    let shared = this.#depthMaterials.get(side);
    if (!shared) {
      shared = new THREE.MeshDepthMaterial({ side });
      this.#depthMaterials.set(side, shared);
    }
    return shared;
  }

  #draw(object: Drawable, material: THREE.Material, group: THREE.GeometryGroup | null, camera: THREE.Camera): void {
    object.onBeforeRender(
      this as unknown as THREE.WebGLRenderer,
      EMPTY_SCENE,
      camera,
      object.geometry,
      material,
      group as unknown as THREE.Group,
    );
    const { gl } = this.#state;
    if (material.transparent || material.blending !== THREE.NormalBlending) this.#state.blendLike(material);
    else this.#state.disableBlending();
    this.#state.setDepth(material.depthTest, material.depthWrite, depthFunctionOf(gl, material.depthFunc));
    this.#state.setColorMask(material.colorWrite);
    this.#submit(object, material, group);
  }

  #submit(object: Drawable, material: THREE.Material, group: THREE.GeometryGroup | null): void {
    const { gl } = this.#state;
    const { geometry } = object;
    const skin = this.#skinOf(object, material);
    const binding = skin.binding ?? this.#bindSkin(skin, material);
    this.#state.setCulling(material.side, object instanceof THREE.Mesh && isMirrored(object));
    this.#state.setPolygonOffset(material.polygonOffset, material.polygonOffsetFactor, material.polygonOffsetUnits);
    this.#state.useProgram(skin.program.handle);
    for (const { slot, read } of binding.values) slot.set(read());
    for (const source of binding.textures) this.#textures.bind(source.unit, source.target, source.read(object));
    const hasMoved = binding.modelMatrix?.setMany(object.matrixWorld.elements);
    if (binding.normalMatrix && hasMoved) binding.normalMatrix.setMany(normalMatrix.getNormalMatrix(object.matrixWorld).elements);
    if (binding.receiveShadow) binding.receiveShadow.setOne(object.receiveShadow ? 1 : 0);
    if (binding.firstDraw) binding.firstDraw.setOne((object as DrawBatch).firstDraw);
    if (binding.center) binding.center.set((object as THREE.Sprite).center);
    const indexType = this.#geometries.bind(geometry, object, skin.program);
    if (object instanceof DrawBatch) {
      const { starts, counts, drawCount } = object;
      this.#drawMany(binding, indexType, starts, counts, drawCount);
      return;
    }
    if (object instanceof THREE.BatchedMesh) {
      const { _multiDrawStarts, _multiDrawCounts, _multiDrawCount } = drawsOf(object);
      this.#drawMany(binding, indexType, _multiDrawStarts, _multiDrawCounts, _multiDrawCount);
      return;
    }
    const available = geometry.index ? geometry.index.count : geometry.getAttribute("position").count;
    const { drawRange } = geometry;
    const start = Math.max(drawRange.start, group ? group.start : 0);
    const end = Math.min(available, drawRange.start + drawRange.count, group ? group.start + group.count : Infinity);
    if (end <= start) return;
    const mode = this.#modeOf(object);
    const instances = instancesOf(object);
    if (instances === 0) return;
    if (geometry.index) {
      const offset = start * geometry.index.array.BYTES_PER_ELEMENT;
      if (instances === null) gl.drawElements(mode, end - start, indexType, offset);
      else gl.drawElementsInstanced(mode, end - start, indexType, offset, instances);
    } else if (instances === null) gl.drawArrays(mode, start, end - start);
    else gl.drawArraysInstanced(mode, start, end - start, instances);
  }

  #drawMany({ drawIndex }: SkinBinding, indexType: number, starts: Int32Array, counts: Int32Array, length: number): void {
    const { gl } = this.#state;
    if (this.#multiDraw) {
      this.#multiDraw.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, indexType, starts, 0, length);
      return;
    }
    for (let draw = 0; draw < length; draw += 1) {
      drawIndex!.setOne(draw);
      gl.drawElements(gl.TRIANGLES, counts[draw]!, indexType, starts[draw]!);
    }
  }

  #isLeftOut(material: THREE.Material): boolean {
    return this.look === "simple" && simpleLookOf(material).isHidden === true;
  }

  #modeOf(object: Drawable): number {
    const { gl } = this.#state;
    if (object instanceof THREE.LineSegments) return gl.LINES;
    if (object instanceof THREE.LineLoop) return gl.LINE_LOOP;
    if (object instanceof THREE.Line) return gl.LINE_STRIP;
    return object instanceof THREE.Points ? gl.POINTS : gl.TRIANGLES;
  }

  #skinOf(object: Drawable, material: THREE.Material): Skin {
    let looks = this.#looks.get(object);
    if (!looks) {
      looks = [];
      this.#looks.set(object, looks);
    }
    const hasColors = hasInstanceColors(object);
    for (let i = 0; i < looks.length; i += 1) {
      const look = looks[i]!;
      if (look.material !== material || look.variant !== this.#variant) continue;
      if (look.version === material.version && look.geometry === object.geometry && look.hasInstanceColors === hasColors) {
        return look.skin;
      }
      looks.splice(i, 1);
      break;
    }
    const skin = this.#findSkin(object, material);
    looks.push({
      material,
      version: material.version,
      geometry: object.geometry,
      variant: this.#variant,
      hasInstanceColors: hasColors,
      skin,
    });
    return skin;
  }

  #findSkin(object: Drawable, material: THREE.Material): Skin {
    let skins = this.#skins.get(material);
    if (!skins || skins.version !== material.version) {
      skins = { version: material.version, byShape: new Map() };
      this.#skins.set(material, skins);
    }
    const key = `${this.#variant}|${describeShape(object)}`;
    let skin = skins.byShape.get(key);
    if (!skin) {
      skin = this.#createSkin(object, material);
      skins.byShape.set(key, skin);
    }
    return skin;
  }

  #createSkin(object: Drawable, material: THREE.Material): Skin {
    const { uniforms, body } = this.#bodyOf(material);
    const description = this.#describe(object, material, body);
    let program = this.#programs.get(description.key);
    if (!program) {
      program = new SceneProgram(this.#state, description.assemble(), isLitMaterial(material));
      this.#programs.set(description.key, program);
      this.#programList.push(program);
    }
    return { program, uniforms, binding: null };
  }

  #describe(object: Drawable, material: THREE.Material, body: RawShader): ReturnType<typeof describeShader> {
    const isLit = isLitMaterial(material);
    const isSimple = isLit && this.look === "simple";
    const { lights, fog } = this.#surroundings;
    return describeShader(
      {
        type: material.type,
        material,
        geometry: object.geometry,
        object,
        placement: object instanceof DrawBatch ? "world" : "object",
        fog: fog !== null,
        environment: isLit && !isSimple ? this.#environment : null,
        shadows: lights.shadowed.length > 0 && !isSimple,
        layers: !isSimple,
        lights: countLights(lights),
        toneMapping: material.toneMapped && !this.#target ? this.toneMapping : THREE.NoToneMapping,
        outputColorSpace: this.#target ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace,
      },
      isSimple ? simplify(body, material) : body,
    );
  }

  #bodyOf(material: THREE.Material): { readonly uniforms: Uniforms; readonly body: RawShader } {
    if (material instanceof THREE.ShaderMaterial) return { uniforms: material.uniforms, body: material };
    const id = SHADER_IDS[material.type];
    if (id === undefined) throw new Error(`Unsupported material ${material.type}`);
    const { vertexShader, fragmentShader } = THREE.ShaderLib[id];
    const shader = { uniforms: {} as Uniforms, vertexShader, fragmentShader };
    material.onBeforeCompile(
      shader as unknown as THREE.WebGLProgramParametersWithUniforms,
      this as unknown as THREE.WebGLRenderer,
    );
    return { uniforms: shader.uniforms, body: shader };
  }

  #bindSkin(skin: Skin, material: THREE.Material): SkinBinding {
    const { values, samplers } = skin.program.link();
    const { uniforms } = skin;
    const owned = material as unknown as Record<string, THREE.Texture | null>;
    const binding: SkinBinding = {
      values: [...values].flatMap(([name, slot]) => {
        if (OBJECT_UNIFORMS.has(name)) return [];
        const uniform = uniforms[name];
        if (uniform) return [{ slot, read: () => uniform.value as UniformValue }];
        if (material instanceof THREE.PointsMaterial && name === "size") {
          return [{ slot, read: () => material.size * this.#pixelRatio }];
        }
        if (material instanceof THREE.PointsMaterial && name === "scale") {
          return [{ slot, read: () => this.#height * 0.5 }];
        }
        const reader = readerOf(name);
        return reader ? [{ slot, read: () => reader(material as never) }] : [];
      }),
      textures: samplers.flatMap(({ name, unit, size, target }): TextureSource[] => {
        const uniform = uniforms[name];
        if (uniform && size > 1) {
          const list = () => uniform.value as readonly (THREE.Texture | null)[];
          return Array.from({ length: size }, (_, index) => ({ unit: unit + index, target, read: () => list()[index] ?? null }));
        }
        if (uniform) return [{ unit, target, read: () => uniform.value as THREE.Texture | null }];
        switch (name) {
          case "directionalShadowMap":
            return [{ unit, target, read: () => this.#surroundings.lights.shadowed[0]!.shadow.map?.depthTexture ?? null }];
          case "envMap":
            return [{ unit, target, read: () => this.#environment }];
          case "dfgLUT":
            return [{ unit, target, read: reflectanceTable }];
          case "placeTable":
            return [{ unit, target, read: (object) => (object as DrawBatch).tables.places.uniform.value }];
          case "drawTable":
            return [{ unit, target, read: (object) => (object as DrawBatch).tables.draws.uniform.value }];
          case "batchingTexture":
            return [{ unit, target, read: (object) => drawsOf(object)._matricesTexture }];
          case "batchingIdTexture":
            return [{ unit, target, read: (object) => drawsOf(object)._indirectTexture }];
          case "batchingColorTexture":
            return [{ unit, target, read: (object) => drawsOf(object)._colorsTexture }];
          default:
            return [{ unit, target, read: () => owned[name] ?? null }];
        }
      }),
      modelMatrix: values.get("modelMatrix") ?? null,
      normalMatrix: values.get("normalWorldMatrix") ?? null,
      receiveShadow: values.get("receiveShadow") ?? null,
      center: values.get("center") ?? null,
      firstDraw: values.get("firstDraw") ?? null,
      drawIndex: values.get("_gl_DrawID") ?? null,
    };
    skin.binding = binding;
    return binding;
  }
}
