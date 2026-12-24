import type * as Three from "three";
import type { DeskSeating } from "@t3-office/protocol";
import type { AnimatedAgentRig, BuiltOfficeWorld } from "../../web/src/lib/office3dBuilder.ts";
import type { CameraView } from "../../web/src/lib/render/cameraView.ts";
import type { RenderGraph } from "../../web/src/lib/render/renderGraph.ts";
import type { createDeskWorker } from "../../web/src/lib/deskWorker3d.ts";
import type { ProductionAtmospherePipeline } from "../../web/src/lib/atmosphereEngine.ts";
import { ACTIVITIES, FRAME_SECONDS, FRAME_UNIFORM, JOINTS, OBJECT_UNIFORM, cameraAt, type CameraPath } from "./format.ts";
import { Writer } from "./writer.ts";

interface SceneLab {
  readonly THREE: typeof Three;
  readonly scene: Three.Scene;
  readonly camera: Three.PerspectiveCamera;
  readonly renderer: Three.WebGLRenderer;
  readonly renderGraph: RenderGraph;
  readonly atmosphere: ProductionAtmospherePipeline;
  readonly sun: Three.DirectionalLight;
  readonly cameraView: CameraView;
  readonly createDeskWorker: typeof createDeskWorker;
  readonly updateShownMatrices: (node: Three.Object3D) => void;
  world(): BuiltOfficeWorld;
  hasShownScene(): boolean;
  stop(): void;
}

interface Birth {
  readonly seating: DeskSeating;
  readonly seed: number;
  readonly z: number;
  readonly rotY: number;
  readonly headHeight: number;
}

