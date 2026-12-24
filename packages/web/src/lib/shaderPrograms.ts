import type * as THREE from "three";

const POLL_MS = 8;

interface CompilingProgram {
  isReady(): boolean;
  getUniforms(): unknown;
  getAttributes(): unknown;
}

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

export function whenProgramsReady(renderer: THREE.WebGLRenderer): Promise<void> {
  const live = renderer.info.programs as unknown as readonly CompilingProgram[];
  const requested = [...live];
  return new Promise((resolve) => {
    const poll = () => {
      const programs = requested.filter((program) => live.includes(program));
      const ready = programs.filter((program) => program.isReady()).length;
      if (ready > progress * programs.length) {
        progress = ready / programs.length;
        for (const listener of listeners) listener();
      }
      if (ready < programs.length) {
        setTimeout(poll, POLL_MS);
        return;
      }
      for (const program of programs) {
        program.getUniforms();
        program.getAttributes();
      }
      resolve();
    };
    poll();
  });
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
