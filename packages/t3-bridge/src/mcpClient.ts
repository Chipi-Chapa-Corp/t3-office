import {
  type Ask,
  type AskAnswers,
  createStandSummary,
  type T3ActivityItem,
  type T3Attachment,
  type T3AttachmentKind,
  type T3BrowserTab,
  type T3BrowserTabViewport,
  type T3DevicePlatform,
  type T3DeviceSession,
  type T3DeviceStatus,
  type T3InteractionMode,
  T3InteractionModeSchema,
  type T3Message,
  type T3ModelDescriptor,
  type T3ModelOption,
  type T3ModelOptionValue,
  type T3ModelSelection,
  type T3Project,
  type T3ProviderDescriptor,
  type T3ReadThreadResult,
  type T3RuntimeMode,
  T3RuntimeModeSchema,
  type T3SendMode,
  type T3StandSummary,
  type T3SubagentNode,
  type T3ThreadConfig,
  type T3ThreadStatus,
  T3ThreadStatusSchema,
  type T3ThreadSummary,
  type UploadAttachmentInput,
} from "@t3-office/protocol";
import { answerAsk, listAsks } from "./asks.ts";
import type { T3Transport } from "./transport.ts";

function classifyAttachmentKind(mimeType: string, name: string): T3AttachmentKind {
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.startsWith("image/")) return "image";
  if (lowerMime.startsWith("video/")) return "video";
  if (lowerMime.startsWith("audio/")) return "audio";
  const lowerName = name.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(lowerName)) return "image";
  if (/\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(lowerName)) return "video";
  if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(lowerName)) return "audio";
  return "file";
}

function guessMimeTypeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".mp4") || lower.endsWith(".m4v")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg") || lower.endsWith(".opus")) return "audio/ogg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".flac")) return "audio/flac";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "application/octet-stream";
}

const ATTACHED_SAVED_LINE_RE =
  /^\[Attached\s+(?:image|file|video|audio)\s+"([^"]+)"\s+is saved at:\s*(.+?)\]\s*$/i;

function extractInlineSavedAttachments(
  text: string,
  msgIndex: number,
  existingUrls: ReadonlySet<string>,
): { text: string; attachments: T3Attachment[] } {
  const lines = text.split(/\r?\n/);
  const keptLines: string[] = [];
  const extracted: T3Attachment[] = [];
  let idx = 0;

  for (const line of lines) {
    const match = ATTACHED_SAVED_LINE_RE.exec(line.trim());
    if (match && match[1] && match[2]) {
      const name = match[1].trim();
      const savedPath = match[2].trim();
      if (savedPath.length > 0 && !existingUrls.has(savedPath)) {
        const mimeType = guessMimeTypeFromName(name);
        extracted.push({
          id: `${msgIndex}-saved-${idx++}`,
          name,
          mimeType,
          url: savedPath,
          kind: classifyAttachmentKind(mimeType, name),
        });
      }
      continue;
    }
    keptLines.push(line);
  }

  if (extracted.length === 0) {
    return { text, attachments: [] };
  }
  return {
    text: keptLines.join("\n").trim(),
    attachments: extracted,
  };
}

function asIntPosition(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) ? value : undefined;
}

interface JsonRpcResponse {
  readonly id?: number | string;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asNonNegativeInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

const IMAGE_PATH_RE =
  /(?:file:\/\/)?(\/[^\s"'`<>()[\]{},;\\]+\.(?:png|jpe?g|webp|gif|avif|bmp|svg))/gi;
const MARKDOWN_MEDIA_RE = /!\[[^\]]*\]\(([^)\s]+)\)/g;
const HTTP_URL_RE = /https?:\/\/[^\s"'`<>()[\]{}]+/gi;

const BROWSER_TOOL_RE =
  /(?:^|[:/._\-\s])(preview_(?:open|navigate|status|snapshot|screenshot|resize|act|evaluate|dialog|set_appearance|close)|t3_preview_close|chrome_tab|firefox_tab|opera_tab|browser_(?:open|navigate|tab|tabs|status|screenshot|close))(?:$|[:/._\-\s])/i;

const BROWSER_CLOSE_RE = /(?:t3_preview_close|preview_close|browser_close)/i;

const DEVICE_TOOL_RE =
  /(?:^|[:/._\-\s])(device_(?:open|list|screenshot|close|status|tap|act)|simulator_open|emulator_open|agent-device)(?:$|[:/._\-\s])/i;

const DEVICE_LIST_RE = /(?:^|[:/._\-\s])device_list(?:$|[:/._\-\s])/i;
const DEVICE_CLOSE_RE = /(?:^|[:/._\-\s])device_close(?:$|[:/._\-\s])/i;

function normalizeMediaDedupKey(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.startsWith("file://")
    ? decodeURIComponent(trimmed.slice("file://".length))
    : trimmed;
  if (stripped.startsWith("/api/hosts/") || stripped.startsWith("/api/office-attachments/")) {
    return stripped;
  }
  const withoutHash = stripped.split("#")[0] ?? stripped;
  if (withoutHash.startsWith("http://") || withoutHash.startsWith("https://")) {
    return withoutHash;
  }
  return withoutHash.split("?")[0] ?? withoutHash;
}

function isMediaAttachmentKind(kind: T3AttachmentKind): boolean {
  return kind === "image" || kind === "video" || kind === "audio";
}

function isCleanMediaPath(rawPath: string): boolean {
  const cleaned = rawPath.replace(/\\+$/, "").trim();
  if (cleaned.length === 0) return false;
  if (
    cleaned.includes("/node_modules/") ||
    cleaned.includes("/public/textures/") ||
    /[*?{}$[\]<>]/.test(cleaned) ||
    cleaned.includes("..")
  ) {
    return false;
  }
  return true;
}

function extractEmbeddedJsonRecords(text: string): Record<string, unknown>[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  const results: Record<string, unknown>[] = [];
  const pushParsed = (value: unknown) => {
    const rec = asRecord(value);
    if (rec) {
      results.push(rec);
    } else if (Array.isArray(value)) {
      for (const entry of value) {
        const entryRec = asRecord(entry);
        if (entryRec) results.push(entryRec);
      }
    }
  };
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      pushParsed(JSON.parse(trimmed));
      return results;
    } catch {
      void 0;
    }
  }
  let idx = 0;
  while (idx < trimmed.length && results.length < 8) {
    const start = trimmed.indexOf("{", idx);
    if (start === -1) break;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;
    for (let j = start; j < trimmed.length; j += 1) {
      const ch = trimmed[j]!;
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }
    if (end === -1) break;
    const slice = trimmed.slice(start, end + 1);
    try {
      pushParsed(JSON.parse(slice));
    } catch {
      void 0;
    }
    idx = end + 1;
  }
  return results;
}

function collectCandidateRecords(rec: Record<string, unknown>, rawText: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const queue: unknown[] = [
    rec,
    rec.input,
    rec.args,
    rec.arguments,
    rec.output,
    rec.result,
    rec.structuredContent,
    rec.data,
    rec.payload,
    rec.metadata,
  ];
  const seen = new Set<Record<string, unknown>>();
  while (queue.length > 0) {
    const next = queue.shift();
    if (typeof next === "string") {
      for (const parsed of extractEmbeddedJsonRecords(next)) {
        if (!seen.has(parsed)) {
          seen.add(parsed);
          out.push(parsed);
        }
      }
      continue;
    }
    const obj = asRecord(next);
    if (!obj || seen.has(obj)) continue;
    seen.add(obj);
    out.push(obj);
    if (obj.structuredContent !== undefined) queue.push(obj.structuredContent);
    if (obj.result !== undefined) queue.push(obj.result);
    if (obj.output !== undefined) queue.push(obj.output);
    if (obj.data !== undefined) queue.push(obj.data);
  }
  if (rawText.includes("{")) {
    for (const parsed of extractEmbeddedJsonRecords(rawText)) {
      if (!seen.has(parsed)) {
        seen.add(parsed);
        out.push(parsed);
      }
    }
  }
  return out;
}

function normalizeScreenshotRef(value: unknown): string | null {
  const str = asString(value)?.trim();
  if (!str) return null;
  if (str.startsWith("data:image/")) return str;
  if (str.startsWith("http://") || str.startsWith("https://")) return str;
  if (str.startsWith("t3-attachment://") || str.startsWith("/api/")) return str;
  const cleaned = str.startsWith("file://") ? decodeURIComponent(str.slice("file://".length)) : str;
  if (!isCleanMediaPath(cleaned)) return null;
  if (classifyAttachmentKind("", cleaned) === "image") return cleaned;
  return null;
}

function extractScreenshotFromRecord(rec: Record<string, unknown>): string | null {
  for (const key of [
    "screenshotUrl",
    "screenshotPath",
    "imagePath",
    "imageUrl",
    "previewImage",
    "thumbnailUrl",
    "snapshotPath",
    "filePath",
    "path",
  ]) {
    const candidate = normalizeScreenshotRef(rec[key]);
    if (candidate) return candidate;
  }
  if (Array.isArray(rec.attachments)) {
    for (const rawAtt of rec.attachments) {
      const att = asRecord(rawAtt);
      if (!att) continue;
      const url = asString(att.url);
      const mimeType = asString(att.mimeType) ?? "";
      const name = asString(att.name) ?? "";
      if (url && classifyAttachmentKind(mimeType, name || url) === "image") {
        return url;
      }
    }
  }
  return null;
}

function extractScreenshotFromText(text: string): string | null {
  IMAGE_PATH_RE.lastIndex = 0;
  let lastMatch: string | null = null;
  let match = IMAGE_PATH_RE.exec(text);
  while (match !== null) {
    if (match[1] && isCleanMediaPath(match[1])) {
      lastMatch = match[1];
    }
    match = IMAGE_PATH_RE.exec(text);
  }
  return lastMatch;
}

