import type { FrontendBuildInfo } from "@t3-office/protocol";

const KEPT_KEY = "t3-office:kept-version";
const KEPT_FOR_MS = 24 * 60 * 60 * 1000;

interface KeptVersion {
  readonly build: FrontendBuildInfo;
  readonly keptAt: number;
}

declare global {
  interface Window {
    __T3_OFFICE_VERSIONS__?: { keep(build: FrontendBuildInfo): void; settle(): void };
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

async function openVersion({ earlyJs, entryJs, startFiles }: FrontendBuildInfo): Promise<void> {
  const ofKind = (extension: string) => startFiles.filter((file) => file.endsWith(extension));
  for (const href of ofKind(".js")) attach({ rel: "modulepreload", crossOrigin: "", href }).catch(() => undefined);
  for (const href of ofKind(".bin")) attach({ rel: "preload", as: "fetch", crossOrigin: "", href }).catch(() => undefined);
  const styles = ofKind(".css").map((href) => attach({ rel: "stylesheet", href }));
  await Promise.all([import(/* @vite-ignore */ earlyJs), ...styles]);
  await import(/* @vite-ignore */ entryJs);
}

const newest = JSON.parse(document.querySelector<HTMLMetaElement>('meta[name="build"]')!.content) as FrontendBuildInfo;
const kept = takeKeptVersion();
let opened = kept ?? newest;

window.__T3_OFFICE_VERSIONS__ = {
  keep: keepVersion,
  settle: () => (opened.buildId === newest.buildId ? keepVersion(newest) : fetchAhead(newest)),
};

openVersion(opened).catch((error: unknown) => {
  if (opened === newest) throw error;
  opened = newest;
  return openVersion(newest);
});
