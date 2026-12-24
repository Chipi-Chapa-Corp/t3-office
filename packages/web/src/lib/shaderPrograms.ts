import type * as THREE from "three";

const POLL_MS = 8;

interface CompilingProgram {
  isReady(): boolean;
  getUniforms(): unknown;
  getAttributes(): unknown;
}

const linked = new WeakSet<CompilingProgram>();
const listeners = new Set<() => void>();
let progress = 0;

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