function resolvePreviewTargetUrl(rec: Record<string, unknown>): string | null {
  const direct = asString(rec.url)?.trim() ?? asString(rec.href)?.trim() ?? asString(rec.pageUrl)?.trim();
  if (direct && direct.length > 0) {
    return direct;
  }
  const target = asRecord(rec.target);
  if (!target) return null;
  const targetUrl = asString(target.url)?.trim();
  if (targetUrl) return targetUrl;
  const port = asFiniteNumber(target.port);
  if (port !== null && port > 0 && port < 65536) {
    const protocol = asString(target.protocol) === "https" ? "https" : "http";
    const rawPath = asString(target.path)?.trim() ?? "";
    const normalizedPath = rawPath.length === 0 ? "" : rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    return `${protocol}://localhost:${Math.round(port)}${normalizedPath}`;
  }
  return null;
}

function deriveTabTitle(explicitTitle: string | null, url: string, fallbackId: string): string {
  const cleanTitle = explicitTitle?.trim();
  if (cleanTitle && cleanTitle.length > 0 && !BROWSER_TOOL_RE.test(cleanTitle)) {
    return cleanTitle;
  }
  if (url.length > 0) {
    try {
      const parsed = new URL(url.includes("://") ? url : `https://${url}`);
      const pathPart = parsed.pathname === "/" ? "" : parsed.pathname;
      return `${parsed.host}${pathPart}`.slice(0, 80);
    } catch {
      return url.slice(0, 80);
    }
  }
  return fallbackId;
}

function normalizeBrowserTabKey(tabId: string | null, url: string): string | null {
  if (tabId && tabId.trim().length > 0) {
    return `id:${tabId.trim()}`;
  }
  const trimmedUrl = url.trim();
  if (trimmedUrl.length > 0) {
    return `url:${trimmedUrl.replace(/\/+$/, "")}`;
  }
  return null;
}

function parseViewport(rec: Record<string, unknown>): T3BrowserTabViewport | null {
  const vp = asRecord(rec.viewport) ?? rec;
  const width = asNonNegativeInt(vp.width);
  const height = asNonNegativeInt(vp.height);
  if (width && height && width >= 100 && height >= 100) {
    return { width, height };
  }
  return null;
}

function parseDevicePlatform(raw: unknown, nameHint = ""): T3DevicePlatform {
  const hay = `${asString(raw) ?? ""} ${nameHint}`.toLowerCase();
  if (
    hay.includes("ios") ||
    hay.includes("iphone") ||
    hay.includes("ipad") ||
    hay.includes("watchos") ||
    hay.includes("xcode")
  ) {
    return "ios";
  }
  if (
    hay.includes("android") ||
    hay.includes("pixel") ||
    hay.includes("emulator") ||
    hay.includes("wear") ||
    hay.includes("galaxy")
  ) {
    return "android";
  }
  return "other";
}

function parseDeviceStatus(rec: Record<string, unknown>): T3DeviceStatus {
  if (rec.booted === true) return "booted";
  const raw = asString(rec.status)?.trim().toLowerCase() ?? asString(rec.state)?.trim().toLowerCase();
  if (raw === "booted" || raw === "running" || raw === "online" || raw === "ready") return "booted";
  if (raw === "offline" || raw === "shutdown" || raw === "stopped" || raw === "disconnected") {
    return "offline";
  }
  if (raw === "idle") return "idle";
  return "open";
}

function extractSummaryStandCounts(rec: Record<string, unknown>): T3StandSummary | null {
  const explicitMedia = asNonNegativeInt(rec.mediaCount);
  const explicitBrowser = asNonNegativeInt(rec.browserTabCount);
  const explicitDevice = asNonNegativeInt(rec.deviceCount);

  const rawTabs =
    (Array.isArray(rec.previewTabs) && rec.previewTabs) ||
    (Array.isArray(rec.browserTabs) && rec.browserTabs) ||
    (Array.isArray(rec.tabs) && rec.tabs) ||
    (Array.isArray(rec.openTabs) && rec.openTabs) ||
    (Array.isArray(asRecord(rec.preview)?.tabs) && (asRecord(rec.preview)?.tabs as unknown[])) ||
    null;
  const rawDevices =
    (Array.isArray(rec.openDevices) && rec.openDevices) ||
    (Array.isArray(rec.deviceSessions) && rec.deviceSessions) ||
    (Array.isArray(rec.devices) && rec.devices) ||
    (Array.isArray(asRecord(rec.devicePanel)?.open) && (asRecord(rec.devicePanel)?.open as unknown[])) ||
    null;
  const rawMedia =
    (Array.isArray(rec.media) && rec.media) ||
    (Array.isArray(rec.attachments) && rec.attachments) ||
    null;

  if (
    explicitMedia === null &&
    explicitBrowser === null &&
    explicitDevice === null &&
    rawTabs === null &&
    rawDevices === null &&
    rawMedia === null
  ) {
    return null;
  }

  return createStandSummary({
    mediaCount: explicitMedia ?? rawMedia?.length ?? 0,
    browserTabCount: explicitBrowser ?? rawTabs?.length ?? 0,
    deviceCount: explicitDevice ?? rawDevices?.length ?? 0,
  });
}

