import {
  type T3ActivityItem,
  type T3Attachment,
  type T3AttachmentKind,
  type T3Message,
  type T3Project,
  type T3SendMode,
  type T3SubagentNode,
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

function parseStatus(value: unknown): T3ThreadStatus {
  const parsed = T3ThreadStatusSchema.safeParse(value);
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

  async listThreads(projects: readonly T3Project[]): Promise<T3ThreadSummary[]> {
    const data = asRecord(
      await this.callTool("t3_thread_list", {
        allProjects: true,
        includeSubagents: true,
        limit: 50,
      }),
    );
    const list = Array.isArray(data?.threads) ? data.threads : [];
    const projectMap = new Map(projects.map((p) => [p.id, p.name]));

    const parentThreads = new Map<string, T3ThreadSummary>();
    const childEntries: Array<{ parentId: string; node: T3SubagentNode }> = [];

    for (const entry of list) {
      const rec = asRecord(entry);
      if (!rec) continue;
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
        childEntries.push({
          parentId: parentThreadId,
          node: {
            id,
            parentThreadId,
            childThreadId: id,
            title,
            role: asString(rec.role) ?? "Subagent",
            status,
            writable: true,
            provider,
            lastActivity: asString(rec.lastActivity) ?? asString(rec.summary) ?? null,
          },
        });
        continue;
      }

      const projectId = asString(rec.projectId) ?? "default";
      const projectName =
        asString(rec.projectName) ?? projectMap.get(projectId) ?? projectId;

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
        subagents: [],
      });
    }

    for (const { parentId, node } of childEntries) {
      const parent = parentThreads.get(parentId);
      if (parent) {
        parent.subagents.push(node);
      }
    }

    return Array.from(parentThreads.values());
  }

  async readThread(threadId: string): Promise<{
    messages: T3Message[];
    subagents: T3SubagentNode[];
    activity: T3ActivityItem[];
    threadStatus: T3ThreadStatus | null;
  }> {
    const msgData = asRecord(
      await this.callTool("t3_thread_read", {
        threadId,
        view: "messages",
        limit: 80,
        maxCharsPerItem: 20_000,
      }),
    );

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
      const attachments: T3Attachment[] = [];
      if (Array.isArray(rec.attachments)) {
        for (let a = 0; a < rec.attachments.length; a += 1) {
          const att = asRecord(rec.attachments[a]);
          if (!att) continue;
          const attId = asString(att.id) ?? `${i}-att-${a}`;
          const name = asString(att.name) ?? "attachment";
          const mimeType = asString(att.mimeType) ?? "application/octet-stream";
          const url = asString(att.url) ?? `t3-attachment://${encodeURIComponent(attId)}`;
          attachments.push({
            id: attId,
            name,
            mimeType,
            url,
            kind: classifyAttachmentKind(mimeType, name),
          });
        }
      }
      if (text.trim().length === 0 && attachments.length === 0) {
        continue;
      }
      messages.push({
        id: asString(rec.id) ?? asString(rec.itemId) ?? `msg-${i}`,
        role,
        author: asString(rec.author) ?? asString(rec.senderName),
        text,
        createdAt: asString(rec.createdAt) ?? asString(rec.updatedAt) ?? new Date().toISOString(),
        attachments,
        toolName: asString(rec.toolName),
        status: asString(rec.status),
      });
    }

    const subagents: T3SubagentNode[] = [];
    const activity: T3ActivityItem[] = [];
    const activityData = asRecord(
      await this.callTool("t3_thread_read", {
        threadId,
        view: "activity",
        limit: 40,
        maxCharsPerItem: 2000,
      }).catch(() => null),
    );
    const activityThread = asRecord(activityData?.thread);
    const resolvedStatus = activityThread?.status
      ? parseStatus(activityThread.status)
      : threadStatus;
    const activeRunId = asString(activityThread?.activeRunId) ?? asString(threadMeta?.activeRunId);
    const activityItems = Array.isArray(activityData?.items) ? activityData.items : [];
    const seenSub = new Set<string>();
    const seenMediaPaths = new Set<string>();
    const mediaActivity: T3ActivityItem[] = [];
    const MEDIA_PATH_RE =
      /(?:file:\/\/)?(\/[^\s"'`<>()[\]{},;\\]+\.(?:png|jpe?g|webp|gif|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|flac|aac|opus))/gi;

    const pushLiveMedia = (rawPath: string, fallbackName: string, updatedAt: string) => {
      const cleaned = rawPath.replace(/\\+$/, "");
      if (cleaned.includes("/node_modules/") || cleaned.includes("/public/textures/")) return;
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
      });
    };
    for (let i = 0; i < activityItems.length; i += 1) {
      const rec = asRecord(activityItems[i]);
      if (!rec) continue;
      const subId = asString(rec.subagentId) ?? asString(rec.childThreadId);
      if (subId && !seenSub.has(subId)) {
        seenSub.add(subId);
        const childThreadId = asString(rec.childThreadId);
        subagents.push({
          id: subId,
          parentThreadId: threadId,
          childThreadId,
          title: asString(rec.title) ?? asString(rec.role) ?? `Worker ${subagents.length + 1}`,
          role: asString(rec.role) ?? "Subagent",
          status: parseStatus(rec.status),
          writable: childThreadId !== null,
          provider: asString(rec.providerInstanceId) ?? asString(rec.provider) ?? asString(rec.model),
          lastActivity: asString(rec.summary) ?? asString(rec.text)?.slice(0, 120) ?? null,
        });
      }

      const itemRunId = asString(rec.runId);
      if (activeRunId && itemRunId && itemRunId !== activeRunId) continue;
      const itemType = asString(rec.type) ?? "";
      if (itemType === "user_message" || itemType === "assistant_message") continue;

      const rawText = (asString(rec.text) ?? "").trim();
      const rawTitle = (asString(rec.title) ?? "").trim();
      const status = asString(rec.status) ?? "running";
      const updatedAt = asString(rec.updatedAt) ?? new Date().toISOString();
      const id = asString(rec.itemId) ?? asString(rec.id) ?? `act-${i}`;

      if (Array.isArray(rec.attachments)) {
        for (const rawAtt of rec.attachments) {
          const att = asRecord(rawAtt);
          if (!att) continue;
          const attUrl = asString(att.url);
          const attName = asString(att.name) ?? "media";
          if (attUrl) {
            pushLiveMedia(attUrl, attName, updatedAt);
          }
        }
      }
      const mediaHaystack = `${rawTitle}\n${rawText}`;
      MEDIA_PATH_RE.lastIndex = 0;
      let match = MEDIA_PATH_RE.exec(mediaHaystack);
      while (match !== null) {
        if (match[1]) {
          pushLiveMedia(match[1], "media", updatedAt);
        }
        match = MEDIA_PATH_RE.exec(mediaHaystack);
      }

      if (itemType === "reasoning" && rawText.length > 0) {
        activity.push({
          id,
          kind: "reasoning",
          status,
          title: "Thinking",
          detail: rawText.length > 220 ? `${rawText.slice(0, 219)}…` : rawText,
          updatedAt,
        });
      } else if (itemType === "file_change") {
        const firstLine = rawText.split(/\r?\n/)[0]?.trim() ?? "";
        const shortFile = firstLine.split("/").slice(-2).join("/") || rawTitle || "Changed files";
        activity.push({
          id,
          kind: "file",
          status,
          title: shortFile,
          detail: null,
          updatedAt,
        });
      } else if (itemType === "command_execution") {
        const cmdLine = rawText.split(/\r?\n/)[0]?.replace(/^\$\s*/, "").trim() ?? "";
        const label = cmdLine.length > 88 ? `${cmdLine.slice(0, 87)}…` : cmdLine || rawTitle || "Command";
        activity.push({
          id,
          kind: "command",
          status,
          title: label,
          detail: null,
          updatedAt,
        });
      } else if (itemType === "plan") {
        activity.push({
          id,
          kind: "plan",
          status,
          title: rawTitle || "Plan",
          detail: rawText ? (rawText.length > 180 ? `${rawText.slice(0, 179)}…` : rawText) : null,
          updatedAt,
        });
      } else if (itemType === "dynamic_tool" || itemType === "mcp_tool" || rawTitle.length > 0) {
        const compactTitle = rawTitle.replace(/\/var\/home\/[^/\s]+\//g, "~/");
        activity.push({
          id,
          kind: "tool",
          status,
          title:
            compactTitle.length > 88
              ? `${compactTitle.slice(0, 87)}…`
              : compactTitle || itemType || "Tool",
          detail: null,
          updatedAt,
        });
      }
    }

    const activeProgress =
      resolvedStatus === "running" ||
      resolvedStatus === "starting" ||
      resolvedStatus === "preparing" ||
      resolvedStatus === "queued" ||
      resolvedStatus === "waiting"
        ? [...activity.slice(-8), ...mediaActivity.slice(-8)]
        : [];

    return { messages, subagents, activity: activeProgress, threadStatus: resolvedStatus };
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
