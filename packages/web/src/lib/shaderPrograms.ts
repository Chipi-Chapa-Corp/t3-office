import * as THREE from "three";

const POLL_MS = 8;
const EXTENSIONS_ASKED_WHILE_COMPILING = ["WEBGL_multi_draw", "KHR_parallel_shader_compile"];
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const SCREEN_TRIANGLE = new THREE.BufferGeometry().setAttribute(
  "position",
  new THREE.BufferAttribute(new Float32Array([-1, 3, 0, -1, -1, 0, 3, -1, 0]), 3),
);
const SCREEN_CAMERA = new THREE.Camera();
const depthMaterials = new Map<string, THREE.MeshDepthMaterial>();

interface CompilingProgram {
  isReady(): boolean;
  getUniforms(): unknown;
  getAttributes(): unknown;
}

const linked = new WeakSet<CompilingProgram>();
const listeners = new Set<() => void>();
let progress = 0;

export function askExtensionsEarly(renderer: THREE.WebGLRenderer): void {
  for (const name of EXTENSIONS_ASKED_WHILE_COMPILING) renderer.extensions.has(name);
}

export function compileScreenMaterials(
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLRenderTarget | null,
  materials: readonly THREE.Material[],
): void {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  for (const material of materials) renderer.compile(new THREE.Mesh(SCREEN_TRIANGLE, material), SCREEN_CAMERA);
  renderer.setRenderTarget(before);
}

function depthMaterialFor(material: THREE.MeshStandardMaterial): THREE.MeshDepthMaterial {
  const { alphaMap, alphaTest, map } = material;
  const side = material.shadowSide ?? SHADOW_SIDE[material.side];
  const key = [side, map?.channel, alphaMap?.channel, alphaTest > 0].join();
  let depth = depthMaterials.get(key);
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({ alphaMap: alphaMap ?? null, alphaTest, map: map ?? null, side });
    depthMaterials.set(key, depth);
  }
  return depth;
}

export function shadowForms(drawables: readonly THREE.Object3D[]): readonly THREE.Object3D[] {
  return drawables.flatMap((drawable) => {
    if (!(drawable instanceof THREE.Mesh) || !drawable.castShadow || drawable.customDepthMaterial) return [];
    const surfaces = [drawable.material].flat() as THREE.MeshStandardMaterial[];
    return surfaces.map((surface) => Object.create(drawable, { material: { value: depthMaterialFor(surface) } }) as THREE.Object3D);
  });
}

export function getShaderProgress(): number {
  return progress;
}

export function onShaderProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function whenGpuFinishes(renderer: THREE.WebGLRenderer): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
  gl.flush();
  return new Promise((resolve) => {
    const poll = () => {
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
        setTimeout(poll, POLL_MS);
        return;
      }
      gl.deleteSync(fence);
      resolve();
    };
    setTimeout(poll, POLL_MS);
  });
}

export function whenProgramsReady(renderer: THREE.WebGLRenderer): Promise<void> | null {
  const live = renderer.info.programs as unknown as readonly CompilingProgram[];
  const requested = live.filter((program) => !linked.has(program));
  if (requested.length === 0) return null;
  const isEveryProgramReady = (): boolean => {
    const waiting = requested.filter((program) => live.includes(program) && !program.isReady()).length;
    const ready = 1 - waiting / live.length;
    if (ready > progress) {
      progress = ready;
      for (const listener of listeners) listener();
    }
    return waiting === 0;
  };
  const link = () => {
    for (const program of requested) {
      if (!live.includes(program)) continue;
      program.getUniforms();
      program.getAttributes();
      linked.add(program);
    }
  };
  return new Promise<void>((resolve) => {
    const poll = () => {
      if (isEveryProgramReady()) resolve();
      else setTimeout(poll, POLL_MS);
    };
    poll();
  })
    .then(() => whenGpuFinishes(renderer))
    .then(link);
}