export function extractThreadStandsData(options: {
  readonly msgData: Record<string, unknown> | null;
  readonly activityData: Record<string, unknown> | null;
  readonly messages: readonly T3Message[];
  readonly mediaActivity: readonly T3ActivityItem[];
  readonly activityItems: readonly unknown[];
}): {
  readonly browserTabs: T3BrowserTab[];
  readonly devices: T3DeviceSession[];
  readonly standSummary: T3StandSummary;
} {
  const { msgData, activityData, messages, mediaActivity, activityItems } = options;

  const browserMap = new Map<string, T3BrowserTab>();
  const deviceCatalog = new Map<string, Partial<T3DeviceSession>>();
  const deviceMap = new Map<string, T3DeviceSession>();
  const fallbackIso = new Date().toISOString();

  const upsertBrowserTab = (
    raw: Record<string, unknown>,
    updatedAt: string,
    fallbackScreenshot: string | null = null,
  ) => {
    const tabId =
      asString(raw.tabId)?.trim() ??
      asString(raw.browserTabId)?.trim() ??
      asString(raw.previewTabId)?.trim() ??
      asString(raw.id)?.trim() ??
      null;
    const url = resolvePreviewTargetUrl(raw) ?? "";
    const key = normalizeBrowserTabKey(tabId, url);
    if (!key) return;
    if (!tabId && !url) return;

    const existing = browserMap.get(key);
    const mergedUrl = url || existing?.url || "";
    const explicitTitle = asString(raw.title) ?? asString(raw.pageTitle) ?? asString(raw.label);
    const mergedTitle = deriveTabTitle(explicitTitle ?? existing?.title ?? null, mergedUrl, tabId ?? "Tab");
    const screenshotUrl =
      extractScreenshotFromRecord(raw) ?? fallbackScreenshot ?? existing?.screenshotUrl ?? null;
    const viewport = parseViewport(raw) ?? existing?.viewport ?? null;
    const loading =
      typeof raw.loading === "boolean" ? raw.loading : (existing?.loading ?? false);
    const active =
      typeof raw.active === "boolean"
        ? raw.active
        : typeof raw.visible === "boolean"
          ? raw.visible
          : typeof raw.focused === "boolean"
            ? raw.focused
            : (existing?.active ?? false);

    if (active) {
      for (const [otherKey, other] of browserMap) {
        if (otherKey !== key && other.active) {
          browserMap.set(otherKey, { ...other, active: false });
        }
      }
    }

    browserMap.set(key, {
      id: tabId ?? existing?.id ?? key,
      title: mergedTitle,
      url: mergedUrl,
      screenshotUrl,
      active,
      loading,
      ...(viewport ? { viewport } : {}),
      updatedAt,
    });
  };

  const closeBrowserTab = (raw: Record<string, unknown>) => {
    const tabId =
      asString(raw.tabId)?.trim() ??
      asString(raw.browserTabId)?.trim() ??
      asString(raw.id)?.trim() ??
      null;
    if (tabId) {
      browserMap.delete(`id:${tabId}`);
      for (const [k, v] of browserMap) {
        if (v.id === tabId) browserMap.delete(k);
      }
    }
  };

  const catalogDevice = (raw: Record<string, unknown>) => {
    const id = asString(raw.deviceId)?.trim() ?? asString(raw.id)?.trim();
    if (!id) return;
    const name = asString(raw.name)?.trim() ?? asString(raw.label)?.trim() ?? id;
    deviceCatalog.set(id, {
      id,
      hostId: asString(raw.hostId)?.trim() ?? null,
      name,
      platform: parseDevicePlatform(raw.platform ?? raw.os, name),
      osVersion:
        asString(raw.version)?.trim() ??
        asString(raw.osVersion)?.trim() ??
        asString(raw.runtime)?.trim() ??
        null,
      status: parseDeviceStatus(raw),
      physical: typeof raw.physical === "boolean" ? raw.physical : false,
    });
  };

  const upsertDevice = (
    raw: Record<string, unknown>,
    updatedAt: string,
    fallbackScreenshot: string | null = null,
  ) => {
    const id =
      asString(raw.deviceId)?.trim() ??
      asString(raw.simulatorId)?.trim() ??
      asString(raw.emulatorId)?.trim() ??
      asString(raw.id)?.trim() ??
      null;
    const rawName = asString(raw.name)?.trim() ?? asString(raw.deviceName)?.trim() ?? asString(raw.label)?.trim();
    const resolvedId = id ?? (rawName ? `device:${rawName}` : null);
    if (!resolvedId) return;

    const existing = deviceMap.get(resolvedId);
    const cataloged = deviceCatalog.get(resolvedId);
    const name = rawName ?? existing?.name ?? cataloged?.name ?? resolvedId;
    const hostId = asString(raw.hostId)?.trim() ?? existing?.hostId ?? cataloged?.hostId ?? null;
    const explicitPlatform = raw.platform ?? raw.os;
    const platform =
      explicitPlatform !== undefined
        ? parseDevicePlatform(explicitPlatform, name)
        : (existing?.platform ?? cataloged?.platform ?? parseDevicePlatform(null, name));
    const osVersion =
      asString(raw.version)?.trim() ??
      asString(raw.osVersion)?.trim() ??
      asString(raw.runtime)?.trim() ??
      existing?.osVersion ??
      cataloged?.osVersion ??
      null;
    const status =
      raw.booted !== undefined || raw.status !== undefined || raw.state !== undefined
        ? parseDeviceStatus(raw)
        : (existing?.status ?? cataloged?.status ?? "open");
    const physical =
      typeof raw.physical === "boolean"
        ? raw.physical
        : (existing?.physical ?? cataloged?.physical ?? false);
    const screenshotUrl =
      extractScreenshotFromRecord(raw) ?? fallbackScreenshot ?? existing?.screenshotUrl ?? null;

    deviceMap.set(resolvedId, {
      id: resolvedId,
      hostId,
      name,
      platform,
      osVersion,
      status,
      physical,
      screenshotUrl,
      updatedAt,
    });
  };

  const closeDevice = (raw: Record<string, unknown>) => {
    const id =
      asString(raw.deviceId)?.trim() ??
      asString(raw.simulatorId)?.trim() ??
      asString(raw.emulatorId)?.trim() ??
      asString(raw.id)?.trim() ??
      null;
    if (id) {
      deviceMap.delete(id);
    }
  };

  const ingestTopLevelContainer = (container: Record<string, unknown> | null) => {
    if (!container) return;
    const updatedAt = asString(container.updatedAt) ?? fallbackIso;
    for (const key of ["previewTabs", "browserTabs", "tabs", "openTabs"]) {
      const list = container[key];
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        const rec = asRecord(entry);
        if (rec) upsertBrowserTab(rec, asString(rec.updatedAt) ?? updatedAt);
      }
    }
    const previewObj = asRecord(container.preview);
    if (previewObj) {
      if (Array.isArray(previewObj.tabs)) {
        for (const entry of previewObj.tabs) {
          const rec = asRecord(entry);
          if (rec) upsertBrowserTab(rec, asString(rec.updatedAt) ?? updatedAt);
        }
      } else if (previewObj.tabId || previewObj.url) {
        upsertBrowserTab(previewObj, asString(previewObj.updatedAt) ?? updatedAt);
      }
    }

    const devicePanel = asRecord(container.devicePanel);
    if (devicePanel) {
      if (Array.isArray(devicePanel.devices)) {
        for (const entry of devicePanel.devices) {
          const rec = asRecord(entry);
          if (rec) catalogDevice(rec);
        }
      }
      if (Array.isArray(devicePanel.open)) {
        for (const entry of devicePanel.open) {
          if (typeof entry === "string") {
            upsertDevice({ id: entry }, updatedAt);
          } else {
            const rec = asRecord(entry);
            if (rec) upsertDevice(rec, asString(rec.updatedAt) ?? updatedAt);
          }
        }
      }
    }

    for (const key of ["openDevices", "deviceSessions", "simulators", "emulators", "devices"]) {
      const list = container[key];
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        const rec = asRecord(entry);
        if (rec) upsertDevice(rec, asString(rec.updatedAt) ?? updatedAt);
      }
    }
  };

  ingestTopLevelContainer(msgData);
  ingestTopLevelContainer(asRecord(msgData?.thread));
  ingestTopLevelContainer(activityData);
  ingestTopLevelContainer(asRecord(activityData?.thread));

  for (const rawItem of activityItems) {
    const rec = asRecord(rawItem);
    if (!rec) continue;
    const itemType = asString(rec.type) ?? "";
    const rawTitle = asString(rec.title) ?? "";
    const rawText = asString(rec.text) ?? "";
    const embeddedToolName =
      itemType === "dynamic_tool" || itemType === "mcp_tool"
        ? /"toolName"\s*:\s*"([^"]+)"/.exec(rawText)?.[1] ?? ""
        : "";
    const toolName =
      asString(rec.toolName) ?? asString(rec.name) ?? asString(rec.tool) ?? embeddedToolName;
    const updatedAt = asString(rec.updatedAt) ?? fallbackIso;
    const toolCue = `${toolName} ${rawTitle}`;
    const itemScreenshot = extractScreenshotFromRecord(rec) ?? extractScreenshotFromText(rawText);

    if (BROWSER_TOOL_RE.test(toolCue)) {
      const candidates = collectCandidateRecords(rec, rawText);
      if (BROWSER_CLOSE_RE.test(toolCue)) {
        for (const cand of candidates) {
          closeBrowserTab(cand);
        }
        continue;
      }

      let matchedStructured = false;
      for (const cand of candidates) {
        for (const listKey of ["tabs", "previewTabs", "browserTabs", "openTabs"]) {
          const list = cand[listKey];
          if (!Array.isArray(list)) continue;
          for (const entry of list) {
            const tabRec = asRecord(entry);
            if (tabRec) {
              matchedStructured = true;
              upsertBrowserTab(tabRec, asString(tabRec.updatedAt) ?? updatedAt, itemScreenshot);
            }
          }
        }
        const tabId =
          asString(cand.tabId) ??
          asString(cand.browserTabId) ??
          asString(cand.previewTabId) ??
          (cand !== rec ? asString(cand.id) : null);
        const url = resolvePreviewTargetUrl(cand);
        if (tabId || url) {
          matchedStructured = true;
          upsertBrowserTab(
            { ...cand, ...(tabId ? { tabId } : {}), ...(url ? { url } : {}) },
            updatedAt,
            itemScreenshot,
          );
        }
      }

      if (!matchedStructured) {
        HTTP_URL_RE.lastIndex = 0;
        const urlMatch = HTTP_URL_RE.exec(`${rawTitle}\n${rawText}`);
        const tabIdMatch = /tabId["']?\s*[:=]\s*["']?([A-Za-z0-9._:-]+)/i.exec(rawText);
        if (urlMatch?.[0] || tabIdMatch?.[1]) {
          upsertBrowserTab(
            {
              ...(tabIdMatch?.[1] ? { tabId: tabIdMatch[1] } : {}),
              ...(urlMatch?.[0] ? { url: urlMatch[0] } : {}),
            },
            updatedAt,
            itemScreenshot,
          );
        }
      }
      continue;
    }

    const emulatorCmdMatch =
      itemType === "command_execution"
        ? /\b(emulator-\d+|Wear_OS_[A-Za-z0-9_-]+)\b/.exec(`${rawTitle}\n${rawText}`)
        : null;

    if (
      DEVICE_TOOL_RE.test(toolCue) ||
      (itemType === "command_execution" && (rawText.includes("agent-device") || emulatorCmdMatch !== null))
    ) {
      const candidates = collectCandidateRecords(rec, rawText);
      if (DEVICE_CLOSE_RE.test(toolCue)) {
        for (const cand of candidates) {
          closeDevice(cand);
        }
        continue;
      }

      if (DEVICE_LIST_RE.test(toolCue)) {
        for (const cand of candidates) {
          if (Array.isArray(cand.devices)) {
            for (const entry of cand.devices) {
              const devRec = asRecord(entry);
              if (devRec) catalogDevice(devRec);
            }
          }
          if (Array.isArray(cand.open)) {
            for (const entry of cand.open) {
              if (typeof entry === "string") {
                upsertDevice({ id: entry }, updatedAt, itemScreenshot);
              } else {
                const devRec = asRecord(entry);
                if (devRec) upsertDevice(devRec, asString(devRec.updatedAt) ?? updatedAt, itemScreenshot);
              }
            }
          }
        }
        continue;
      }

      if (itemType === "command_execution" && (rawText.includes("agent-device") || emulatorCmdMatch !== null)) {
        const deviceFlag = /--device(?:=|\s+)["']?([A-Za-z0-9._:-]+)/i.exec(rawText);
        const avdMatch = /\b(Wear_OS_[A-Za-z0-9_-]+|Pixel_[A-Za-z0-9_-]+)\b/.exec(rawText);
        const targetDevId = deviceFlag?.[1] ?? avdMatch?.[1] ?? emulatorCmdMatch?.[1] ?? null;
        if (targetDevId) {
          upsertDevice(
            {
              deviceId: targetDevId,
              ...(avdMatch?.[1] ? { name: avdMatch[1] } : {}),
              platform: "android",
            },
            updatedAt,
            itemScreenshot,
          );
        } else if (itemScreenshot && deviceMap.size === 1) {
          const only = Array.from(deviceMap.values())[0]!;
          deviceMap.set(only.id, { ...only, screenshotUrl: itemScreenshot, updatedAt });
        }
        continue;
      }

      let matchedDevice = false;
      for (const cand of candidates) {
        if (Array.isArray(cand.open)) {
          for (const entry of cand.open) {
            if (typeof entry === "string") {
              matchedDevice = true;
              upsertDevice({ id: entry }, updatedAt, itemScreenshot);
            } else {
              const devRec = asRecord(entry);
              if (devRec) {
                matchedDevice = true;
                upsertDevice(devRec, asString(devRec.updatedAt) ?? updatedAt, itemScreenshot);
              }
            }
          }
        }
        const devId =
          asString(cand.deviceId) ??
          asString(cand.simulatorId) ??
          asString(cand.emulatorId) ??
          (cand !== rec ? asString(cand.id) : null);
        const devName = asString(cand.name) ?? asString(cand.deviceName);
        if (devId || devName) {
          matchedDevice = true;
          upsertDevice(
            { ...cand, ...(devId ? { deviceId: devId } : {}), ...(devName ? { name: devName } : {}) },
            updatedAt,
            itemScreenshot,
          );
        }
      }
      if (!matchedDevice) {
        const devIdMatch = /\\?"(?:deviceId|emulatorId|simulatorId)\\?"\s*[:=]\s*\\?"([A-Za-z0-9._:-]+)\\?"/i.exec(rawText);
        const nestedIdMatch = /\\?"device\\?"\s*:\s*\{[^}]*\\?"id\\?"\s*:\s*\\?"([A-Za-z0-9._:-]+)\\?"/i.exec(rawText);
        const nestedNameMatch = /\\?"device\\?"\s*:\s*\{[^}]*\\?"name\\?"\s*:\s*\\?"([^"\\]+)\\?"/i.exec(rawText);
        const hostIdMatch = /\\?"hostId\\?"\s*[:=]\s*\\?"([A-Za-z0-9._:-]+)\\?"/i.exec(rawText);
        const platformMatch = /\\?"platform\\?"\s*[:=]\s*\\?"(ios|android)\\?"/i.exec(rawText);
        const versionMatch = /\\?"version\\?"\s*[:=]\s*\\?"([^"\\]+)\\?"/i.exec(rawText);
        const resolvedId = nestedIdMatch?.[1] ?? devIdMatch?.[1] ?? null;
        if (resolvedId) {
          upsertDevice(
            {
              deviceId: resolvedId,
              ...(nestedNameMatch?.[1] ? { name: nestedNameMatch[1] } : {}),
              ...(hostIdMatch?.[1] ? { hostId: hostIdMatch[1] } : {}),
              ...(platformMatch?.[1] ? { platform: platformMatch[1] } : {}),
              ...(versionMatch?.[1] ? { version: versionMatch[1] } : {}),
            },
            updatedAt,
            itemScreenshot,
          );
        } else if (itemScreenshot && deviceMap.size === 1) {
          const only = Array.from(deviceMap.values())[0]!;
          deviceMap.set(only.id, { ...only, screenshotUrl: itemScreenshot, updatedAt });
        }
      }
    }
  }

  const browserTabs = Array.from(browserMap.values());
  if (browserTabs.length > 0 && !browserTabs.some((t) => t.active)) {
    const last = browserTabs[browserTabs.length - 1]!;
    browserTabs[browserTabs.length - 1] = { ...last, active: true };
  }

  const devices = Array.from(deviceMap.values());

  const uniqueMediaKeys = new Set<string>();
  for (const msg of messages) {
    for (const att of msg.attachments) {
      if (isMediaAttachmentKind(att.kind) && att.url.trim().length > 0) {
        uniqueMediaKeys.add(normalizeMediaDedupKey(att.url));
      }
    }
    if (msg.text.includes("![")) {
      MARKDOWN_MEDIA_RE.lastIndex = 0;
      let match = MARKDOWN_MEDIA_RE.exec(msg.text);
      while (match !== null) {
        const src = match[1]?.trim();
        if (src && isMediaAttachmentKind(classifyAttachmentKind("", src))) {
          uniqueMediaKeys.add(normalizeMediaDedupKey(src));
        }
        match = MARKDOWN_MEDIA_RE.exec(msg.text);
      }
    }
  }
  for (const item of mediaActivity) {
    if (item.kind === "media" && item.detail && item.detail.trim().length > 0) {
      uniqueMediaKeys.add(normalizeMediaDedupKey(item.detail));
    }
  }

  const standSummary = createStandSummary({
    mediaCount: uniqueMediaKeys.size,
    browserTabCount: browserTabs.length,
    deviceCount: devices.length,
  });

  return {
    browserTabs,
    devices,
    standSummary,
  };
}

