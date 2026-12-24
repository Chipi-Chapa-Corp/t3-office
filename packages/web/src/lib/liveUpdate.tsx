import { StrictMode, useEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";
import { pageValue } from "./pageState.ts";
import { releaseVersion } from "./versionLife.ts";

const QUIET_MS = 10_000;
const READY_TIMEOUT_MS = 60_000;
const STILL_FADE_MS = 200;
const INPUT_EVENTS = ["pointerdown", "pointermove", "wheel", "keydown", "visibilitychange"] as const;

interface HotRuntime {
  registerApp?(App: ComponentType): void;
  applyUpdate(build: FrontendBuildInfo): void;
}

declare global {
  interface Window {
    __T3_OFFICE_HOT__?: HotRuntime;
  }
}

const handover = pageValue<{ onReady: (() => void) | null }>("handover", () => ({ onReady: null }));
const previousConnections = pageValue<(() => void)[]>("previous-connections", () => []);

export function leaveAfterHandover(leave: () => void): void {
  if (handover.onReady) previousConnections.push(leave);
  else leave();
}

export function announceJoined(): void {
  for (const leave of previousConnections.splice(0)) leave();
}

export function announceReady(): void {
  handover.onReady?.();
}

export function useLiveUpdate(build: FrontendBuildInfo | null, isBusy: boolean): void {
  useEffect(
    () => () => {
      if (handover.onReady) releaseVersion();
    },
    [],
  );
  useEffect(() => {
    if (!build || isBusy) return;
    let timer = 0;
    const waitForQuiet = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => window.__T3_OFFICE_HOT__?.applyUpdate(build),
        document.hidden ? 0 : QUIET_MS,
      );
    };
    waitForQuiet();
    for (const event of INPUT_EVENTS) window.addEventListener(event, waitForQuiet, true);
    return () => {
      window.clearTimeout(timer);
      for (const event of INPUT_EVENTS) window.removeEventListener(event, waitForQuiet, true);
    };
  }, [build, isBusy]);
}

function fileName(url: string): string {
  return url.split("?")[0]!.split("/").at(-1)!;
}

function loadStylesheet(href: string): Promise<void> {
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`Failed to load stylesheet ${href}`));
    document.head.appendChild(link);
  });
}

function copyPixels(source: HTMLCanvasElement, target: HTMLCanvasElement): void {
  if (source.width > 0 && source.height > 0) target.getContext("2d")!.drawImage(source, 0, 0);
}

function showStill(container: HTMLElement): HTMLElement {
  const still = container.cloneNode(true) as HTMLElement;
  still.removeAttribute("id");
  still.inert = true;
  still.style.cssText = `position:fixed;inset:0;z-index:2147483647;transition:opacity ${STILL_FADE_MS}ms`;
  const originals = container.querySelectorAll("*");
  document.body.appendChild(still);
  still.querySelectorAll("*").forEach((copy, index) => {
    const original = originals[index]!;
    if (copy instanceof HTMLCanvasElement) copyPixels(original as HTMLCanvasElement, copy);
    if (copy instanceof HTMLTextAreaElement) copy.value = (original as HTMLTextAreaElement).value;
    if (original.scrollTop > 0) copy.scrollTop = original.scrollTop;
  });
  return still;
}

async function takeStill(container: HTMLElement): Promise<HTMLElement | null> {
  if (document.hidden) return null;
  await new Promise(requestAnimationFrame);
  return showStill(container);
}

export function startApp(container: HTMLElement, App: ComponentType, entryUrl: string): void {
  let shown = App;
  let previous: ComponentType | null = null;
  let currentEntry = fileName(entryUrl);
  const loadedApps = new Map([[currentEntry, App]]);
  let registered: ComponentType | null = null;
  let isUpdating = false;

  const render = (next: ComponentType) => {
    shown = next;
    const Shown = next;
    root.render(
      <StrictMode>
        <Shown />
      </StrictMode>,
    );
  };

  const root = createRoot(container, {
    onUncaughtError: (error) => {
      console.error("[t3-office] the office crashed:", error);
      if (!previous) return;
      const working = previous;
      previous = null;
      render(working);
      announceReady();
    },
  });

  const update = async (build: FrontendBuildInfo) => {
    await import(/* @vite-ignore */ withBasePath(build.entryJs));
    const entry = fileName(build.entryJs);
    const next = loadedApps.get(entry) ?? registered!;
    loadedApps.set(entry, next);
    const previousStyles = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
    const stylesheets = build.cssFiles.map(withBasePath);
    await Promise.all(stylesheets.map(loadStylesheet));
    const still = await takeStill(container);
    await new Promise<void>((resolve) => {
      handover.onReady = resolve;
      window.setTimeout(resolve, READY_TIMEOUT_MS);
      previous = shown;
      render(next);
    });
    handover.onReady = null;
    if (still) {
      still.style.opacity = "0";
      window.setTimeout(() => still.remove(), STILL_FADE_MS);
    }
    currentEntry = entry;
    if (shown !== next) return;
    previous = null;
    for (const link of previousStyles) {
      if (!stylesheets.includes(link.getAttribute("href")!)) link.remove();
    }
  };

  window.__T3_OFFICE_HOT__ = {
    registerApp(next) {
      registered = next;
    },
    applyUpdate(build) {
      if (isUpdating || !build.entryJs || fileName(build.entryJs) === currentEntry) return;
      isUpdating = true;
      update(build)
        .catch((error: unknown) => console.error("[t3-office] live update failed:", error))
        .finally(() => (isUpdating = false));
    },
  };
  render(App);
}