interface TextureShape {
  readonly target: number;
  readonly levels: number;
  readonly internalFormat: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

declare global {
  interface Window {
    sceneLab: SceneLab;
    mainScene: { simulate(count: number, path: CameraPath): number; matrices(): number[][]; frame(index: number, path: CameraPath): void; reset(): void; capture(): Uint8Array; isReady(): boolean; agents(): string };
  }
}

type GL = WebGL2RenderingContext;
const textureShapes = new WeakMap<WebGLTexture, TextureShape>();
const renderbufferSamples = new WeakMap<WebGLRenderbuffer, number>();

const CUBE = 0x8513;
const CUBE_FACE = 0x8515;
const BINDINGS: Readonly<Record<number, number>> = { 0x0de1: 0x8069, 0x806f: 0x806a, 0x8c1a: 0x8c1d, 0x8513: 0x8514 };

function rememberShapes(): void {
  const prototype = WebGL2RenderingContext.prototype;
  const bound = (gl: GL, target: number) =>
    gl.getParameter(BINDINGS[target >= CUBE_FACE && target < CUBE_FACE + 6 ? CUBE : target]!) as WebGLTexture;
  const { texStorage2D, texStorage3D, texImage2D, renderbufferStorage, renderbufferStorageMultisample } = prototype;
  prototype.texStorage2D = function patched(target, levels, internalFormat, width, height) {
    textureShapes.set(bound(this, target), { target, levels, internalFormat, width, height, depth: 0 });
    texStorage2D.call(this, target, levels, internalFormat, width, height);
  };
  prototype.texStorage3D = function patched(target, levels, internalFormat, width, height, depth) {
    textureShapes.set(bound(this, target), { target, levels, internalFormat, width, height, depth });
    texStorage3D.call(this, target, levels, internalFormat, width, height, depth);
  };
  prototype.texImage2D = function patched(this: GL, ...args: unknown[]) {
    const [target, level, internalFormat, width, height] = args as number[];
    if (args.length >= 9) {
      const texture = bound(this, target!);
      const base = level === 0 ? { width: width!, height: height! } : textureShapes.get(texture)!;
      textureShapes.set(texture, {
        target: target! >= CUBE_FACE && target! < CUBE_FACE + 6 ? CUBE : target!,
        levels: level! + 1,
        internalFormat: internalFormat!,
        width: base.width,
        height: base.height,
        depth: 0,
      });
    }
    (texImage2D as (...all: unknown[]) => void).apply(this, args);
  } as GL["texImage2D"];
  prototype.renderbufferStorage = function patched(target, format, width, height) {
    renderbufferSamples.set(this.getParameter(this.RENDERBUFFER_BINDING), 0);
    renderbufferStorage.call(this, target, format, width, height);
  };
  prototype.renderbufferStorageMultisample = function patched(target, samples, format, width, height) {
    renderbufferSamples.set(this.getParameter(this.RENDERBUFFER_BINDING), samples);
    renderbufferStorageMultisample.call(this, target, samples, format, width, height);
  };
}

function activityOf(rig: AnimatedAgentRig): (typeof ACTIVITIES)[number] {
  const { status } = rig;
  if (status === "running" || status === "starting" || status === "preparing") return "typing";
  if (status === "waiting" || status === "queued") return "waiting";
  return status === "failed" ? "failed" : "resting";
}

const liveRigs = () => window.sceneLab.world().agentRigs.filter((rig) => !rig.offline && rig.worker !== null);

function reset(): void {
  const { createDeskWorker: create } = window.sceneLab;
  for (const rig of liveRigs()) {
    const { seating, seed, z, rotY, headHeight } = rig.root.userData.birth as Birth;
    rig.root.position.set(0, 0, z);
    rig.root.rotation.set(0, rotY, 0);
    rig.root.getObjectByName("HeadPivot")!.position.y = headHeight;
    Object.assign(rig, { worker: create(rig.root, seating, seed), lastChairScootZ: NaN });
    for (const material of rig.monitorMaterials) if (activityOf(rig) === "failed") material.emissive.setHex(0xff4444);
  }
}

function placeCamera(index: number, path: CameraPath): void {
  const { camera, cameraView } = window.sceneLab;
  const { eye, target, fogNear, fogFar } = cameraAt(index, path);
  Object.assign(window.sceneLab.scene.fog!, { near: fogNear, far: fogFar });
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  cameraView.update(camera);
}

function moveAgents(index: number): void {
  const lab = window.sceneLab;
  const world = lab.world();
  const time = index * FRAME_SECONDS;
  for (const rig of world.agentRigs) {
    if (rig.offline || !rig.worker || !lab.cameraView.seesActorAt(rig.worldX, rig.worldZ)) continue;
    const activity = activityOf(rig);
    rig.worker.step(FRAME_SECONDS, activity, 0);
    world.updateRigChair(rig);
    if (rig.brandEmblem) rig.brandEmblem.rotation.y = time * (activity === "typing" ? 5.4 : activity === "failed" ? 7.5 : 0.9);
    for (const material of rig.monitorMaterials) {
      material.emissiveIntensity =
        activity === "failed"
          ? 0.65 + Math.abs(Math.sin(time * 16)) * 0.75
          : activity === "typing"
            ? 1.05 + Math.sin(time * 18) * 0.24
            : activity === "waiting"
              ? 0.8
              : 0.72;
    }
    lab.updateShownMatrices(rig.root);
    if (rig.chair) rig.chair.updateMatrixWorld();
  }
  world.flushDynamicInstances();
}

function simulate(count: number, path: CameraPath): number {
  frame(1, path);
  for (let index = 0; index < 200; index += 1) moveAgents(index);
  const started = performance.now();
  for (let index = 0; index < count; index += 1) moveAgents(200 + index);
  return (performance.now() - started) / count;
}

function frame(index: number, path: CameraPath): void {
  const lab = window.sceneLab;
  placeCamera(index, path);
  moveAgents(index);
  lab.renderer.shadowMap.needsUpdate = true;
  lab.renderGraph.update(lab.camera);
  lab.atmosphere.render();
}

class Table<T extends object> {
  readonly items: T[] = [];
  readonly #ids = new Map<T, number>();
  id(item: T | null): number {
    if (item === null) return -1;
    let id = this.#ids.get(item);
    if (id === undefined) {
      id = this.items.push(item) - 1;
      this.#ids.set(item, id);
    }
    return id;
  }
}

class ValueTable {
  readonly items: { readonly isFloat: boolean; readonly data: readonly number[] }[] = [];
  readonly #ids = new Map<string, number>();
  id(isFloat: boolean, data: readonly number[]): number {
    const key = `${isFloat}:${data.join()}`;
    let id = this.#ids.get(key);
    if (id === undefined) {
      id = this.items.push({ isFloat, data }) - 1;
      this.#ids.set(key, id);
    }
    return id;
  }
}

const CAPABILITIES = [0x0be2, 0x0b44, 0x0b71, 0x8037, 0x0c11, 0x809e, 0x0b90];
const STATE_FIELDS = [
  0x0b45, 0x0b46, 0x0b72, 0x0b74, 0x8009, 0x883d, 0x80c9, 0x80c8, 0x80cb, 0x80ca,
];

function readState(gl: GL): number[] {
  const mask = gl.getParameter(gl.COLOR_WRITEMASK) as boolean[];
  return [
    ...CAPABILITIES.map((capability) => Number(gl.isEnabled(capability))),
    ...STATE_FIELDS.map((field) => Number(gl.getParameter(field))),
    mask.reduce((bits, on, index) => bits | (Number(on) << index), 0),
    gl.getParameter(gl.POLYGON_OFFSET_FACTOR) as number,
    gl.getParameter(gl.POLYGON_OFFSET_UNITS) as number,
  ];
}

const SAMPLERS: Readonly<Record<number, number>> = {
  0x8b5e: 0x0de1, 0x8b62: 0x0de1, 0x8dd2: 0x0de1, 0x8dca: 0x0de1,
  0x8dc1: 0x8c1a, 0x8dc4: 0x8c1a, 0x8dd7: 0x8c1a, 0x8dcf: 0x8c1a,
  0x8b60: 0x8513, 0x8dc5: 0x8513, 0x8b5f: 0x806f,
};
const FLOAT_TYPES = new Set([0x1406, 0x8b50, 0x8b51, 0x8b52, 0x8b5a, 0x8b5b, 0x8b5c]);

const FORMATS: Readonly<Record<number, readonly [format: number, type: number, bytes: number]>> = {
  0x8058: [0x1908, 0x1401, 4],
  0x8c43: [0x1908, 0x1401, 4],
  0x8229: [0x1903, 0x1401, 1],
  0x8814: [0x1908, 0x1406, 16],
  0x881a: [0x1908, 0x1406, 16],
  0x822f: [0x8227, 0x1406, 8],
  0x8236: [0x8d94, 0x1405, 4],
  0x81a5: [0x1902, 0x1403, 2],
  0x81a6: [0x1902, 0x1405, 4],
  0x8cac: [0x1902, 0x1406, 4],
  0x88f0: [0x84f9, 0x84fa, 4],
};

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

type Packet = number[];

function capture(): Uint8Array {
  const lab = window.sceneLab;
  const { THREE, renderer, renderGraph, camera } = lab;
  const gl = renderer.getContext() as GL;
  const graph = renderGraph.describe();
  const programs = new Table<WebGLProgram>();
  const vaos = new Table<WebGLVertexArrayObject>();
  const buffers = new Table<WebGLBuffer>();
  const textures = new Table<WebGLTexture>();
  const framebuffers = new Table<WebGLFramebuffer>();
  const renderbuffers = new Table<WebGLRenderbuffer>();
  const states = new ValueTable();
  const values = new ValueTable();
  const packets: Packet[] = [];
  const packetMatrices: number[][] = [];
  const packetSpheres: number[][] = [];
  const packetExtras: { readonly uniforms: number[]; readonly textures: number[] }[] = [];
  const commands: number[][] = [];
  const frameUniforms = new Map<string, readonly number[]>();
  const batchIds = new Map(graph.batches.map(({ batch }, index) => [batch, index]));
  const batchPackets = new Map<number, number>();

  let current: { readonly object: Three.Object3D; readonly material: Three.Material; readonly pass: number } | null = null;
  const shadowCamera = lab.sun.shadow.camera;
  const shadowMatrix = [...lab.sun.shadow.matrix.elements];
  const renderBufferDirect = renderer.renderBufferDirect;
  renderer.renderBufferDirect = (view, scene, geometry, material, object, group) => {
    current = { object, material, pass: view === shadowCamera ? 0 : view === camera ? 1 : 2 };
    renderBufferDirect.call(renderer, view, scene as Three.Scene, geometry, material, object, group as never);
    current = null;
  };

  const describeUniforms = (program: WebGLProgram, programId: number, pass: number) => {
    const uniforms: number[] = [];
    const bound: number[] = [];
    const activeUnit = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    const view = pass === 0 ? shadowCamera : camera;
    for (let index = 0; index < count; index += 1) {
      const info = gl.getActiveUniform(program, index)!;
      if (info.name.startsWith("gl_")) continue;
      const read = (name: string): number[] => {
        const value = gl.getUniform(program, gl.getUniformLocation(program, name)!) as number | boolean | ArrayLike<number>;
        return typeof value === "object" ? [...Array.from(value)].map(Number) : [Number(value)];
      };
      const base = info.name.replace(/\[0\]$/, "");
      const data = info.size === 1 ? read(info.name) : Array.from({ length: info.size }, (_, at) => read(`${base}[${at}]`)).flat();
      const target = SAMPLERS[info.type];
      if (target !== undefined) {
        for (const unit of data) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          const texture = gl.getParameter(BINDINGS[target]!) as WebGLTexture | null;
          bound.push(unit, target, textures.id(texture));
        }
      }
      if (pass !== 2) {
        const objectKind = OBJECT_UNIFORM[info.name as keyof typeof OBJECT_UNIFORM];
        if (objectKind !== undefined) {
          uniforms.push(index, -1 - objectKind);
          continue;
        }
        const isDirection = /^(directional|hemisphere)Lights\[\d+\]\.direction$/.test(info.name);
        const isPosition = /^pointLights\[\d+\]\.position$/.test(info.name);
        const kind = isDirection ? FRAME_UNIFORM.direction : isPosition ? FRAME_UNIFORM.position : FRAME_UNIFORM[info.name as keyof typeof FRAME_UNIFORM];
        if (kind !== undefined) {
          const world = new THREE.Vector4();
          if (isDirection || isPosition) {
            world.set(data[0]!, data[1]!, data[2]!, isPosition ? 1 : 0).applyMatrix4(view.matrixWorld);
          }
          frameUniforms.set(`${pass}:${programId}:${index}`, [pass, programId, index, kind, world.x, world.y, world.z]);
          continue;
        }
      }
      if (base === "directionalShadowMatrix") data.splice(0, 16, ...shadowMatrix);
      const isFloat = FLOAT_TYPES.has(info.type);
      uniforms.push(index, values.id(isFloat, data));
    }
    gl.activeTexture(activeUnit);
    return { uniforms, textures: bound };
  };

