import {
  type T3Attachment,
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

function unwrapMcpToolResult(result: unknown): unknown {
  const rec = asRecord(result);
  if (!rec) {
    return result;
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

function extractImageUrlsFromText(text: string): T3Attachment[] {
  const attachments: T3Attachment[] = [];
  const regex = /!\[([^\]]*)\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null = regex.exec(text);
  let idx = 0;
  while (match !== null) {
    const alt = match[1] ?? `image-${idx + 1}`;
    const url = match[2] ?? "";
    if (url.length > 0) {
      attachments.push({
        id: `md-img-${idx}`,
        name: alt.length > 0 ? alt : `image-${idx + 1}`,
        mimeType: "image/png",
        url,
        kind: "image",
      });
      idx += 1;
    }
    match = regex.exec(text);
  }
  return attachments;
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
        model: asString(rec.model) ?? asString(asRecord(rec.modelSelection)?.model),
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

  async readThread(
    threadId: string,
  ): Promise<{ messages: T3Message[]; subagents: T3SubagentNode[] }> {
    const msgData = asRecord(
      await this.callTool("t3_thread_read", {
        threadId,
        view: "messages",
        limit: 80,
      }),
    );

    const rawItems =
      (Array.isArray(msgData?.messages) && msgData.messages) ||
      (Array.isArray(msgData?.items) && msgData.items) ||
      [];

    const messages: T3Message[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const rec = asRecord(rawItems[i]);
      if (!rec) continue;
      const rawRole = asString(rec.role) ?? asString(rec.authorRole) ?? "assistant";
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
          const url = asString(att.url) ?? `/api/attachments/${encodeURIComponent(attId)}`;
          attachments.push({
            id: attId,
            name,
            mimeType,
            url,
            kind: mimeType.startsWith("image/") ? "image" : "file",
          });
        }
      }
      for (const mdImg of extractImageUrlsFromText(text)) {
        attachments.push(mdImg);
      }
      messages.push({
        id: asString(rec.id) ?? asString(rec.itemId) ?? `msg-${i}`,
        role,
        author: asString(rec.author) ?? asString(rec.senderName),
        text,
        createdAt: asString(rec.createdAt) ?? new Date().toISOString(),
        attachments,
        toolName: asString(rec.toolName),
        status: asString(rec.status),
      });
    }

    const subagents: T3SubagentNode[] = [];
    const activityData = asRecord(
      await this.callTool("t3_thread_read", {
        threadId,
        view: "activity",
        limit: 50,
      }).catch(() => null),
    );
    const activityItems = Array.isArray(activityData?.items) ? activityData.items : [];
    const seenSub = new Set<string>();
    for (const item of activityItems) {
      const rec = asRecord(item);
      if (!rec) continue;
      const subId = asString(rec.subagentId) ?? asString(rec.childThreadId);
      if (!subId || seenSub.has(subId)) continue;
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
        lastActivity: asString(rec.summary) ?? asString(rec.text)?.slice(0, 120) ?? null,
      });
    }

    return { messages, subagents };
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

    await this.callTool("t3_thread_send", {
      threadId,
      message,
      mode,
    });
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
}
