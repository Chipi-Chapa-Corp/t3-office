import { Reader } from "./reader.ts";
import { Agent } from "./twinAgent.ts";
import { Batch, planesOf } from "./twinBatch.ts";
import { Device, type Value } from "./twinDevice.ts";
import * as mat4 from "./twinMath.ts";

const SCENE = 1;
const FRAME_SECONDS = 1 / 60;

interface FrameUniform {
  readonly index: number;
  readonly kind: number;
  readonly world: Float32Array;
}

interface Packet {
  readonly id: number;
  readonly pass: number;
  readonly program: number;
  readonly vertexArray: number;
  readonly state: number;
  readonly shape: number;
  readonly mode: number;
  readonly count: number;
  readonly first: number;
  readonly indexKind: number;
  readonly instances: number;
  readonly batch: number;
  readonly isTransparent: boolean;
  readonly renderOrder: number;
  readonly matrix: Float32Array;
  readonly center: Float32Array;
  readonly radius: number;
  readonly values: Int32Array;
  readonly objects: Int32Array;
  readonly textures: Int32Array;
  depth: number;
}

interface View {
  version: number;
  readonly view: Float32Array;
  readonly projection: Float32Array;
  readonly combined: Float32Array;
  readonly planes: Float32Array;
  readonly eye: Float32Array;
  readonly fogNear: Float32Array;
  readonly fogFar: Float32Array;
}

function createView(version: number, view: Float32Array, projection: Float32Array): View {
  const combined = new Float32Array(16);
  mat4.multiply(combined, projection, view);
  const planes = new Float32Array(24);
  planesOf(planes, combined);
  return {
    version,
    view,
    projection,
    combined,
    planes,
    eye: new Float32Array(3),
    fogNear: new Float32Array(1),
    fogFar: new Float32Array(1),
  };
}

const scratchMatrix = new Float32Array(16);
const scratchNormal = new Float32Array(9);
const scratchVector = new Float32Array(3);

export class TwinScene {
  readonly #device: Device;
  readonly #states: readonly Value[];
  readonly #values: readonly Value[];
  readonly #frameUniforms: readonly (readonly FrameUniform[][])[];
  readonly #packets: readonly Packet[];
  readonly #shadowOrder: readonly Packet[];
  readonly #opaqueOrder: readonly Packet[];
  readonly #transparentOrder: Packet[];
  readonly #commands: readonly Int32Array[];
  readonly #batches: readonly Batch[];
  readonly #agents: readonly Agent[];
  readonly #views: readonly [View, View];
  readonly #camera = new Float64Array(7).fill(Number.NaN);