const ACTIVE_SUBAGENT_STATUSES = new Set<T3ThreadStatus>([
  "running",
  "starting",
  "preparing",
  "queued",
  "waiting",
]);

const REASONING_ITEM_TYPES = new Set<string>([
  "reasoning",
  "thinking",
  "thought",
  "agent_reasoning",
]);

const STATUS_SYNONYMS: Record<string, T3ThreadStatus> = {
  working: "running",
  in_progress: "running",
  streaming: "running",
  active: "running",
  done: "completed",
  succeeded: "completed",
  success: "completed",
  error: "failed",
  errored: "failed",
};

const FINISHED_SUBAGENT_MAX_AGE_MS = 15 * 60_000;
const PROVIDER_SUBAGENT_ACTIVE_WINDOW_MS = 25_000;
const KILLED_SUBAGENT_GRACE_MS = 15_000;
const MAX_SUBAGENTS_PER_THREAD = 12;
const SUBAGENT_TOOL_UUID_RE = /(?:%3A|:)tool(?:%3A|:)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:%3A|:)/i;
const KILLED_ROLES_RE = /Killed roles:\s*([^\n]+)/i;
const CONVERSATION_ID_RE = /"conversationId"\s*:\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i;

function isActiveStatus(status: T3ThreadStatus | null): boolean {
  return status !== null && ACTIVE_SUBAGENT_STATUSES.has(status);
}

function parseTimestampMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function shouldKeepSubagent(
  status: T3ThreadStatus,
  updatedAtMs: number | null,
  nowMs: number,
): boolean {
  if (status === "cancelled") {
    return false;
  }
  if (ACTIVE_SUBAGENT_STATUSES.has(status) || status === "failed") {
    return true;
  }
  if (updatedAtMs === null) {
    return false;
  }
  return nowMs - updatedAtMs <= FINISHED_SUBAGENT_MAX_AGE_MS;
}

function isModelOptionValue(value: unknown): value is T3ModelOptionValue {
  return typeof value === "string" || typeof value === "boolean";
}