  const recordDraw = (kind: number, mode: number, count: number, first: number, type: number, instances: number): void => {
    const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;
    const programId = programs.id(program);
    const { object, material, pass } = current!;
    const batch = batchIds.get(object) ?? -1;
    const packet = packets.length;
    if (batch >= 0) batchPackets.set(batch, packet);
    const instanced = object as Partial<Three.InstancedMesh>;
    const { geometry } = object as Three.Mesh;
    const sphere = new THREE.Sphere(new THREE.Vector3(), -1);
    if (pass !== 2 && batch < 0) {
      if (instanced.isInstancedMesh) {
        instanced.computeBoundingSphere!();
        sphere.copy(instanced.boundingSphere!);
      } else {
        geometry.computeBoundingSphere();
        sphere.copy(geometry.boundingSphere!);
      }
      sphere.applyMatrix4(object.matrixWorld);
      if ((object as Partial<Three.Sprite>).isSprite) sphere.center.setFromMatrixPosition(object.matrixWorld);
      if (!object.frustumCulled) sphere.radius = -1;
    }
    packets.push([
      pass, programId, vaos.id(gl.getParameter(gl.VERTEX_ARRAY_BINDING)), states.id(true, readState(gl)),
      kind, mode, count, first, type, instances, batch, Number(material.transparent && pass === 1), object.renderOrder,
    ]);
    packetMatrices.push([...object.matrixWorld.elements]);
    packetSpheres.push([...sphere.center.toArray(), sphere.radius]);
    packetExtras.push(describeUniforms(program, programId, pass));
    if (pass === 2) commands.push([0, packet]);
    else if (commands.at(-1)?.[0] !== 1 || commands.at(-1)?.[1] !== pass) commands.push([1, pass]);
  };

