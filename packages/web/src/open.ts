import type { FrontendBuildInfo } from "@t3-office/protocol";

const KEPT_KEY = "t3-office:kept-version";
const KEPT_FOR_MS = 24 * 60 * 60 * 1000;
const JOIN_TIMEOUT_MS = 30_000;
const READY_TIMEOUT_MS = 60_000;

interface KeptVersion {
  readonly build: FrontendBuildInfo;
  readonly keptAt: number;
}

declare global {
  interface Window {
    __T3_OFFICE_VERSIONS__?: { keep(build: FrontendBuildInfo): void; join(): void; settle(): void; giveUp(): void };
  }
}

function takeKeptVersion(): FrontendBuildInfo | null {
  const saved = localStorage.getItem(KEPT_KEY);
  localStorage.removeItem(KEPT_KEY);
  if (!saved) return null;
  const { build, keptAt } = JSON.parse(saved) as KeptVersion;
  return Date.now() - keptAt < KEPT_FOR_MS ? build : null;
}

function keepVersion(build: FrontendBuildInfo): void {
  const kept: KeptVersion = { build, keptAt: Date.now() };
  localStorage.setItem(KEPT_KEY, JSON.stringify(kept));
}

function fetchAhead({ startFiles }: FrontendBuildInfo): void {
  for (const file of startFiles) void fetch(file, { priority: "low" }).catch(() => undefined);
}

function attach(link: Partial<HTMLLinkElement>): Promise<void> {
  const element = Object.assign(document.createElement("link"), link);
  return new Promise((resolve, reject) => {
    element.onload = () => resolve();
    element.onerror = () => reject(new Error(`${element.href} did not load`));
    document.head.append(element);
  });
}

async function openVersion({ earlyJs, entryJs, startFiles }: FrontendBuildInfo, onMissing: () => void): Promise<void> {
  const ofKind = (extension: string) => startFiles.filter((file) => file.endsWith(extension));
  for (const href of ofKind(".js")) attach({ rel: "modulepreload", crossOrigin: "", href }).catch(() => undefined);
  for (const href of ofKind(".bin")) attach({ rel: "preload", as: "fetch", crossOrigin: "", href }).catch(onMissing);
  const styles = ofKind(".css").map((href) => attach({ rel: "stylesheet", href }));
  await Promise.all([import(/* @vite-ignore */ earlyJs), ...styles]);
  await import(/* @vite-ignore */ entryJs);
}

function openNewest(): void {
  openVersion(newest, () => undefined).catch((error: unknown) => console.error("[t3-office] the office did not open:", error));
}

function openKept(build: FrontendBuildInfo): void {
  let timer = 0;
  let patience = JOIN_TIMEOUT_MS;
  let isDecided = false;
  const stopWaiting = () => {
    window.clearTimeout(timer);
    isDecided = true;
  };
  const replace = () => {
    stopWaiting();
    localStorage.removeItem(KEPT_KEY);
    void opening.then(() => window.__T3_OFFICE_HOT__!.applyUpdate(newest, true), () => undefined);
  };
  const waitForReady = () => {
    window.clearTimeout(timer);
    if (!isDecided && !document.hidden) timer = window.setTimeout(replace, patience);
  };
  const opening = openVersion(build, replace);
  opening.catch(() => {
    stopWaiting();
    openNewest();
  });
  waitForReady();
  document.addEventListener("visibilitychange", waitForReady);
  window.__T3_OFFICE_VERSIONS__ = {
    keep: keepVersion,
    join() {
      patience = READY_TIMEOUT_MS;
      waitForReady();
    },
    settle() {
      stopWaiting();
      fetchAhead(newest);
    },
    giveUp: replace,
  };
}

const newest = JSON.parse(document.querySelector<HTMLMetaElement>('meta[name="build"]')!.content) as FrontendBuildInfo;
const kept = takeKeptVersion();
if (kept && kept.buildId !== newest.buildId) {
  openKept(kept);
} else {
  window.__T3_OFFICE_VERSIONS__ = {
    keep: keepVersion,
    join: () => undefined,
    settle: () => keepVersion(newest),
    giveUp: () => localStorage.removeItem(KEPT_KEY),
  };
  openNewest();
}