function parseModelOptionsRecord(raw: unknown): Record<string, T3ModelOptionValue> | undefined {
  const result: Record<string, T3ModelOptionValue> = {};
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const rec = asRecord(entry);
      if (!rec) continue;
      const id = asString(rec.id);
      if (id && id.length > 0 && isModelOptionValue(rec.value)) {
        result[id] = rec.value;
      }
    }
  } else {
    const rec = asRecord(raw);
    if (rec) {
      for (const [key, value] of Object.entries(rec)) {
        if (key.length > 0 && isModelOptionValue(value)) {
          result[key] = value;
        }
      }
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function parseRuntimeMode(value: unknown): T3RuntimeMode | undefined {
  const parsed = T3RuntimeModeSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function parseInteractionMode(value: unknown): T3InteractionMode | undefined {
  const parsed = T3InteractionModeSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function parseStatus(value: unknown): T3ThreadStatus {
  if (typeof value !== "string") {
    return "idle";
  }
  const normalized = value.trim().toLowerCase();
  const mapped = STATUS_SYNONYMS[normalized] ?? normalized;
  const parsed = T3ThreadStatusSchema.safeParse(mapped);
  return parsed.success ? parsed.data : "idle";
}

function extractSseOrJson(raw: string, contentType: string): JsonRpcResponse {
  if (contentType.includes("text/event-stream")) {
    const lines = raw.split(/\r?\n/);
    let lastData: string | null = null;
    for (const line of lines) {
      if (line.startsWith("data:")) {
        const payload = line.slice(5).trim();
        if (payload.length > 0 && payload !== "[DONE]") {
          lastData = payload;
        }
      }
    }
    if (!lastData) {
      throw new Error("Empty SSE response from T3 MCP");
    }
    return JSON.parse(lastData) as JsonRpcResponse;
  }
  return JSON.parse(raw) as JsonRpcResponse;
}

function extractMcpErrorMessage(result: unknown): string {
  const rec = asRecord(result);
  const content = rec?.content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const part of content) {
      const item = asRecord(part);
      if (item && item.type === "text" && typeof item.text === "string" && item.text.trim().length > 0) {
        parts.push(item.text.trim());
      }
    }
    if (parts.length > 0) {
      return parts.join(" ");
    }
  }
  const msg = asString(rec?.message) ?? asString(rec?.error);
  return msg ?? "T3 tool call failed";
}

function unwrapMcpToolResult(result: unknown): unknown {
  const rec = asRecord(result);
  if (!rec) {
    return result;
  }
  if (rec.isError === true) {
    throw new Error(extractMcpErrorMessage(rec));
  }
  if (rec.structuredContent !== undefined) {
    return rec.structuredContent;
  }
  const content = rec.content;
  if (Array.isArray(content)) {
    for (const part of content) {
      const item = asRecord(part);
      if (item && item.type === "text" && typeof item.text === "string") {
        try {
          return JSON.parse(item.text);
        } catch {
          return { text: item.text };
        }
      }
    }
  }
  return rec;
}

class McpSessionError extends Error {
  readonly httpStatus: number | null;
  readonly rpcCode: number | null;

  constructor(message: string, httpStatus: number | null, rpcCode: number | null) {
    super(message);
    this.httpStatus = httpStatus;
    this.rpcCode = rpcCode;
  }
}

function isStaleSessionError(err: unknown): boolean {
  if (!(err instanceof McpSessionError)) return false;
  if (err.httpStatus === 404) return true;
  const lower = err.message.toLowerCase();
  if (lower.includes("mcp-session-id") || lower.includes("not initialized")) return true;
  if (err.httpStatus === 400 && (lower.includes("session") || lower.includes("initialize"))) {
    return true;
  }
  return false;
}

interface UploadedAttachment {
  readonly type: "image" | "file";
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export class T3McpClient {
  readonly #transport: T3Transport;
  readonly #hostId: string;
  readonly #killAllAtByParent = new Map<string, number>();
  readonly #killedSubIdsByParent = new Map<string, Map<string, number>>();
  readonly #killedSubTitlesByParent = new Map<string, Map<string, number>>();
  readonly #convIdToRoleByParent = new Map<string, Map<string, string>>();
  readonly #subagentConvIdByThreadId = new Map<string, string>();
  readonly #providerSubagentActivity = new Map<
    string,
    { readonly itemCount: number | null; readonly updatedAtMs: number | null; readonly activeUntilMs: number }
  >();
  readonly #lastActivityByThread = new Map<string, unknown>();
  #deviceCatalogCache: {
    readonly fetchedAt: number;
    readonly byId: ReadonlyMap<
      string,
      {
        readonly id: string;
        readonly hostId: string | null;
        readonly hostLabel: string | null;
        readonly name: string;
        readonly platform: T3DevicePlatform;
        readonly osVersion: string | null;
        readonly physical: boolean;
        readonly status: T3DeviceStatus;
      }
    >;
    readonly byName: ReadonlyMap<string, string>;
  } | null = null;
  #sessionId: string | null = null;
  #nextId = 1;
  #initialized = false;
  #initPromise: Promise<void> | null = null;

  constructor(hostId: string, transport: T3Transport) {
    this.#hostId = hostId;
    this.#transport = transport;
  }

  #resetSession(expectedSessionId: string | null): void {
    if (this.#sessionId === expectedSessionId) {
      this.#sessionId = null;
      this.#initialized = false;
    }
  }

  async #rpcOnce(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.#nextId++;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.#sessionId && method !== "initialize") {
      headers["Mcp-Session-Id"] = this.#sessionId;
    }
    const body = new TextEncoder().encode(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        method,
        params,
      }),
    );
    const res = await this.#transport.request("POST", "/mcp", headers, body);
    const sessionHeader = res.headers["mcp-session-id"];
    if (sessionHeader) {
      this.#sessionId = sessionHeader;
    } else if (method === "initialize") {
      this.#sessionId = null;
    }
    const raw = new TextDecoder().decode(res.body);
    if (res.status < 200 || res.status >= 300) {
      throw new McpSessionError(`T3 MCP HTTP ${res.status}: ${raw.slice(0, 300)}`, res.status, null);
    }
    const parsed = extractSseOrJson(raw, res.headers["content-type"] ?? "");
    if (parsed.error) {
      throw new McpSessionError(
        `T3 MCP error ${parsed.error.code}: ${parsed.error.message}`,
        res.status,
        parsed.error.code,
      );
    }
    return parsed.result;
  }

  async #rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const usedSessionId = this.#sessionId;
    try {
      return await this.#rpcOnce(method, params);
    } catch (err) {
      if (method !== "initialize" && isStaleSessionError(err)) {
        this.#resetSession(usedSessionId);
        await this.ensureInitialized();
        return this.#rpcOnce(method, params);
      }
      throw err;
    }
  }

  async ensureInitialized(): Promise<void> {
    if (this.#initialized) {
      return;
    }
    if (!this.#initPromise) {
      this.#initPromise = this.#rpcOnce("initialize", {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "t3-office", version: "0.1.0" },
      })
        .then(() => {
          this.#initialized = true;
        })
        .finally(() => {
          this.#initPromise = null;
        });
    }
    await this.#initPromise;
  }

  async listTools(): Promise<
    Array<{
      readonly name: string;
      readonly description?: string;
      readonly inputSchema?: Record<string, unknown>;
    }>
  > {
    await this.ensureInitialized();
    const raw = asRecord(await this.#rpc("tools/list", {}));
    const list = Array.isArray(raw?.tools) ? raw.tools : [];
    const out: Array<{
      readonly name: string;
      readonly description?: string;
      readonly inputSchema?: Record<string, unknown>;
    }> = [];
    for (const entry of list) {
      const rec = asRecord(entry);
      const name = asString(rec?.name);
      if (!name) continue;
      const description = asString(rec?.description) ?? undefined;
      const inputSchema = asRecord(rec?.inputSchema) ?? undefined;
      out.push({
        name,
        ...(description ? { description } : {}),
        ...(inputSchema ? { inputSchema } : {}),
      });
    }
    return out;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await this.ensureInitialized();
    const raw = await this.#rpc("tools/call", {
      name,
      arguments: args,
    });
    return unwrapMcpToolResult(raw);
  }

  async #listEveryPage(
    tool: "t3_project_list" | "t3_thread_list",
    key: "projects" | "threads",
    args: Record<string, unknown>,
  ): Promise<ReadonlyMap<string, Record<string, unknown>>> {
    const listed = new Map<string, Record<string, unknown>>();
    let cursor: number | null = null;
    do {
      const page = asRecord(await this.callTool(tool, cursor === null ? args : { ...args, cursor }));
      for (const entry of Array.isArray(page?.[key]) ? page[key] : []) {
        const rec = asRecord(entry);
        const id = asString(rec?.id) ?? asString(rec?.threadId) ?? asString(rec?.projectId);
        if (rec && id) listed.set(id, rec);
      }
      cursor = asNonNegativeInt(page?.nextCursor);
    } while (cursor !== null);
    return listed;
  }

  async listProjects(): Promise<T3Project[]> {
    const projects: T3Project[] = [];
    for (const [id, rec] of await this.#listEveryPage("t3_project_list", "projects", {})) {
      if (rec.archivedAt || rec.deletedAt) continue;
      const path = asString(rec.path) ?? asString(rec.cwd) ?? "";
      const name = asString(rec.name) ?? asString(rec.title) ?? (path.split("/").pop() || id);
      projects.push({ id, name, path });
    }
    return projects;
  }

  async getCapabilities(): Promise<T3ProviderDescriptor[]> {
    try {
      const data = asRecord(await this.callTool("orchestrator_capabilities", {}));
      const rawProviders = Array.isArray(data?.providers) ? data.providers : [];
      const providers: T3ProviderDescriptor[] = [];

      for (const rawProvider of rawProviders) {
        const rec = asRecord(rawProvider);
        if (!rec) continue;
        if (rec.canRunChildTask === false) continue;
        const constraints = Array.isArray(rec.constraints) ? rec.constraints : [];
        const hasConstraints = constraints.some(
          (entry) => typeof entry === "string" && entry.trim().length > 0,
        );
        if (hasConstraints) continue;

        const providerInstanceId = asString(rec.providerInstanceId)?.trim();
        const driverKind = asString(rec.driverKind)?.trim();
        const displayName = asString(rec.displayName)?.trim();
        if (!providerInstanceId || !driverKind || !displayName) continue;

        const rawModels = Array.isArray(rec.models) ? rec.models : [];
        const models: T3ModelDescriptor[] = [];
        for (const rawModel of rawModels) {
          const modelRec = asRecord(rawModel);
          if (!modelRec) continue;
          const modelId = asString(modelRec.id)?.trim();
          if (!modelId) continue;

          const parsedOptions: T3ModelOption[] = [];
          if (Array.isArray(modelRec.options)) {
            for (const rawOpt of modelRec.options) {
              const optRec = asRecord(rawOpt);
              if (!optRec) continue;
              const optId = asString(optRec.id)?.trim();
              if (!optId) continue;
              const rawValues = Array.isArray(optRec.values) ? optRec.values : [];
              const values = rawValues.filter(isModelOptionValue);
              const opt: T3ModelOption = {
                id: optId,
                values,
                ...(isModelOptionValue(optRec.default) ? { default: optRec.default } : {}),
              };
              parsedOptions.push(opt);
            }
          }

          const label = asString(modelRec.label)?.trim();
          models.push({
            id: modelId,
            ...(label && label.length > 0 ? { label } : {}),
            ...(parsedOptions.length > 0 ? { options: parsedOptions } : {}),
            ...(typeof modelRec.favorite === "boolean" ? { favorite: modelRec.favorite } : {}),
          });
        }

        if (models.length === 0) continue;

        const runtimeModes: T3RuntimeMode[] = [];
        if (Array.isArray(rec.runtimeModes)) {
          for (const rawMode of rec.runtimeModes) {
            const parsedMode = parseRuntimeMode(rawMode);
            if (parsedMode) {
              runtimeModes.push(parsedMode);
            }
          }
        }

        providers.push({
          providerInstanceId,
          driverKind,
          displayName,
          models,
          ...(runtimeModes.length > 0 ? { runtimeModes } : {}),
        });
      }

      return providers;
    } catch {
      return [];
    }
  }

  async getThreadConfig(threadId: string): Promise<T3ThreadConfig | null> {
    try {
      const data = asRecord(await this.callTool("t3_thread_configure", { threadId }));
      if (!data) return null;
      const modelSelRec = asRecord(data.modelSelection);
      const model = asString(modelSelRec?.model)?.trim();
      const runtimeMode = parseRuntimeMode(data.runtimeMode);
      const interactionMode = parseInteractionMode(data.interactionMode);
      if (!model || !runtimeMode || !interactionMode) {
        return null;
      }
      const provider = asString(modelSelRec?.provider)?.trim();
      const instanceId = asString(modelSelRec?.instanceId)?.trim();
      const options = parseModelOptionsRecord(modelSelRec?.options);
      const modelSelection: T3ModelSelection = {
        model,
        ...(provider && provider.length > 0 ? { provider } : {}),
        ...(instanceId && instanceId.length > 0 ? { instanceId } : {}),
        ...(options ? { options } : {}),
      };
      return {
        modelSelection,
        runtimeMode,
        interactionMode,
      };
    } catch {
      return null;
    }
  }

  async configureThread(threadId: string, modelSelection: T3ModelSelection): Promise<void> {
    await this.callTool("t3_thread_configure", {
      threadId,
      modelSelection,
    });
  }

  async listThreads(projects: readonly T3Project[]): Promise<T3ThreadSummary[]> {
    const listed = await this.#listEveryPage("t3_thread_list", "threads", {
      allProjects: true,
      includeSubagents: true,
      settled: false,
      limit: 80,
    });
    const projectMap = new Map(projects.map((p) => [p.id, p.name]));
    const nowMs = Date.now();

    const parentThreads = new Map<string, T3ThreadSummary>();
    const childEntriesByParent = new Map<
      string,
      Array<{ node: T3SubagentNode; updatedAtMs: number | null }>
    >();
    const seenProviderSubIds = new Set<string>();

    for (const [id, rec] of listed) {
      if (rec.settled === true || rec.archived === true) continue;
      const title = asString(rec.title) ?? "Untitled Thread";
      let status = parseStatus(rec.status ?? rec.state);
      const parentThreadId =
        asString(rec.parentThreadId) ??
        asString(asRecord(rec.delegatedFrom)?.threadId);

      const model = asString(rec.model) ?? asString(asRecord(rec.modelSelection)?.model);
      const provider =
        asString(rec.providerInstanceId) ??
        asString(rec.provider) ??
        asString(asRecord(rec.modelSelection)?.provider) ??
        model;

      if (parentThreadId) {
        const updatedAtMs = parseTimestampMs(rec.updatedAt ?? rec.completedAt ?? rec.createdAt);
        const isProviderSubagent =
          id.startsWith("thread:subagent:") || asString(rec.creationSource) === "provider";
        if (isProviderSubagent && !ACTIVE_SUBAGENT_STATUSES.has(status)) {
          const killAllAt = this.#killAllAtByParent.get(parentThreadId);
          if (killAllAt !== undefined && updatedAtMs !== null && updatedAtMs <= killAllAt + KILLED_SUBAGENT_GRACE_MS) {
            continue;
          }
          const killedIds = this.#killedSubIdsByParent.get(parentThreadId);
          if (killedIds) {
            const mappedConvId = this.#subagentConvIdByThreadId.get(id);
            let matchedKill = false;
            for (const [kid, killTs] of killedIds) {
              if (
                (id === kid || id.endsWith(`:${kid}`) || kid.includes(id) || mappedConvId === kid) &&
                (updatedAtMs === null || updatedAtMs <= killTs + KILLED_SUBAGENT_GRACE_MS)
              ) {
                matchedKill = true;
                break;
              }
            }
            if (matchedKill) continue;
          }
          const killedTitles = this.#killedSubTitlesByParent.get(parentThreadId);
          if (killedTitles) {
            const normTitle = title.trim().toLowerCase();
            const killTs = killedTitles.get(normTitle);
            if (killTs !== undefined && (updatedAtMs === null || updatedAtMs <= killTs + KILLED_SUBAGENT_GRACE_MS)) {
              continue;
            }
          }
          seenProviderSubIds.add(id);
          const itemCount =
            typeof rec.itemCount === "number" && Number.isFinite(rec.itemCount)
              ? rec.itemCount
              : null;
          const prevAct = this.#providerSubagentActivity.get(id);
          let activeUntilMs = prevAct?.activeUntilMs ?? 0;
          if (prevAct) {
            const grewItems =
              itemCount !== null && prevAct.itemCount !== null && itemCount > prevAct.itemCount;
            const grewTime =
              updatedAtMs !== null && prevAct.updatedAtMs !== null && updatedAtMs > prevAct.updatedAtMs;
            if (grewItems || grewTime) {
              activeUntilMs = nowMs + PROVIDER_SUBAGENT_ACTIVE_WINDOW_MS;
            }
          } else if (
            updatedAtMs !== null &&
            itemCount !== null &&
            itemCount > 0 &&
            nowMs - updatedAtMs <= 20_000
          ) {
            activeUntilMs = updatedAtMs + PROVIDER_SUBAGENT_ACTIVE_WINDOW_MS;
          }
          this.#providerSubagentActivity.set(id, {
            itemCount,
            updatedAtMs,
            activeUntilMs,
          });
          if (status === "idle" && activeUntilMs > nowMs) {
            status = "running";
          }
        }
        if (!shouldKeepSubagent(status, updatedAtMs, nowMs)) {
          continue;
        }
        const subStands = extractSummaryStandCounts(rec);
        const bucket = childEntriesByParent.get(parentThreadId) ?? [];
        bucket.push({
          updatedAtMs,
          node: {
            id,
            parentThreadId,
            childThreadId: id,
            title,
            role: asString(rec.role) ?? "Subagent",
            status,
            writable: !id.startsWith("thread:subagent:") && asString(rec.creationSource) !== "provider",
            provider,
            lastActivity: asString(rec.lastActivity) ?? asString(rec.summary) ?? null,
            ...(subStands
              ? {
                  mediaCount: subStands.mediaCount,
                  browserTabCount: subStands.browserTabCount,
                  deviceCount: subStands.deviceCount,
                  stands: subStands.stands,
                }
              : {}),
          },
        });
        childEntriesByParent.set(parentThreadId, bucket);
        continue;
      }

      const projectId = asString(rec.projectId) ?? "default";
      const projectName =
        asString(rec.projectName) ?? projectMap.get(projectId) ?? projectId;

      const runtimeMode = parseRuntimeMode(rec.runtimeMode);
      const interactionMode = parseInteractionMode(rec.interactionMode);
      const threadStands = extractSummaryStandCounts(rec);

      parentThreads.set(id, {
        id,
        hostId: this.#hostId,
        projectId,
        projectName,
        title,
        status,
        updatedAt: asString(rec.updatedAt) ?? new Date().toISOString(),
        model,
        provider,
        branch: asString(rec.branch),
        lastActivity: asString(rec.lastActivity) ?? asString(rec.summary) ?? null,
        ...(runtimeMode ? { runtimeMode } : {}),
        ...(interactionMode ? { interactionMode } : {}),
        ...(threadStands
          ? {
              mediaCount: threadStands.mediaCount,
              browserTabCount: threadStands.browserTabCount,
              deviceCount: threadStands.deviceCount,
              stands: threadStands.stands,
            }
          : {}),
        subagents: [],
      });
    }

    for (const [parentId, entries] of childEntriesByParent) {
      const parent = parentThreads.get(parentId);
      if (!parent) continue;
      entries.sort((a, b) => {
        const aActive = isActiveStatus(a.node.status) ? 1 : 0;
        const bActive = isActiveStatus(b.node.status) ? 1 : 0;
        if (aActive !== bActive) {
          return bActive - aActive;
        }
        return (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
      });
      for (const entry of entries.slice(0, MAX_SUBAGENTS_PER_THREAD)) {
        parent.subagents.push(entry.node);
      }
    }

    for (const trackedId of this.#providerSubagentActivity.keys()) {
      if (!seenProviderSubIds.has(trackedId)) {
        this.#providerSubagentActivity.delete(trackedId);
      }
    }

    return Array.from(parentThreads.values());
  }

  async readThreadLatest(threadId: string): Promise<{
    readonly messages: T3Message[];
    readonly threadStatus: T3ThreadStatus | null;
  }> {
    const rawMsgData = await this.callTool("t3_thread_read", {
      threadId,
      view: "messages",
      limit: 10,
      maxCharsPerItem: 6_000,
    });
    const msgData = asRecord(rawMsgData);
    const threadMeta = asRecord(msgData?.thread);
    const threadStatus: T3ThreadStatus | null = threadMeta?.status
      ? parseStatus(threadMeta.status)
      : null;
    const rawItems =
      (Array.isArray(msgData?.messages) && msgData.messages) ||
      (Array.isArray(msgData?.items) && msgData.items) ||
      [];
    const messages: T3Message[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const rec = asRecord(rawItems[i]);
      if (!rec) continue;
      const itemType = asString(rec.type);
      const rawRole =
        itemType === "user_message"
          ? "user"
          : itemType === "assistant_message"
            ? "assistant"
            : itemType === "system_message"
              ? "system"
              : itemType === "tool_message"
                ? "tool"
                : asString(rec.role) ?? asString(rec.authorRole) ?? "assistant";
      const role: T3Message["role"] =
        rawRole === "user" || rawRole === "assistant" || rawRole === "system" || rawRole === "tool"
          ? rawRole
          : "assistant";
      const text =
        asString(rec.text) ??
        asString(rec.content) ??
        asString(rec.message) ??
        "";
      if (text.trim().length === 0) continue;
      messages.push({
        id: asString(rec.id) ?? asString(rec.itemId) ?? `msg-${i}`,
        role,
        author: asString(rec.author) ?? asString(rec.senderName),
        text,
        createdAt: asString(rec.createdAt) ?? asString(rec.updatedAt) ?? new Date().toISOString(),
        attachments: [],
        toolName: asString(rec.toolName),
        status: asString(rec.status),
      });
    }
    return { messages, threadStatus };
  }

  async readThread(threadId: string): Promise<T3ReadThreadResult> {
    const [rawMsgData, fetchedActivityData, threadConfig] = await Promise.all([
      this.callTool("t3_thread_read", {
        threadId,
        view: "messages",
        limit: 80,
        maxCharsPerItem: 20_000,
      }),
      this.callTool("t3_thread_read", {
        threadId,
        view: "activity",
        limit: 100,
        runLimit: 12,
        maxCharsPerItem: 2000,
      }).catch(() => null),
      this.getThreadConfig(threadId),
    ]);
    if (fetchedActivityData !== null) {
      this.#lastActivityByThread.set(threadId, fetchedActivityData);
    }
    const rawActivityData = fetchedActivityData ?? this.#lastActivityByThread.get(threadId) ?? null;
    const msgData = asRecord(rawMsgData);

    const threadMeta = asRecord(msgData?.thread);
    const threadStatus: T3ThreadStatus | null = threadMeta?.status
      ? parseStatus(threadMeta.status)
      : null;

    const rawItems =
      (Array.isArray(msgData?.messages) && msgData.messages) ||
      (Array.isArray(msgData?.items) && msgData.items) ||
      [];

    const messages: T3Message[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const rec = asRecord(rawItems[i]);
      if (!rec) continue;
      const itemType = asString(rec.type);
      const rawRole =
        itemType === "user_message"
          ? "user"
          : itemType === "assistant_message"
            ? "assistant"
            : itemType === "system_message"
              ? "system"
              : itemType === "tool_message"
                ? "tool"
                : asString(rec.role) ?? asString(rec.authorRole) ?? "assistant";
      const role: T3Message["role"] =
        rawRole === "user" || rawRole === "assistant" || rawRole === "system" || rawRole === "tool"
          ? rawRole
          : "assistant";
      const rawText =
        asString(rec.text) ??
        asString(rec.content) ??
        asString(rec.message) ??
        "";
      const attachments: T3Attachment[] = [];
      const existingAttUrls = new Set<string>();
      if (Array.isArray(rec.attachments)) {
        for (let a = 0; a < rec.attachments.length; a += 1) {
          const att = asRecord(rec.attachments[a]);
          if (!att) continue;
          const attId = asString(att.id) ?? `${i}-att-${a}`;
          const name = asString(att.name) ?? "attachment";
          const mimeType = asString(att.mimeType) ?? "application/octet-stream";
          const url = asString(att.url) ?? `t3-attachment://${encodeURIComponent(attId)}`;
          existingAttUrls.add(url);
          attachments.push({
            id: attId,
            name,
            mimeType,
            url,
            kind: classifyAttachmentKind(mimeType, name),
          });
        }
      }
      let text = rawText;
      if (role === "user" && rawText.includes("[Attached ")) {
        const parsedInline = extractInlineSavedAttachments(rawText, i, existingAttUrls);
        text = parsedInline.text;
        for (const att of parsedInline.attachments) {
          attachments.push(att);
        }
      }
      if (text.trim().length === 0 && attachments.length === 0) {
        continue;
      }
      const position = asIntPosition(rec.position);
      const senderThreadId = asString(rec.senderThreadId);
      messages.push({
        id: asString(rec.id) ?? asString(rec.itemId) ?? `msg-${i}`,
        role,
        author: asString(rec.author) ?? asString(rec.senderName),
        text,
        createdAt: asString(rec.createdAt) ?? asString(rec.updatedAt) ?? new Date().toISOString(),
        attachments,
        toolName: asString(rec.toolName),
        status: asString(rec.status),
        ...(position !== undefined ? { position } : {}),
        ...(senderThreadId ? { senderThreadId } : {}),
      });
    }

    const subagents: T3SubagentNode[] = [];
    const activitySteps: T3ActivityItem[] = [];
    let latestReasoning: T3ActivityItem | null = null;
    const activityData = asRecord(rawActivityData);
    const activityThread = asRecord(activityData?.thread);
    const resolvedStatus = activityThread?.status
      ? parseStatus(activityThread.status)
      : threadStatus;
    const activeRunId = asString(activityThread?.activeRunId) ?? asString(threadMeta?.activeRunId);
    const latestRunId = asString(activityThread?.latestRunId) ?? asString(threadMeta?.latestRunId);
    const reasoningRunId = activeRunId ?? latestRunId;
    const activityItems = Array.isArray(activityData?.items) ? activityData.items : [];
    const seenSub = new Set<string>();
    const seenMediaPaths = new Set<string>();
    const mediaActivity: T3ActivityItem[] = [];
    const nowMs = Date.now();
    const MEDIA_PATH_RE =
      /(?:file:\/\/)?(\/[^\s"'`<>()[\]{},;\\]+\.(?:png|jpe?g|webp|gif|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|flac|aac|opus))/gi;

    const pushLiveMedia = (
      rawPath: string,
      fallbackName: string,
      updatedAt: string,
      position: number | undefined,
    ) => {
      const cleaned = rawPath.replace(/\\+$/, "");
      if (
        cleaned.includes("/node_modules/") ||
        cleaned.includes("/public/textures/") ||
        /[*?{}$[\]<>]/.test(cleaned) ||
        cleaned.includes("..")
      ) {
        return;
      }
      const isAllowedRoot =
        /^(?:https?:\/\/|data:|t3-attachment:\/\/|\/(?:var|home|tmp|Users|mnt|opt|srv|root|data|private|Volumes|api)\/)/.test(
          cleaned,
        );
      if (!isAllowedRoot) {
        return;
      }
      if (seenMediaPaths.has(cleaned)) return;
      seenMediaPaths.add(cleaned);
      const name = cleaned.split("/").pop() || fallbackName;
      mediaActivity.push({
        id: `media:${cleaned}`,
        kind: "media",
        status: "completed",
        title: name,
        detail: cleaned,
        updatedAt,
        ...(position !== undefined ? { position } : {}),
      });
    };
    for (let i = 0; i < activityItems.length; i += 1) {
      const rec = asRecord(activityItems[i]);
      if (!rec) continue;
      const subId = asString(rec.subagentId) ?? asString(rec.childThreadId);
      if (subId && !seenSub.has(subId)) {
        seenSub.add(subId);
        if (rec.settled !== true && rec.archived !== true) {
          const subStatus = parseStatus(rec.status);
          const subUpdatedAtMs = parseTimestampMs(
            rec.updatedAt ?? rec.completedAt ?? rec.createdAt,
          );
          if (shouldKeepSubagent(subStatus, subUpdatedAtMs, nowMs)) {
            const childThreadId = asString(rec.childThreadId);
            subagents.push({
              id: subId,
              parentThreadId: threadId,
              childThreadId,
              title: asString(rec.title) ?? asString(rec.role) ?? `Worker ${subagents.length + 1}`,
              role: asString(rec.role) ?? "Subagent",
              status: subStatus,
              writable:
                childThreadId !== null &&
                !childThreadId.startsWith("thread:subagent:") &&
                asString(rec.creationSource) !== "provider",
              provider:
                asString(rec.providerInstanceId) ?? asString(rec.provider) ?? asString(rec.model),
              lastActivity: asString(rec.summary) ?? asString(rec.text)?.slice(0, 120) ?? null,
            });
          }
        }
      }

      const itemType = asString(rec.type) ?? "";
      if (itemType === "user_message" || itemType === "assistant_message") continue;
      if (subId && itemType === "") continue;

      const rawText = (asString(rec.text) ?? "").trim();
      const rawTitle = (asString(rec.title) ?? "").trim();
      const status = asString(rec.status) ?? "running";
      const updatedAt = asString(rec.updatedAt) ?? new Date().toISOString();

      if (threadId.startsWith("thread:subagent:")) {
        const rawItemId = asString(rec.itemId) ?? "";
        const uuidMatch = SUBAGENT_TOOL_UUID_RE.exec(rawItemId);
        if (uuidMatch?.[1]) {
          this.#subagentConvIdByThreadId.set(threadId, uuidMatch[1]);
        }
      }

      if (
        status === "completed" &&
        (/invoke_subagent/i.test(rawTitle) || /invoke_subagent/i.test(rawText))
      ) {
        let roleName: string | null = null;
        let convId: string | null = null;
        for (const parsedRec of extractEmbeddedJsonRecords(rawText)) {
          const inputRec = asRecord(parsedRec.input) ?? parsedRec;
          const r = asString(inputRec.Role) ?? asString(inputRec.role);
          if (r && r.trim().length > 0) roleName = r.trim();
          const outRec = asRecord(parsedRec.output);
          const cid =
            asString(outRec?.conversationId) ??
            asString(parsedRec.conversationId);
          if (cid && cid.trim().length > 0) convId = cid.trim();
        }
        if (!convId) {
          const m = CONVERSATION_ID_RE.exec(rawText);
          if (m?.[1]) convId = m[1];
        }
        if (roleName && convId) {
          let roleMap = this.#convIdToRoleByParent.get(threadId);
          if (!roleMap) {
            roleMap = new Map<string, string>();
            this.#convIdToRoleByParent.set(threadId, roleMap);
          }
          roleMap.set(convId, roleName.toLowerCase());
        }
      }

      if (
        status === "completed" &&
        (/manage_subagents/i.test(rawTitle) || /manage_subagents/i.test(rawText))
      ) {
        const killTs = parseTimestampMs(rec.updatedAt ?? rec.completedAt ?? rec.createdAt) ?? nowMs;
        const recordKilledTitle = (rawRole: string) => {
          const norm = rawRole.trim().toLowerCase();
          if (!norm) return;
          let titleMap = this.#killedSubTitlesByParent.get(threadId);
          if (!titleMap) {
            titleMap = new Map<string, number>();
            this.#killedSubTitlesByParent.set(threadId, titleMap);
          }
          const prevTs = titleMap.get(norm) ?? 0;
          if (killTs > prevTs) titleMap.set(norm, killTs);
        };
        const rolesMatch = KILLED_ROLES_RE.exec(rawText);
        if (rolesMatch?.[1]) {
          for (const part of rolesMatch[1].split(",")) {
            recordKilledTitle(part);
          }
        }
        for (const parsedRec of extractEmbeddedJsonRecords(rawText)) {
          const inputRec = asRecord(parsedRec.input) ?? parsedRec;
          const action = (asString(inputRec.Action) ?? asString(inputRec.action) ?? "").toLowerCase();
          if (action === "kill_all") {
            const prev = this.#killAllAtByParent.get(threadId) ?? 0;
            if (killTs > prev) {
              this.#killAllAtByParent.set(threadId, killTs);
            }
          } else if (action === "kill") {
            const ids = inputRec.ConversationIds ?? inputRec.conversationIds;
            if (Array.isArray(ids)) {
              let killedMap = this.#killedSubIdsByParent.get(threadId);
              if (!killedMap) {
                killedMap = new Map<string, number>();
                this.#killedSubIdsByParent.set(threadId, killedMap);
              }
              const roleMap = this.#convIdToRoleByParent.get(threadId);
              for (const rawId of ids) {
                const cid = asString(rawId)?.trim();
                if (!cid) continue;
                const prevTs = killedMap.get(cid) ?? 0;
                if (killTs > prevTs) killedMap.set(cid, killTs);
                const mappedRole = roleMap?.get(cid);
                if (mappedRole) recordKilledTitle(mappedRole);
              }
            }
          }
        }
      }
      const id = asString(rec.itemId) ?? asString(rec.id) ?? `act-${i}`;
      const position = asIntPosition(rec.position);
      const positionField = position !== undefined ? { position } : {};

      if (Array.isArray(rec.attachments)) {
        for (const rawAtt of rec.attachments) {
          const att = asRecord(rawAtt);
          if (!att) continue;
          const attUrl = asString(att.url);
          const attName = asString(att.name) ?? "media";
          if (attUrl) {
            pushLiveMedia(attUrl, attName, updatedAt, position);
          }
        }
      }
      if (itemType !== "file_change") {
        const mediaHaystack = `${rawTitle}\n${rawText}`;
        MEDIA_PATH_RE.lastIndex = 0;
        let match = MEDIA_PATH_RE.exec(mediaHaystack);
        while (match !== null) {
          if (match[1]) {
            pushLiveMedia(match[1], "media", updatedAt, position);
          }
          match = MEDIA_PATH_RE.exec(mediaHaystack);
        }
      }

      if (REASONING_ITEM_TYPES.has(itemType)) {
        if (rawText.length > 0) {
          const reasoningItem: T3ActivityItem = {
            id,
            kind: "reasoning",
            status,
            title: "Thinking",
            detail: rawText.length > 420 ? `${rawText.slice(0, 419)}…` : rawText,
            updatedAt,
            ...positionField,
          };
          activitySteps.push(reasoningItem);
          const itemRunId = asString(rec.runId);
          if (!reasoningRunId || !itemRunId || itemRunId === reasoningRunId) {
            latestReasoning = reasoningItem;
          }
        }
      } else if (itemType === "file_change") {
        const firstLine = rawText.split(/\r?\n/)[0]?.trim() ?? "";
        const shortFile = firstLine.split("/").slice(-2).join("/") || rawTitle || "Changed files";
        activitySteps.push({
          id,
          kind: "file",
          status,
          title: shortFile,
          detail: null,
          updatedAt,
          ...positionField,
        });
      } else if (itemType === "command_execution") {
        const cmdLine = rawText.split(/\r?\n/)[0]?.replace(/^\$\s*/, "").trim() ?? "";
        const label = cmdLine.length > 88 ? `${cmdLine.slice(0, 87)}…` : cmdLine || rawTitle || "Command";
        activitySteps.push({
          id,
          kind: "command",
          status,
          title: label,
          detail: null,
          updatedAt,
          ...positionField,
        });
      } else if (itemType === "plan") {
        activitySteps.push({
          id,
          kind: "plan",
          status,
          title: rawTitle || "Plan",
          detail: rawText ? (rawText.length > 180 ? `${rawText.slice(0, 179)}…` : rawText) : null,
          updatedAt,
          ...positionField,
        });
      } else if (itemType === "dynamic_tool" || itemType === "mcp_tool" || rawTitle.length > 0) {
        const compactTitle = rawTitle.replace(/\/var\/home\/[^/\s]+\//g, "~/");
        activitySteps.push({
          id,
          kind: "tool",
          status,
          title:
            compactTitle.length > 88
              ? `${compactTitle.slice(0, 87)}…`
              : compactTitle || itemType || "Tool",
          detail: null,
          updatedAt,
          ...positionField,
        });
      }
    }

    const recentSteps = activitySteps.slice(-60);
    const hasLatestReasoning =
      latestReasoning !== null && recentSteps.some((item) => item.id === latestReasoning?.id);
    const candidates: T3ActivityItem[] = [
      ...(latestReasoning && !hasLatestReasoning ? [latestReasoning] : []),
      ...recentSteps,
      ...mediaActivity,
    ];
    const activity: T3ActivityItem[] = [];
    const seenIds = new Set<string>();
    for (const item of candidates) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      activity.push(item);
    }

    const { browserTabs, devices: rawDevices, standSummary } = extractThreadStandsData({
      msgData,
      activityData,
      messages,
      mediaActivity,
      activityItems,
    });

    const devices =
      rawDevices.length > 0 ? await this.#enrichDevicesWithCatalog(rawDevices) : rawDevices;

    return {
      messages,
      subagents,
      activity,
      browserTabs,
      devices,
      standSummary,
      threadStatus: resolvedStatus,
      threadConfig,
      pendingRequestCount: typeof threadMeta?.pendingRequestCount === "number" ? threadMeta.pendingRequestCount : 0,
    };
  }

  async #getDeviceCatalog() {
    const now = Date.now();
    if (this.#deviceCatalogCache && now - this.#deviceCatalogCache.fetchedAt < 12_000) {
      return this.#deviceCatalogCache;
    }
    const byId = new Map<
      string,
      {
        readonly id: string;
        readonly hostId: string | null;
        readonly hostLabel: string | null;
        readonly name: string;
        readonly platform: T3DevicePlatform;
        readonly osVersion: string | null;
        readonly physical: boolean;
        readonly status: T3DeviceStatus;
      }
    >();
    const byName = new Map<string, string>();
    try {
      const raw = asRecord(await this.callTool("device_list", {}));
      const hostLabels = new Map<string, string>();
      if (raw && Array.isArray(raw.hosts)) {
        for (const h of raw.hosts) {
          const hRec = asRecord(h);
          const hid = asString(hRec?.id);
          const label = asString(hRec?.label) ?? asString(hRec?.name);
          if (hid && label) {
            hostLabels.set(hid, label);
          }
        }
      }
      if (raw && Array.isArray(raw.devices)) {
        for (const entry of raw.devices) {
          const dRec = asRecord(entry);
          if (!dRec) continue;
          const id = asString(dRec.id) ?? asString(dRec.deviceId);
          if (!id) continue;
          const hostId = asString(dRec.hostId);
          const name = asString(dRec.name) ?? asString(dRec.deviceName) ?? id;
          const platform = parseDevicePlatform(dRec.platform, name);
          const osVersion = asString(dRec.version) ?? asString(dRec.osVersion) ?? null;
          const physical = dRec.physical === true;
          const status = parseDeviceStatus(dRec);
          byId.set(id, {
            id,
            hostId,
            hostLabel: (hostId ? hostLabels.get(hostId) : null) ?? null,
            name,
            platform,
            osVersion,
            physical,
            status,
          });
          byName.set(name.toLowerCase(), id);
        }
      }
    } catch {
      void 0;
    }
    this.#deviceCatalogCache = { fetchedAt: now, byId, byName };
    return this.#deviceCatalogCache;
  }

  async #enrichDevicesWithCatalog(devices: readonly T3DeviceSession[]): Promise<T3DeviceSession[]> {
    const catalog = await this.#getDeviceCatalog();
    if (catalog.byId.size === 0) {
      return [...devices];
    }
    const merged = new Map<string, T3DeviceSession>();
    for (const dev of devices) {
      const mappedId = catalog.byId.has(dev.id)
        ? dev.id
        : catalog.byName.get(dev.id.toLowerCase()) ??
          catalog.byName.get(dev.name.toLowerCase()) ??
          dev.id;
      const meta = catalog.byId.get(mappedId);
      const next: T3DeviceSession = meta
        ? {
            ...dev,
            id: meta.id,
            hostId: meta.hostId ?? dev.hostId,
            hostLabel: meta.hostLabel ?? dev.hostLabel ?? null,
            name: meta.name,
            platform: meta.platform !== "other" ? meta.platform : dev.platform,
            osVersion: meta.osVersion ?? dev.osVersion,
            physical: meta.physical,
            status: meta.status,
          }
        : dev;
      const prev = merged.get(next.id);
      merged.set(
        next.id,
        prev
          ? {
              ...prev,
              ...next,
              screenshotUrl: next.screenshotUrl ?? prev.screenshotUrl,
            }
          : next,
      );
    }
    return Array.from(merged.values());
  }

  async #uploadAttachments(
    attachments: readonly UploadAttachmentInput[],
  ): Promise<UploadedAttachment[]> {
    const uploaded: UploadedAttachment[] = [];

    for (const att of attachments) {
      const bytes = Buffer.from(att.base64, "base64");
      const kind = att.mimeType.startsWith("image/") ? "image" : "file";
      const prepared = asRecord(
        await this.callTool("t3_attachment_prepare_upload", {
          upload: {
            type: kind,
            name: att.name,
            mimeType: att.mimeType,
            sizeBytes: bytes.byteLength,
          },
        }),
      );
      const uploadPath =
        asString(prepared?.uploadUrl) ?? asString(prepared?.relativeUrl);
      const attachmentId = asString(prepared?.attachmentId) ?? asString(prepared?.id);
      if (!uploadPath || !attachmentId) {
        throw new Error("T3 attachment upload preparation failed");
      }
      const uploadRes = await this.#transport.request(
        "POST",
        uploadPath,
        { "Content-Type": att.mimeType },
        new Uint8Array(bytes),
      );
      if (uploadRes.status < 200 || uploadRes.status >= 300) {
        throw new Error(`T3 attachment upload failed (${uploadRes.status})`);
      }
      uploaded.push({
        type: kind,
        id: attachmentId,
        name: att.name,
        mimeType: att.mimeType,
        sizeBytes: bytes.byteLength,
      });
    }
    return uploaded;
  }

  async sendMessage(
    threadId: string,
    message: string,
    mode: T3SendMode,
    attachments?: readonly UploadAttachmentInput[],
  ): Promise<void> {
    if (attachments && attachments.length > 0) {
      await this.callTool("t3_thread_send_attachments", {
        threadId,
        message,
        attachments: await this.#uploadAttachments(attachments),
      });
      return;
    }

    try {
      await this.callTool("t3_thread_send", {
        threadId,
        message,
        mode,
      });
    } catch (err) {
      if (mode === "steer") {
        await this.callTool("t3_thread_send", {
          threadId,
          message,
          mode: "auto",
        });
        return;
      }
      throw err;
    }
  }

  async launchThread(options: {
    projectId?: string | null;
    title: string;
    message?: string;
    attachments?: readonly UploadAttachmentInput[];
    scratch?: boolean;
    worktree?: boolean;
    modelSelection?: T3ModelSelection;
    runtimeMode?: T3RuntimeMode;
    interactionMode?: T3InteractionMode;
  }): Promise<string> {
    const args: Record<string, unknown> = {
      title: options.title,
    };
    if (options.scratch) {
      args.scratch = true;
    } else if (options.projectId) {
      args.projectId = options.projectId;
      if (options.worktree) {
        args.workspaceStrategy = { type: "worktree" };
      }
    } else {
      args.scratch = true;
    }
    if (options.message && options.message.trim().length > 0) {
      args.message = options.message;
    }
    if (options.attachments && options.attachments.length > 0) {
      args.attachments = await this.#uploadAttachments(options.attachments);
    }
    if (options.modelSelection) {
      args.modelSelection = options.modelSelection;
    }
    if (options.runtimeMode) {
      args.runtimeMode = options.runtimeMode;
    }
    if (options.interactionMode) {
      args.interactionMode = options.interactionMode;
    }
    const result = asRecord(await this.callTool("t3_thread_launch", args));
    const threadId = asString(result?.threadId) ?? asString(result?.id);
    if (!threadId) {
      throw new Error("T3 did not return a threadId for launched thread");
    }
    return threadId;
  }

  listAsks(threadId: string): Promise<Ask[]> {
    return listAsks((name, args) => this.callTool(name, args), threadId);
  }

  answerAsk(threadId: string, askId: string, answers: AskAnswers): Promise<void> {
    return answerAsk((name, args) => this.callTool(name, args), threadId, askId, answers);
  }

  async settleThread(threadId: string): Promise<void> {
    await this.callTool("t3_thread_organize", {
      threadId,
      action: "settle",
    });
  }

  async archiveThread(threadId: string): Promise<void> {
    await this.callTool("t3_thread_organize", {
      threadId,
      action: "archive",
    });
  }

  async unarchiveThread(threadId: string): Promise<void> {
    await this.callTool("t3_thread_organize", {
      threadId,
      action: "unarchive",
    });
  }
}