  const prototype = WebGL2RenderingContext.prototype;
  const originals = new Map<string, unknown>();
  let paused = false;
  const intercept = <K extends keyof GL>(name: K, seen: (...args: never[]) => void) => {
    const original = prototype[name] as unknown as (...args: unknown[]) => unknown;
    originals.set(name as string, original);
    Object.assign(prototype, {
      [name](this: GL, ...args: unknown[]) {
        const result = original.apply(this, args);
        if (!paused) {
          paused = true;
          (seen as (...all: unknown[]) => void)(...args);
          paused = false;
        }
        return result;
      },
    });
  };
  intercept("bindFramebuffer", (target: number, framebuffer: WebGLFramebuffer | null) =>
    commands.push([2, target, framebuffers.id(framebuffer)]),
  );
  intercept("viewport", (x: number, y: number, width: number, height: number) => commands.push([3, x, y, width, height]));
  intercept("clear", (mask: number) => {
    const color = [...(gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array)];
    commands.push([4, mask, states.id(true, readState(gl)), values.id(true, color)]);
  });
  intercept("blitFramebuffer", (...args: number[]) => commands.push([5, ...args]));
  intercept("invalidateFramebuffer", (target: number, attachments: number[]) => commands.push([6, target, ...attachments]));
  intercept("drawArrays", (mode: number, first: number, count: number) => recordDraw(0, mode, count, first, 0, 0));
  intercept("drawElements", (mode: number, count: number, type: number, offset: number) => recordDraw(1, mode, count, offset, type, 0));
  intercept("drawArraysInstanced", (mode: number, first: number, count: number, instances: number) =>
    recordDraw(2, mode, count, first, 0, instances),
  );
  intercept("drawElementsInstanced", (mode: number, count: number, type: number, offset: number, instances: number) =>
    recordDraw(3, mode, count, offset, type, instances),
  );
  const multiDraw = gl.getExtension("WEBGL_multi_draw") as { multiDrawElementsWEBGL(...args: unknown[]): void };
  const drawMany = multiDraw.multiDrawElementsWEBGL;
  multiDraw.multiDrawElementsWEBGL = function counted(this: unknown, ...args: unknown[]) {
    drawMany.apply(this, args);
    recordDraw(4, args[0] as number, 0, 0, args[3] as number, 0);
  };

