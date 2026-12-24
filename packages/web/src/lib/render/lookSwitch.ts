import type { SceneRenderer } from "./gl/sceneRenderer.ts";

const FADE_MS = 250;
const KEPT_KEY = "t3-office-full-look";
const BUILD = import.meta.url;

export function isFullLookKept(): boolean {
  return localStorage.getItem(KEPT_KEY) === BUILD;
}

export function keepFullLook(): void {
  localStorage.setItem(KEPT_KEY, BUILD);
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
