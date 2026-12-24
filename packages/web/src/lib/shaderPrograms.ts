import type * as THREE from "three";
import type { SceneProgram } from "./render/gl/program.ts";
import type { SceneRenderer } from "./render/gl/sceneRenderer.ts";
import { FullScreenQuad } from "./render/gl/screenPasses.ts";

const POLL_MS = 8;
const linked = new WeakSet<SceneProgram>();
const listeners = new Set<() => void>();
let progress = 0;

export function compileScreenMaterials(
  renderer: SceneRenderer,
  target: THREE.WebGLRenderTarget | null,
  materials: readonly THREE.Material[],
): void {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  for (const material of materials) new FullScreenQuad(material).compile(renderer);
  renderer.setRenderTarget(before);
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

export function whenGpuFinishes(renderer: SceneRenderer): Promise<void> {
  const gl = renderer.getContext();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve) => {
    const poll = () => {
      if (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
        setTimeout(poll, POLL_MS);
        return;
      }
      gl.deleteSync(fence);
      resolve();
    };
    setTimeout(poll, POLL_MS);
  });
}

export function whenProgramsReady(renderer: SceneRenderer, needed: Iterable<SceneProgram> = renderer.programs): Promise<void> | null {
  const live = renderer.programs;
  const requested = [...needed].filter((program) => !linked.has(program));
  if (requested.length === 0) return null;
  const isEveryProgramReady = (): boolean => {
    const ready = live.filter((program) => program.isReady()).length / live.length;
    if (ready > progress) {
      progress = ready;
      for (const listener of listeners) listener();
    }
    return requested.every((program) => program.isReady());
  };
  const link = () => {
    for (const program of requested) {
      program.link();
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
