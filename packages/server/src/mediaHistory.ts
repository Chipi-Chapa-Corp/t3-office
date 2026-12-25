import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  detectMediaKind,
  StandMediaSchema,
  type StandMedia,
  type T3ActivityItem,
  type T3Message,
} from "@t3-office/protocol";

export class MediaHistory {
  private readonly threads = new Map<string, Map<string, StandMedia>>();

  constructor(private readonly stateFile?: string) {}

  collect(
    hostId: string,
    threadId: string,
    messages: readonly T3Message[],
    activity: readonly T3ActivityItem[],
    resolve: (src: string) => string | null,
  ) {
    const key = JSON.stringify([hostId, threadId]);
    const file = this.stateFile
      ? path.join(path.dirname(this.stateFile), "media", createHash("sha256").update(key).digest("hex") + ".json")
      : null;
    let history = this.threads.get(key);
    if (!history) {
      history = new Map();
      if (file && fs.existsSync(file)) {
        const stored = StandMediaSchema.array().parse(JSON.parse(fs.readFileSync(file, "utf8")));
        for (const item of stored) history.set(item.url, item);
      }
      this.threads.set(key, history);
    }

    const additions: { position: number; item: StandMedia }[] = [];
    for (const [index, msg] of messages.entries()) {
      const position = msg.position ?? index;
      const group = "message:" + msg.id;
      for (const { url, name, kind } of msg.attachments) {
        if (kind !== "file" && url && !history.has(url)) {
          additions.push({ position, item: { url, name: name || kind, kind, group } });
        }
      }
      for (const [, alt, src] of msg.text.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
        if (!src) continue;
        const kind = detectMediaKind(src);
        const url = resolve(src);
        if (kind !== "file" && url && !history.has(url)) {
          const name = alt?.trim() || src.split(/[?#]/)[0]?.split("/").pop() || kind;
          additions.push({ position, item: { url, name, kind, group } });
        }
      }
    }
    for (const act of activity) {
      if (act.kind !== "media" || !act.detail) continue;
      const url = resolve(act.detail);
      if (!url || history.has(url)) continue;
      const kind = detectMediaKind(act.detail);
      if (kind === "file") continue;
      const position = act.position ?? Infinity;
      const previous = messages.findLast((msg) => msg.position !== undefined && msg.position < position);
      const group = "activity:" + (previous?.id ?? act.id);
      additions.push({ position, item: { url, name: act.title || kind, kind, group } });
    }
    if (additions.length > 0) {
      additions.sort((a, b) => a.position - b.position);
      for (const { item } of additions) history.set(item.url, item);
      if (file) {
        try {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file + ".tmp", JSON.stringify([...history.values()]));
          fs.renameSync(file + ".tmp", file);
        } catch (error) {
          console.error("Could not save media history", error);
        }
      }
    }
    return history;
  }
}
