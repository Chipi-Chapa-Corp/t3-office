import { StrictMode, useEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { FrontendBuildInfo } from "@t3-office/protocol";
import { reportFault } from "./faults.ts";
import { pageValue } from "./pageState.ts";
import { releaseAll } from "./releases.ts";

const QUIET_MS = 10_000;
const HIDDEN_MS = 1_000;
const READY_TIMEOUT_MS = 60_000;
const STILL_FADE_MS = 200;
const INPUT_EVENTS = ["pointerdown", "pointermove", "wheel", "keydown", "visibilitychange"] as const;

interface HotRuntime {
  registerApp?(App: ComponentType, prepared: Promise<unknown>): void;
  applyUpdate(build: FrontendBuildInfo, isUrgent: boolean): void;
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
  window.__T3_OFFICE_VERSIONS__?.join();
}

export function announceReady(): void {
  handover.onReady?.();
  window.__T3_OFFICE_VERSIONS__?.settle();
}

export function useLiveUpdate(build: FrontendBuildInfo | null, isBusy: boolean): void {
  useEffect(
    () => () => {
      if (handover.onReady) releaseAll();
    },
    [],
  );
  useEffect(() => {
    if (!build || isBusy) return;
    let timer = 0;
    const waitForQuiet = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          window.__T3_OFFICE_HOT__?.applyUpdate(build, false);
          waitForQuiet();
        },
        document.hidden ? HIDDEN_MS : QUIET_MS,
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

function styleLinks(): HTMLLinkElement[] {
  return [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
}

function removeStyles(hrefs: readonly string[], kept: readonly string[]): void {
  for (const link of styleLinks()) {
    const href = link.getAttribute("href")!;
    if (hrefs.includes(href) && !kept.includes(href)) link.remove();
  }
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
  let onCrash: ((error: unknown) => void) | null = null;
  let currentEntry = fileName(entryUrl);
  const loadedApps = new Map([[currentEntry, App]]);
  const refusedEntries = new Set<string>();
  let registered: { readonly App: ComponentType; readonly prepared: Promise<unknown> } | null = null;
  let isUpdating = false;
  let hasFailed = false;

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
      if (onCrash) onCrash(error);
      else window.__T3_OFFICE_VERSIONS__?.giveUp();
    },
  });

  const showUntilReady = async (next: ComponentType) => {
    const settled = new AbortController();
    try {
      await new Promise<void>((resolve, reject) => {
        handover.onReady = resolve;
        onCrash = reject;
        let timer = 0;
        const waitForReady = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (document.hidden) resolve();
            else reject(new Error(`Not ready after ${READY_TIMEOUT_MS} ms`));
          }, READY_TIMEOUT_MS);
        };
        waitForReady();
        document.addEventListener("visibilitychange", waitForReady, { signal: settled.signal });
        render(next);
      });
    } finally {
      settled.abort();
      handover.onReady = null;
      onCrash = null;
    }
  };

  const load = async ({ entryJs }: FrontendBuildInfo) => {
    await import(/* @vite-ignore */ entryJs);
    const { App: next, prepared } = registered!;
    await prepared;
    loadedApps.set(fileName(entryJs), next);
    return next;
  };

  const update = async (build: FrontendBuildInfo, next: ComponentType) => {
    const entry = fileName(build.entryJs);
    const working = shown;
    const workingStyles = styleLinks().map((link) => link.getAttribute("href")!);
    await Promise.all(build.cssFiles.map(loadStylesheet));
    const still = await takeStill(container);
    try {
      await showUntilReady(next);
      currentEntry = entry;
      hasFailed = false;
      removeStyles(workingStyles, build.cssFiles);
      window.__T3_OFFICE_VERSIONS__?.keep(build);
    } catch (error) {
      removeStyles(build.cssFiles, workingStyles);
      await showUntilReady(working);
      refusedEntries.add(entry);
      reportFault(
        `version ${build.buildId}`,
        error instanceof Error ? `${error.message}\n${error.stack}` : String(error),
      );
    } finally {
      if (still) {
        still.style.opacity = "0";
        window.setTimeout(() => still.remove(), STILL_FADE_MS);
      }
    }
  };

  window.__T3_OFFICE_HOT__ = {
    registerApp(App, prepared) {
      registered = { App, prepared };
    },
    applyUpdate(build, isUrgent) {
      hasFailed ||= isUrgent;
      if (isUpdating || !build.entryJs) return;
      const entry = fileName(build.entryJs);
      if (entry === currentEntry || refusedEntries.has(entry)) return;
      isUpdating = true;
      const loaded = loadedApps.get(entry);
      Promise.resolve(loaded ?? load(build))
        .then((next) => (loaded || hasFailed ? update(build, next) : undefined))
        .catch((error: unknown) => console.error("[t3-office] live update failed:", error))
        .finally(() => (isUpdating = false));
    },
  };
  render(App);
}
