import type { RawShader } from "./gl/shaderSource.ts";
import type { SceneRenderer } from "./gl/sceneRenderer.ts";

const FADE_MS = 250;
const KEPT_KEY = "t3-office-full-look";
const KEPT_LIMIT = 64;
const QUICK_COMPILE_MS = 120;
const FULL_LOOK_GRACE_MS = 400;

function fingerprint({ vertexShader, fragmentShader }: RawShader): string {
  let hash = 0x811c9dc5;
  for (const source of [vertexShader, fragmentShader]) {
    for (let i = 0; i < source.length; i += 1) hash = Math.imul(hash ^ source.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

const readKept = (): readonly string[] => localStorage.getItem(KEPT_KEY)?.split(",") ?? [];

export function wereCompiledBefore(shaders: readonly RawShader[]): boolean {
  const kept = new Set(readKept());
  return shaders.every((shader) => kept.has(fingerprint(shader)));
}

export function rememberCompiled(shaders: readonly RawShader[]): void {
  const kept = [...new Set([...shaders.map(fingerprint), ...readKept()])];
  localStorage.setItem(KEPT_KEY, kept.slice(0, KEPT_LIMIT).join(","));
}

export class FullLookGrace {
  readonly #askedAt: number;
  #until: number | null = null;

  constructor(now: number) {
    this.#askedAt = now;
  }

  isOver(now: number): boolean {
    this.#until ??= now - this.#askedAt < QUICK_COMPILE_MS ? now + FULL_LOOK_GRACE_MS : now;
    return now >= this.#until;
  }
}

export function fadeFrom({ domElement: canvas }: SceneRenderer): (isInstant: boolean) => void {
  const still = document.createElement("canvas");
  still.width = canvas.width;
  still.height = canvas.height;
  still.getContext("2d")!.drawImage(canvas, 0, 0);
  still.style.cssText = `${canvas.style.cssText};position:absolute;inset:0;pointer-events:none`;
  canvas.after(still);
  return (isInstant) => {
    if (isInstant) return still.remove();
    void still.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: "forwards" }).finished.then(() => still.remove());
  };
}
