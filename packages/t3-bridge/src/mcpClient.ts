import {
  type T3ActivityItem,
  type T3Attachment,
  type T3AttachmentKind,
  type T3InteractionMode,
  T3InteractionModeSchema,
  type T3Message,
  type T3ModelDescriptor,
  type T3ModelOption,
  type T3ModelOptionValue,
  type T3ModelSelection,
  type T3Project,
  type T3ProviderDescriptor,
  type T3RuntimeMode,
  T3RuntimeModeSchema,
  type T3SendMode,
  type T3SubagentNode,
  type T3ThreadConfig,
  type T3ThreadStatus,
  T3ThreadStatusSchema,
  type T3ThreadSummary,
  type UploadAttachmentInput,
} from "@t3-office/protocol";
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
const FAILED_SUBAGENT_MAX_AGE_MS = 20 * 60_000;
const MAX_SUBAGENTS_PER_THREAD = 12;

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
  if (ACTIVE_SUBAGENT_STATUSES.has(status)) {
    return true;
  }
  if (updatedAtMs === null) {
    return false;
  }
  const maxAgeMs =
    status === "failed" ? FAILED_SUBAGENT_MAX_AGE_MS : FINISHED_SUBAGENT_MAX_AGE_MS;
  return nowMs - updatedAtMs <= maxAgeMs;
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

export class T3McpClient {
  readonly #transport: T3Transport;
  readonly #hostId: string;
  #sessionId: string | null = null;
  #nextId = 1;
  #initialized = false;

  constructor(hostId: string, transport: T3Transport) {
    this.#hostId = hostId;
    this.#transport = transport;
  }

  async #rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.#nextId++;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.#sessionId) {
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
    }
    const raw = new TextDecoder().decode(res.body);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`T3 MCP HTTP ${res.status}: ${raw.slice(0, 300)}`);
    }
    const parsed = extractSseOrJson(raw, res.headers["content-type"] ?? "");
    if (parsed.error) {
      throw new Error(`T3 MCP error ${parsed.error.code}: ${parsed.error.message}`);
    }
    return parsed.result;
  }

  async ensureInitialized(): Promise<void> {
    if (this.#initialized) {
      return;
    }
    await this.#rpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "t3-office", version: "0.1.0" },
    });
    this.#initialized = true;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await this.ensureInitialized();
    const raw = await this.#rpc("tools/call", {
      name,
      arguments: args,
    });
    return unwrapMcpToolResult(raw);
  }

  async listProjects(): Promise<T3Project[]> {
    const data = asRecord(await this.callTool("t3_project_list", {}));
    const list = Array.isArray(data?.projects) ? data.projects : [];
    const projects: T3Project[] = [];
    for (const entry of list) {
      const rec = asRecord(entry);
      if (!rec) continue;
      const id = asString(rec.id) ?? asString(rec.projectId);
      if (!id) continue;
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
        const constraints = Array.isArray(rec.constraints) ? rec.constraints : [];
        const isDisabled = constraints.some(
          (entry) => typeof entry === "string" && entry.toLowerCase().includes("disabled"),
        );
        if (isDisabled) continue;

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
    const data = asRecord(
      await this.callTool("t3_thread_list", {
        allProjects: true,
        includeSubagents: true,
        settled: false,
        limit: 80,
      }),
    );
    const list = Array.isArray(data?.threads) ? data.threads : [];
    const projectMap = new Map(projects.map((p) => [p.id, p.name]));
    const nowMs = Date.now();

    const parentThreads = new Map<string, T3ThreadSummary>();
    const childEntriesByParent = new Map<
      string,
      Array<{ node: T3SubagentNode; updatedAtMs: number | null }>
    >();

    for (const entry of list) {
      const rec = asRecord(entry);
      if (!rec) continue;
      if (rec.settled === true || rec.archived === true) continue;
      const id = asString(rec.id) ?? asString(rec.threadId);
      if (!id) continue;
      const title = asString(rec.title) ?? "Untitled Thread";
      const status = parseStatus(rec.status ?? rec.state);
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
        if (!shouldKeepSubagent(status, updatedAtMs, nowMs)) {
          continue;
        }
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

    return Array.from(parentThreads.values());
  }

  async readThread(threadId: string): Promise<{
    messages: T3Message[];
    subagents: T3SubagentNode[];
    activity: T3ActivityItem[];
    threadStatus: T3ThreadStatus | null;
    threadConfig: T3ThreadConfig | null;
  }> {
    const [rawMsgData, rawActivityData, threadConfig] = await Promise.all([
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
        maxCharsPerItem: 2000,
      }).catch(() => null),
      this.getThreadConfig(threadId),
    ]);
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
    const mediaRunId = activeRunId ?? latestRunId;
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
              writable: childThreadId !== null,
              provider:
                asString(rec.providerInstanceId) ?? asString(rec.provider) ?? asString(rec.model),
              lastActivity: asString(rec.summary) ?? asString(rec.text)?.slice(0, 120) ?? null,
            });
          }
        }
      }

      const itemRunId = asString(rec.runId);
      const itemType = asString(rec.type) ?? "";
      if (itemType === "user_message" || itemType === "assistant_message") continue;
      if (subId && itemType === "") continue;

      const rawText = (asString(rec.text) ?? "").trim();
      const rawTitle = (asString(rec.title) ?? "").trim();
      const status = asString(rec.status) ?? "running";
      const updatedAt = asString(rec.updatedAt) ?? new Date().toISOString();
      const id = asString(rec.itemId) ?? asString(rec.id) ?? `act-${i}`;
      const position = asIntPosition(rec.position);
      const positionField = position !== undefined ? { position } : {};

      const includeMedia = !mediaRunId || !itemRunId || itemRunId === mediaRunId;
      if (includeMedia) {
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
          if (includeMedia) {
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
      ...mediaActivity.slice(-8),
    ];
    const activity: T3ActivityItem[] = [];
    const seenIds = new Set<string>();
    for (const item of candidates) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      activity.push(item);
    }

    return {
      messages,
      subagents,
      activity,
      threadStatus: resolvedStatus,
      threadConfig,
    };
  }

  async sendMessage(
    threadId: string,
    message: string,
    mode: T3SendMode,
    attachments?: readonly UploadAttachmentInput[],
  ): Promise<void> {
    if (attachments && attachments.length > 0) {
      const uploaded: Array<{
        type: "image" | "file";
        id: string;
        name: string;
        mimeType: string;
        sizeBytes: number;
      }> = [];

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

      await this.callTool("t3_thread_send_attachments", {
        threadId,
        message,
        attachments: uploaded,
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

  async settleThread(threadId: string): Promise<void> {
    await this.callTool("t3_thread_organize", {
      threadId,
      action: "settle",
    });
  }
}