  constructor(canvas: HTMLCanvasElement, data: Uint8Array) {
    const reader = new Reader(data);
    if (reader.u32() !== 0x53433354) throw new Error("Not a scene file");
    canvas.width = reader.u32();
    canvas.height = reader.u32();
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" })!;
    const [fov, near, far] = [reader.f32(), reader.f32(), reader.f32()];
    const shadowProjection = reader.floats(16);
    const shadowView = reader.floats(16);
    this.#device = new Device(gl, reader);
    this.#states = reader.list(() => reader.value());
    this.#values = reader.list(() => reader.value());
    const programs = this.#device.programs.length;
    this.#frameUniforms = [0, 1].map(() => Array.from({ length: programs }, () => []));
    for (let left = reader.u32(); left > 0; left -= 1) {
      const pass = reader.u32();
      const program = reader.u32();
      this.#frameUniforms[pass]![program]!.push({ index: reader.u32(), kind: reader.u32(), world: reader.floats(3) });
    }
    let id = 0;
    this.#packets = reader.list(() => {
      const [pass, program, vertexArray, state, shape, mode, count, first, indexKind, instances, batch, transparent, renderOrder] =
        reader.ints(13) as unknown as number[];
      const matrix = reader.floats(16);
      const center = reader.floats(3);
      const radius = reader.f32();
      const uniformCount = reader.u32();
      const textureCount = reader.u32();
      const values: number[] = [];
      const objects: number[] = [];
      for (let left = uniformCount; left > 0; left -= 1) {
        const uniform = reader.u32();
        const value = reader.i32();
        (value < 0 ? objects : values).push(uniform, value);
      }
      return {
        id: id++,
        pass: pass!,
        program: program!,
        vertexArray: vertexArray!,
        state: state!,
        shape: shape!,
        mode: mode!,
        count: count!,
        first: first!,
        indexKind: indexKind!,
        instances: instances!,
        batch: batch!,
        isTransparent: transparent === 1,
        renderOrder: renderOrder!,
        matrix,
        center,
        radius,
        values: Int32Array.from(values),
        objects: Int32Array.from(objects),
        textures: reader.ints(textureCount * 3),
        depth: 0,
      };
    });
    this.#shadowOrder = this.#packets.filter(({ pass }) => pass === 0);
    const inScene = this.#packets.filter(({ pass }) => pass === SCENE);
    this.#opaqueOrder = inScene
      .filter(({ isTransparent }) => !isTransparent)
      .sort((a, b) => a.renderOrder - b.renderOrder || a.program - b.program || a.state - b.state);
    this.#transparentOrder = inScene.filter(({ isTransparent }) => isTransparent);
    this.#commands = reader.list(() => reader.ints(reader.u32()));
    this.#batches = reader.list(() => new Batch(reader, this.#device));
    this.#agents = reader.list(() => new Agent(reader));
    const projection = mat4.perspective(fov!, canvas.width / canvas.height, near!, far!);
    this.#views = [createView(1, shadowView, shadowProjection), createView(2, new Float32Array(16), projection)];
  }

  isCompiled(): boolean {
    return this.#device.isCompiled();
  }

  findUniforms(): void {
    this.#device.findUniforms();
  }

  frame(index: number, eyeX: number, eyeY: number, eyeZ: number, x: number, z: number, fogNear: number, fogFar: number): void {
    this.#aim(eyeX, eyeY, eyeZ, x, z, fogNear, fogFar);
    this.simulate(index);
    const batches = this.#batches;
    for (let i = 0; i < batches.length; i += 1) batches[i]!.upload(this.#device);
    for (let i = 0; i < this.#commands.length; i += 1) this.#run(this.#commands[i]!);
  }

  simulate(index: number): void {
    const time = index * FRAME_SECONDS;
    const { planes } = this.#views[SCENE];
    for (let i = 0; i < this.#agents.length; i += 1) {
      const agent = this.#agents[i]!;
      if (agent.isSeen(planes)) agent.step(FRAME_SECONDS, time, this.#batches);
    }
  }

  #aim(eyeX: number, eyeY: number, eyeZ: number, x: number, z: number, fogNear: number, fogFar: number): void {
    const camera = this.#camera;
    if (
      camera[0] === eyeX && camera[1] === eyeY && camera[2] === eyeZ && camera[3] === x &&
      camera[4] === z && camera[5] === fogNear && camera[6] === fogFar
    ) {
      return;
    }
    camera.set([eyeX, eyeY, eyeZ, x, z, fogNear, fogFar]);
    const scene = this.#views[SCENE];
    scene.version += 1;
    scene.eye.set([eyeX, eyeY, eyeZ]);
    scene.fogNear[0] = fogNear;
    scene.fogFar[0] = fogFar;
    mat4.lookAt(scene.view, eyeX, eyeY, eyeZ, x, 0, z);
    mat4.multiply(scene.combined, scene.projection, scene.view);
    planesOf(scene.planes, scene.combined);
    for (const batch of this.#batches) batch.sortFrom(scene.eye[0]!, scene.eye[1]!, scene.eye[2]!);
    const m = scene.combined;
    for (const packet of this.#transparentOrder) {
      const [cx, cy, cz] = packet.center as unknown as [number, number, number];
      packet.depth =
        (m[2]! * cx + m[6]! * cy + m[10]! * cz + m[14]!) / (m[3]! * cx + m[7]! * cy + m[11]! * cz + m[15]!);
    }
    this.#transparentOrder.sort((a, b) => a.renderOrder - b.renderOrder || b.depth - a.depth || a.id - b.id);
  }

  #run(command: Int32Array): void {
    const { gl } = this.#device;
    switch (command[0]) {
      case 0:
        this.#draw(this.#packets[command[1]!]!, null);
        return;
      case 1:
        if (command[1] === 0) this.#drawAll(this.#shadowOrder, this.#views[0]);
        else {
          this.#drawAll(this.#opaqueOrder, this.#views[SCENE]);
          this.#drawAll(this.#transparentOrder, this.#views[SCENE]);
        }
        return;
      case 2:
        this.#device.bindFramebuffer(command[1]!, command[2]!);
        return;
      case 3:
        gl.viewport(command[1]!, command[2]!, command[3]!, command[4]!);
        return;
      case 4: {
        this.#device.useState(command[2]!, this.#states[command[2]!]!);
        const color = this.#values[command[3]!]!;
        gl.clearColor(color[0]!, color[1]!, color[2]!, color[3]!);
        gl.clear(command[1]!);
        return;
      }
      case 5:
        gl.blitFramebuffer(
          command[1]!, command[2]!, command[3]!, command[4]!, command[5]!,
          command[6]!, command[7]!, command[8]!, command[9]!, command[10]!,
        );
        return;
      default:
        gl.invalidateFramebuffer(command[1]!, command.subarray(2) as unknown as number[]);
    }
  }

  #drawAll(packets: readonly Packet[], view: View): void {
    for (let i = 0; i < packets.length; i += 1) this.#draw(packets[i]!, view);
  }

  #draw(packet: Packet, view: View | null): void {
    const device = this.#device;
    let batchLength = 0;
    if (view !== null) {
      const { planes } = view;
      if (packet.shape === 4) {
        batchLength = this.#batches[packet.batch]!.select(device, planes);
        if (batchLength === 0) return;
      } else if (packet.radius >= 0) {
        const x = packet.center[0]!;
        const y = packet.center[1]!;
        const z = packet.center[2]!;
        for (let at = 0; at < 24; at += 4) {
          if (planes[at]! * x + planes[at + 1]! * y + planes[at + 2]! * z + planes[at + 3]! < -packet.radius) return;
        }
      }
    }
    device.useProgram(packet.program);
    const program = device.programs[packet.program]!;
    const { held } = program;
    const { objects, values, textures } = packet;
    if (view !== null) {
      if (program.frameVersion !== view.version) {
        program.frameVersion = view.version;
        const uniforms = this.#frameUniforms[packet.pass]![packet.program]!;
        for (let i = 0; i < uniforms.length; i += 1) {
          const { index, kind, world } = uniforms[i]!;
          device.setFloats(program, index, this.#frameValue(view, kind, world));
        }
        for (let i = 0; i < objects.length; i += 2) held[objects[i]!] = -1;
      }
      const holder = -2 - packet.id;
      for (let i = 0; i < objects.length; i += 2) {
        const uniform = objects[i]!;
        if (held[uniform] === holder) continue;
        held[uniform] = holder;
        const kind = objects[i + 1]!;
        if (kind === -1) {
          device.setFloats(program, uniform, packet.matrix);
          continue;
        }
        mat4.multiply(scratchMatrix, view.view, packet.matrix);
        if (kind === -2) device.setFloats(program, uniform, scratchMatrix);
        else {
          mat4.normalMatrix(scratchNormal, scratchMatrix);
          device.setFloats(program, uniform, scratchNormal);
        }
      }
    }
    device.useState(packet.state, this.#states[packet.state]!);
    for (let i = 0; i < values.length; i += 2) {
      const uniform = values[i]!;
      const value = values[i + 1]!;
      if (held[uniform] === value) continue;
      held[uniform] = value;
      device.setValue(program, uniform, this.#values[value]!);
    }
    for (let i = 0; i < textures.length; i += 3) device.useTexture(textures[i]!, textures[i + 1]!, textures[i + 2]!);
    device.useVertexArray(packet.vertexArray);
    const { gl } = device;
    switch (packet.shape) {
      case 0:
        gl.drawArrays(packet.mode, packet.first, packet.count);
        return;
      case 1:
        gl.drawElements(packet.mode, packet.count, packet.indexKind, packet.first);
        return;
      case 2:
        gl.drawArraysInstanced(packet.mode, packet.first, packet.count, packet.instances);
        return;
      case 3:
        gl.drawElementsInstanced(packet.mode, packet.count, packet.indexKind, packet.first, packet.instances);
        return;
      default: {
        const { counts, starts } = this.#batches[packet.batch]!;
        device.drawMany(packet.mode, counts, starts, batchLength);
      }
    }
  }

  #frameValue(view: View, kind: number, world: Float32Array): Float32Array {
    if (kind === 0) return view.view;
    if (kind === 1) return view.projection;
    if (kind === 2) return view.eye;
    if (kind === 3) return view.fogNear;
    if (kind === 4) return view.fogFar;
    mat4.transform(scratchVector, view.view, world[0]!, world[1]!, world[2]!, kind === 6 ? 1 : 0);
    return scratchVector;
  }
}
