import initRust, { Scene as RustScene } from "../pkg/rust_scene.js";
import { measureFrames } from "./bench.ts";
import { cameraAt, type CameraPath } from "./format.ts";
import { TwinScene } from "./twin.ts";

interface Engine {
  isCompiled(): boolean;
  findUniforms(): void;
  simulate(index: number): void;
  frame(index: number, eyeX: number, eyeY: number, eyeZ: number, x: number, z: number, fogNear: number, fogFar: number): void;
}

declare global {
  interface Window {
    player: {
      readonly startup: Record<string, number>;
      frame(index: number, path: CameraPath): void;
      run(first: number, count: number, path: CameraPath): ReturnType<typeof measureFrames>;
      simulate(count: number, path: CameraPath): number;
      snapshot(): string;
    };
  }
}

const query = new URLSearchParams(location.search);
const engineName = query.get("engine") ?? "rust";
const world = query.get("world") ?? "crowd";
const canvas = document.querySelector("canvas")!;
const startup: Record<string, number> = {};
const mark = (name: string) => {
  startup[name] = performance.now();
};

const sceneRequest = fetch(`scenes/${world}.bin`).then((response) => response.arrayBuffer());
const wasm = engineName === "rust" ? await initRust({ module_or_path: "pkg/rust_scene_bg.wasm" }) : null;
mark("code");
const data = new Uint8Array(await sceneRequest);
mark("download");
const engine: Engine = engineName === "rust" ? new RustScene(canvas, data) : new TwinScene(canvas, data);
mark("build");
await new Promise<void>((resolve) => {
  const poll = () => (engine.isCompiled() ? resolve() : setTimeout(poll, 4));
  poll();
});
engine.findUniforms();
mark("shaders");

const frame = (index: number, path: CameraPath) => {
  const { eye, target, fogNear, fogFar } = cameraAt(index, path);
  engine.frame(index, ...eye, target[0], target[2], fogNear, fogFar);
};
const gl = canvas.getContext("webgl2")!;

if (query.has("bench")) {
  if (!query.has("parity")) frame(0, { x: 20.8, z: 83, zoom: 1, swing: 0 });
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
  gl.flush();
  await new Promise<void>((resolve) => {
    const poll = () => (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED ? resolve() : setTimeout(poll, 1));
    poll();
  });
  mark("firstFrame");
  window.player = {
    startup,
    frame,
    run: (first, count, path) => measureFrames(gl, first, count, (index) => frame(index, path)),
    simulate: (count, path) => {
      frame(1, path);
      for (let index = 0; index < 600; index += 1) engine.simulate(index);
      const started = performance.now();
      for (let index = 0; index < count; index += 1) engine.simulate(600 + index);
      return (performance.now() - started) / count;
    },
    snapshot: () => canvas.toDataURL("image/png"),
  };
} else {
  const view = { x: 20.8, z: 83, zoom: 1, yaw: Math.atan2(12.2, 14.8) };
  const costs: number[] = [];
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    view.zoom = Math.min(5, Math.max(0.35, view.zoom * Math.exp(event.deltaY * 0.001)));
  }, { passive: false });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => canvas.setPointerCapture(event.pointerId));
  canvas.addEventListener("pointermove", (event) => {
    if (event.buttons === 2) view.yaw -= event.movementX * 0.005;
    if (event.buttons !== 1) return;
    const scale = 0.017 * view.zoom;
    const right = -event.movementX * scale;
    const toward = -event.movementY * scale * 1.5;
    view.x += Math.cos(view.yaw) * right + Math.sin(view.yaw) * toward;
    view.z += -Math.sin(view.yaw) * right + Math.cos(view.yaw) * toward;
  });
  const label = document.querySelector("output")!;
  let index = 0;
  const animate = () => {
    requestAnimationFrame(animate);
    const level = Math.hypot(12.2, 14.8) * view.zoom;
    const fogNear = Math.hypot(12.2, 15.8, 14.8) * view.zoom + 6;
    const started = performance.now();
    engine.frame(
      index, view.x + Math.sin(view.yaw) * level, 15.8 * view.zoom, view.z + Math.cos(view.yaw) * level,
      view.x, view.z, fogNear, fogNear + 72,
    );
    costs.push(performance.now() - started);
    index += 1;
    if (costs.length < 60) return;
    const memory = wasm ? `, wasm ${(wasm.memory.buffer.byteLength / 2 ** 20).toFixed(0)} MB` : "";
    label.textContent = `${engineName}: ${costs.sort((a, b) => a - b)[30]!.toFixed(2)} ms of CPU per frame${memory}`;
    costs.length = 0;
  };
  animate();
}