  const { fov, near, far, aspect } = camera;
  const shadowBounds = [shadowCamera.left, shadowCamera.right, shadowCamera.top, shadowCamera.bottom, shadowCamera.near, shadowCamera.far];
  const everywhere = 1e4;
  Object.assign(shadowCamera, { left: -everywhere, right: everywhere, top: everywhere, bottom: -everywhere, near: -everywhere, far: everywhere });
  shadowCamera.updateProjectionMatrix();
  Object.assign(camera, { fov: 100, near: 0.5, far: everywhere });
  camera.updateProjectionMatrix();
  camera.position.set(20, 900, 60);
  camera.lookAt(20, 0, 59);
  camera.updateMatrixWorld();
  renderer.shadowMap.needsUpdate = true;
  renderGraph.update(camera);
  lab.atmosphere.render();
  for (const [name, original] of originals) Object.assign(prototype, { [name]: original });
  multiDraw.multiDrawElementsWEBGL = drawMany;
  renderer.renderBufferDirect = renderBufferDirect;
  const [left, right, top, bottom, shadowNear, shadowFar] = shadowBounds;
  Object.assign(shadowCamera, { left, right, top, bottom, near: shadowNear, far: shadowFar });
  shadowCamera.updateProjectionMatrix();
  Object.assign(camera, { fov, near, far, aspect });
  camera.updateProjectionMatrix();

  const properties = (texture: Three.Texture) =>
    (renderer.properties.get(texture) as { readonly __webglTexture: WebGLTexture }).__webglTexture;

  const out = new Writer();
  const canvas = renderer.domElement;
  out.u32(0x53433354, canvas.width, canvas.height);
  out.f32(fov, near, far, ...shadowCamera.projectionMatrix.elements, ...shadowCamera.matrixWorldInverse.elements);

  out.u32(programs.items.length);
  for (const program of programs.items) {
    for (const shader of gl.getAttachedShaders(program)!) out.text(gl.getShaderSource(shader)!);
    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    out.u32(uniformCount);
    for (let index = 0; index < uniformCount; index += 1) {
      const { name, type, size } = gl.getActiveUniform(program, index)!;
      out.text(name);
      out.u32(type, size);
    }
    const attributeCount = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES) as number;
    const attributes = Array.from({ length: attributeCount }, (_, index) => gl.getActiveAttrib(program, index)!.name).filter(
      (name) => !name.startsWith("gl_"),
    );
    out.u32(attributes.length);
    for (const name of attributes) {
      out.text(name);
      out.u32(gl.getAttribLocation(program, name));
    }
  }

  const vaoLayouts = vaos.items.map((vao) => {
    gl.bindVertexArray(vao);
    const attributes: number[][] = [];
    for (let location = 0; location < 16; location += 1) {
      if (!gl.getVertexAttrib(location, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) continue;
      const read = (field: number) => Number(gl.getVertexAttrib(location, field));
      attributes.push([
        location,
        buffers.id(gl.getVertexAttrib(location, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)),
        read(gl.VERTEX_ATTRIB_ARRAY_SIZE),
        read(gl.VERTEX_ATTRIB_ARRAY_TYPE),
        read(gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),
        read(gl.VERTEX_ATTRIB_ARRAY_INTEGER),
        read(gl.VERTEX_ATTRIB_ARRAY_STRIDE),
        gl.getVertexAttribOffset(location, gl.VERTEX_ATTRIB_ARRAY_POINTER),
        read(gl.VERTEX_ATTRIB_ARRAY_DIVISOR),
      ]);
    }
    return { attributes, index: buffers.id(gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING)) };
  });
  const indexBuffers = new Set(vaoLayouts.map(({ index }) => index));
  gl.bindVertexArray(null);
  out.u32(buffers.items.length);
  for (const [id, buffer] of buffers.items.entries()) {
    const target = indexBuffers.has(id) ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    gl.bindBuffer(target, buffer);
    const bytes = new Uint8Array(gl.getBufferParameter(target, gl.BUFFER_SIZE) as number);
    gl.getBufferSubData(target, 0, bytes);
    out.u32(target);
    out.bytes(bytes);
  }
  out.u32(vaoLayouts.length);
  for (const { attributes, index } of vaoLayouts) {
    out.i32(index, attributes.length);
    for (const attribute of attributes) out.i32(...attribute);
  }

  const framebufferLayouts = framebuffers.items.map((framebuffer) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    const attachments = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT, gl.STENCIL_ATTACHMENT].flatMap((attachment) => {
      const read = (field: number) => gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, attachment, field) as never;
      const type = read(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) as number;
      if (type === gl.NONE) return [];
      const object = read(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
      const isTexture = type === gl.TEXTURE;
      return [[attachment, Number(isTexture), isTexture ? textures.id(object) : renderbuffers.id(object)]];
    });
    return { attachments, drawsColor: gl.getParameter(gl.DRAW_BUFFER0) !== gl.NONE };
  });
  const rendered = new Set(
    framebufferLayouts.flatMap(({ attachments }) => attachments.filter(([, isTexture]) => isTexture).map(([, , id]) => id)),
  );

  const probe = gl.createFramebuffer();
  gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  out.u32(textures.items.length);
  for (const [id, texture] of textures.items.entries()) {
    const { target, levels, internalFormat, width, height, depth } = textureShapes.get(texture)!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(target, texture);
    const formats = FORMATS[internalFormat];
    if (!formats) throw new Error(`Texture format 0x${internalFormat.toString(16)} is not exported`);
    const [format, type, texelBytes] = formats;
    const hasData = !rendered.has(id);
    out.u32(target, levels, internalFormat, format, type, width, height, depth, Number(hasData));
    const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic")!;
    out.u32(
      ...[0x2801, 0x2800, 0x2802, 0x2803, 0x8072, 0x884c, 0x884d].map((field) => gl.getTexParameter(target, field) as number),
    );
    out.f32(gl.getTexParameter(target, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT) as number);
    if (!hasData) continue;
    if (target === CUBE) {
      const parts: Uint8Array[] = [];
      gl.bindFramebuffer(gl.FRAMEBUFFER, probe);
      for (let level = 0; level < levels; level += 1) {
        const side = Math.max(1, width >> level);
        for (let face = 0; face < 6; face += 1) {
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, CUBE_FACE + face, texture, level);
          const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
          if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Cannot read level ${level} of cube ${id}`);
          const texels = new Float32Array(side * side * 4);
          gl.readPixels(0, 0, side, side, gl.RGBA, gl.FLOAT, texels);
          parts.push(new Uint8Array(texels.buffer));
        }
      }
      out.bytes(joined(parts));
      continue;
    }
    const layers = Math.max(1, depth);
    const layerBytes = width * height * texelBytes;
    const pixels = new Uint8Array(layers * layerBytes);
    gl.bindFramebuffer(gl.FRAMEBUFFER, probe);
    for (let layer = 0; layer < layers; layer += 1) {
      if (depth > 0) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, layer);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, texture, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Cannot read texture ${id} 0x${internalFormat.toString(16)}`);
      if (format === gl.RG) {
        const wide = new Float32Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, wide);
        new Float32Array(pixels.buffer, layer * layerBytes, width * height * 2).set(wide.filter((_, at) => at % 4 < 2));
        continue;
      }
      const part = pixels.subarray(layer * layerBytes, (layer + 1) * layerBytes);
      const view = type === gl.FLOAT ? new Float32Array(part.buffer, part.byteOffset, part.length / 4) : type === gl.UNSIGNED_INT ? new Uint32Array(part.buffer, part.byteOffset, part.length / 4) : part;
      gl.readPixels(0, 0, width, height, format, type, view);
    }
    out.bytes(pixels);
  }
  gl.deleteFramebuffer(probe);

  out.u32(renderbuffers.items.length);
  for (const renderbuffer of renderbuffers.items) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
    const read = (field: number) => gl.getRenderbufferParameter(gl.RENDERBUFFER, field) as number;
    out.u32(renderbufferSamples.get(renderbuffer)!, read(gl.RENDERBUFFER_INTERNAL_FORMAT), read(gl.RENDERBUFFER_WIDTH), read(gl.RENDERBUFFER_HEIGHT));
  }
  out.u32(framebufferLayouts.length);
  for (const { attachments, drawsColor } of framebufferLayouts) {
    out.u32(Number(drawsColor), attachments.length);
    for (const attachment of attachments) out.u32(...attachment);
  }

  for (const table of [states, values]) {
    out.u32(table.items.length);
    for (const { isFloat, data } of table.items) {
      out.u32(Number(isFloat), data.length);
      if (isFloat) out.f32(...data);
      else out.i32(...data);
    }
  }
  out.u32(frameUniforms.size);
  for (const [pass, program, index, kind, x, y, z] of frameUniforms.values()) {
    out.u32(pass!, program!, index!, kind!);
    out.f32(x!, y!, z!);
  }

  out.u32(packets.length);
  for (const [index, packet] of packets.entries()) {
    out.i32(...packet);
    out.f32(...packetMatrices[index]!, ...packetSpheres[index]!);
    const { uniforms, textures: bound } = packetExtras[index]!;
    out.u32(uniforms.length / 2, bound.length / 3);
    out.i32(...uniforms, ...bound);
  }
  out.u32(commands.length);
  for (const command of commands) {
    out.u32(command.length);
    out.i32(...command);
  }

  const shownSlots = new Set(
    graph.leaves.flatMap(({ placements, shown }) =>
      shown === 1 ? placements.flatMap(({ batch, slots }) => slots.map((slot) => `${batchIds.get(batch)}:${slot}`)) : [],
    ),
  );
  out.u32(graph.batches.length);
  for (const [index, { batch, surfaces, slots }] of graph.batches.entries()) {
    const { _matricesTexture, _indirectTexture } = batch as unknown as Record<"_matricesTexture" | "_indirectTexture", Three.DataTexture>;
    const drawn = batchPackets.has(index);
    out.i32(
      drawn ? textures.id(properties(_matricesTexture)) : -1,
      drawn ? textures.id(properties(_indirectTexture)) : -1,
      drawn && surfaces.version > 0 && renderer.properties.has(surfaces) ? textures.id(properties(surfaces)) : -1,
      slots.length,
    );
    for (const { slot, range } of slots) {
      out.u32(slot, range.indexStart * 4, range.indexCount, Number(shownSlots.has(`${index}:${slot}`)));
      out.f32(...range.center.toArray(), range.radius);
    }
  }

  const leafOf = new Map(graph.leaves.map((leaf) => [leaf.mesh as Three.Object3D, leaf]));
  const rigs = liveRigs();
  const directObjects = new Set<Three.Object3D>();
  const agentsAt = out.length;
  out.u32(rigs.length);
  for (const rig of rigs) {
    if (rig.chair) throw new Error("Chairs outside of the instanced set are not exported");
    const { seating, seed, z, rotY, headHeight } = rig.root.userData.birth as Birth;
    rig.root.getObjectByName("HeadPivot")!.position.y = headHeight;
    const { fit, seatToDesk, chairBehindSeat, rootY } = seating;
    out.u32(ACTIVITIES.indexOf(activityOf(rig)));
    out.f64(
      rig.worldX, rig.worldZ, seed, z, rotY, seatToDesk, chairBehindSeat, rootY,
      fit.deskScaleX, fit.deskScaleZ, fit.robotScale, Number(fit.hasSideMonitors),
      rig.chairWorldX, rig.chairBaseWorldZ, rig.chairScale, rig.seatLift, rig.baseRotY, rig.scootDir,
    );
    const joints = JOINTS.map((name) => (name === "root" ? rig.root : rig.root.getObjectByName(name)));
    const jointOf = (node: Three.Object3D): { readonly joint: number; readonly offset: Three.Matrix4 } => {
      const offset = new THREE.Matrix4();
      for (let at = node; ; at = at.parent!) {
        const joint = joints.indexOf(at);
        if (joint >= 0) return { joint, offset };
        at.updateMatrix();
        offset.premultiply(at.matrix);
      }
    };
    for (const [index, joint] of joints.entries()) {
      if (!joint) {
        out.i32(-2);
        continue;
      }
      const parent = index === 0 ? { joint: -1, offset: joint.parent!.matrixWorld } : jointOf(joint.parent!);
      out.i32(parent.joint);
      out.f32(...parent.offset.elements);
      out.f64(...joint.position.toArray(), ...joint.scale.toArray());
    }
    const leaves: { readonly joint: number; readonly offset: Three.Matrix4; readonly batch: number; readonly slot: number }[] = [];
    rig.root.traverse((node) => {
      const leaf = leafOf.get(node);
      const isMesh = (node as Partial<Three.Mesh>).isMesh === true;
      if (isMesh && !leaf?.visible) directObjects.add(node);
      if (!leaf || leaf.shown === 0) return;
      for (const { batch, slots } of leaf.placements) if (batchPackets.has(batchIds.get(batch)!)) leaves.push({ ...jointOf(node), batch: batchIds.get(batch)!, slot: slots[0]! });
    });
    for (const { mesh, part } of lab.world().chairInstances) {
      const leaf = leafOf.get(mesh)!;
      const joint = JOINTS.length + Number(part.pivotName === "SeatPivot");
      for (const { batch, slots } of leaf.placements) {
        leaves.push({ joint, offset: part.localMatrix, batch: batchIds.get(batch)!, slot: slots[rig.chairBatchIdx]! });
      }
    }
    out.u32(leaves.length);
    for (const { joint, offset, batch, slot } of leaves) {
      out.u32(joint, batch, slot);
      out.f32(...offset.elements);
    }
    const painted = rig.monitorMaterials.flatMap((material) =>
      graph.leaves
        .filter((leaf) => leaf.material === material && leaf.visible)
        .flatMap(({ visible }) => visible!.slots.map((slot) => [batchIds.get(visible!.batch)!, slot, ...material.emissive.toArray()])),
    );
    out.u32(painted.length);
    for (const [batch, slot, r, g, b] of painted) {
      out.u32(batch!, slot!);
      out.f32(r!, g!, b!);
    }
  }
  out.u32(agentsAt);
  renderer.resetState();
  console.log(
    `captured: ${packets.length} packets, ${programs.items.length} programs, ${graph.batches.length} batches, ${rigs.length} agents, ` +
      `${textures.items.length} textures, ${buffers.items.length} buffers, direct agent meshes ${directObjects.size}, drawn batches ${batchPackets.size}`,
  );
  return out.finish();
}

rememberShapes();
window.mainScene = {
  matrices: () =>
    window.sceneLab.renderGraph.describe().batches.map(({ batch }) => [
      ...((batch as unknown as { readonly _matricesTexture: Three.DataTexture })._matricesTexture.image.data as Float32Array),
    ]),
  frame,
  simulate,
  reset,
  capture,
  isReady: () => window.sceneLab?.hasShownScene() ?? false,
  agents: () => {
    const rigs = liveRigs();
    const seen = rigs.filter(({ worldX, worldZ }) => window.sceneLab.cameraView.seesActorAt(worldX, worldZ)).length;
    const range = (values: number[]) => [Math.min(...values).toFixed(1), Math.max(...values).toFixed(1)].join("..");
    const { width, height } = window.sceneLab.renderer.domElement;
    return `${seen} of ${rigs.length} in view, x ${range(rigs.map((rig) => rig.worldX))}, z ${range(rigs.map((rig) => rig.worldZ))}, ${width}x${height}`;
  },
};
