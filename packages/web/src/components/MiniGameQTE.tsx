import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Bot, Check, Eye, LogOut, Play, RotateCcw, Trophy, X } from "lucide-react";
import type { FurnitureKind, LeaderboardEntry, MinigameLeaderboard } from "@t3-office/protocol";
import type { OfficeSoundEngine } from "../lib/soundEngine.ts";
import {
  canAcceptMemoryInput,
  canApplyMemoryProgress,
  evaluateMemoryTilePress,
  getMemoryShowSchedule,
  resolveMemoryTileFromKey,
  type MemoryPhase,
  type MemorySeatProgress,
} from "../lib/partyMemory.ts";
import "./MiniGameQTE.css";

export interface MiniGameMatchEvent {
  readonly id: number;
  readonly furnitureId: string;
  readonly kind: FurnitureKind;
  readonly actorId: string;
  readonly actorName: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly timestamp: number;
}

export interface ActiveMiniGame {
  readonly furnitureId: string;
  readonly kind: "ping_pong" | "arcade" | "chess_table" | "synth_station" | "meeting_table" | "sofa";
  readonly playerName: string;
  readonly opponents: readonly string[];
}

export interface MiniGameQTEProps {
  readonly game: ActiveMiniGame;
  readonly soundEngine: OfficeSoundEngine;
  readonly selfId?: string | null;
  readonly seatSlot?: number | null;
  readonly matchEvents?: readonly MiniGameMatchEvent[];
  readonly leaderboard?: readonly LeaderboardEntry[];
  readonly allLeaderboards?: MinigameLeaderboard;
  readonly subscribeRealtimeMatchEvent?: (
    listener: (ev: MiniGameMatchEvent) => void,
  ) => () => void;
  readonly onSendMatchEvent?: (
    furnitureId: string,
    kind: ActiveMiniGame["kind"],
    payload: Record<string, unknown>,
  ) => void;
  readonly onFinish: (furnitureId: string, score: number, won: boolean, summary: string) => void;
  readonly onClose: () => void;
}

export function isMiniGameFurniture(
  kind: FurnitureKind,
): kind is ActiveMiniGame["kind"] {
  return (
    kind === "ping_pong" ||
    kind === "arcade" ||
    kind === "chess_table" ||
    kind === "synth_station" ||
    kind === "meeting_table" ||
    kind === "sofa"
  );
}

function readString(payload: Readonly<Record<string, unknown>>, key: string): string | null {
  const val = payload[key];
  return typeof val === "string" ? val : null;
}

function readNumber(payload: Readonly<Record<string, unknown>>, key: string): number | null {
  const val = payload[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function readBoolean(payload: Readonly<Record<string, unknown>>, key: string): boolean | null {
  const val = payload[key];
  return typeof val === "boolean" ? val : null;
}

function readNumberArray(payload: Readonly<Record<string, unknown>>, key: string): number[] | null {
  const val = payload[key];
  if (!Array.isArray(val)) return null;
  const out: number[] = [];
  for (const item of val) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

function readStringArray(payload: Readonly<Record<string, unknown>>, key: string): string[] | null {
  const val = payload[key];
  if (!Array.isArray(val)) return null;
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== "string") return null;
    out.push(item);
  }
  return out;
}

function readRecord(payload: Readonly<Record<string, unknown>>, key: string): Readonly<Record<string, unknown>> | null {
  const val = payload[key];
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as Readonly<Record<string, unknown>>;
}

function exitPointerLockSafe(): void {
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch {
      void 0;
    }
  }
}

function requestPointerLockSafe(target: Element | null): void {
  if (!target || typeof target.requestPointerLock !== "function") return;
  if (document.pointerLockElement === target) return;
  try {
    const res = target.requestPointerLock() as unknown;
    if (res && typeof (res as Promise<void>).catch === "function") {
      (res as Promise<void>).catch(() => undefined);
    }
  } catch {
    void 0;
  }
}

function useCallout() {
  const [callout, setCallout] = useState<FloatingCallout | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [impactTone, setImpactTone] = useState<"perfect" | "good" | "miss">("good");
  const seqRef = useRef(0);

  const pushCallout = useCallback((label: string, tone: "perfect" | "good" | "miss", x = 0.5) => {
    seqRef.current += 1;
    setCallout({ id: seqRef.current, label, tone, x });
    setImpactTone(tone);
    setImpactTick((n) => n + 1);
  }, []);

  const clearCallout = useCallback(() => {
    setCallout(null);
  }, []);

  const impactClass = impactTick > 0 ? `impact-${impactTone}-${impactTick % 2}` : "";
  return { callout, impactClass, pushCallout, clearCallout };
}

function useMatchTimers() {
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  return { clearTimers, schedule };
}

function TableDoneActions(props: {
  readonly isSpectator: boolean;
  readonly onRematch: () => void;
  readonly onLobby: () => void;
}) {
  return (
    <>
      {!props.isSpectator && (
        <button type="button" className="qte-done-btn is-primary" onClick={props.onRematch}>
          <RotateCcw size={18} />
          <span>Rematch</span>
        </button>
      )}
      <button type="button" className="qte-done-btn" onClick={props.onLobby}>
        Lobby
      </button>
    </>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

type SlotKind = "empty" | "human" | "bot";
type TablePhase = "lobby" | "playing" | "ended";

interface TableSlot {
  readonly index: number;
  readonly kind: SlotKind;
  readonly id: string;
  readonly name: string;
  readonly ready: boolean;
}

const TABLE_BOT_POOL: ReadonlyArray<{ readonly id: string; readonly name: string }> = [
  { id: "bot-kai", name: "Bot Kai" },
  { id: "bot-nova", name: "Bot Nova" },
  { id: "bot-vera", name: "Bot Vera" },
];

function createEmptySlots(count: number): TableSlot[] {
  return Array.from({ length: count }, (_, index) => ({
    index,
    kind: "empty" as const,
    id: "",
    name: "",
    ready: false,
  }));
}

function serializeSlots(slots: readonly TableSlot[]): Array<Record<string, unknown>> {
  return slots.map((s) => ({
    index: s.index,
    kind: s.kind,
    id: s.id,
    name: s.name,
    ready: s.ready,
  }));
}

function parseSlots(raw: unknown, count: number): TableSlot[] | null {
  if (!Array.isArray(raw) || raw.length !== count) return null;
  const out: TableSlot[] = [];
  for (let i = 0; i < count; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const rec = item as Record<string, unknown>;
    const kindRaw = rec.kind;
    const kind: SlotKind = kindRaw === "human" || kindRaw === "bot" ? kindRaw : "empty";
    const id = typeof rec.id === "string" ? rec.id : "";
    const name = typeof rec.name === "string" ? rec.name : "";
    const ready = typeof rec.ready === "boolean" ? rec.ready : false;
    out.push({ index: i, kind, id, name, ready });
  }
  return out;
}

function pickAvailableBot(slots: readonly TableSlot[]): { readonly id: string; readonly name: string } {
  for (const bot of TABLE_BOT_POOL) {
    if (!slots.some((s) => s.kind === "bot" && s.id === bot.id)) {
      return bot;
    }
  }
  return { id: `bot-${Date.now()}`, name: "Bot" };
}

function resolveMatchHostId(slots: readonly TableSlot[], fallbackId: string): string {
  const firstHuman = slots.find((s) => s.kind === "human");
  return firstHuman ? firstHuman.id : fallbackId;
}

interface TableMatchState {
  readonly myId: string;
  readonly slots: readonly TableSlot[];
  readonly phase: TablePhase;
  readonly matchId: number;
  readonly hostActorId: string;
  readonly mySeatIndex: number | null;
  readonly isMatchHost: boolean;
  readonly isSpectator: boolean;
  readonly filledCount: number;
  readonly takeSlot: (seatIndex: number) => void;
  readonly leaveSlot: (seatIndex: number) => void;
  readonly toggleReady: (seatIndex: number) => void;
  readonly addBot: (seatIndex: number) => void;
  readonly removeBot: (seatIndex: number) => void;
  readonly startMatch: () => void;
  readonly returnToLobby: () => void;
  readonly markEnded: () => void;
}

function useTableMatch(params: {
  readonly furnitureId: string;
  readonly kind: ActiveMiniGame["kind"];
  readonly seatCount: 2 | 3;
  readonly selfId: string | null | undefined;
  readonly playerName: string;
  readonly soundEngine: OfficeSoundEngine;
  readonly matchEvents: readonly MiniGameMatchEvent[] | undefined;
  readonly onSendMatchEvent: MiniGameQTEProps["onSendMatchEvent"];
  readonly getSubGame?: () => string | undefined;
  readonly onSyncSubGame?: (subGame: string) => void;
  readonly getLiveSnapshot?: () => Record<string, unknown> | null;
  readonly onApplyLiveSnapshot?: (
    snapshot: Readonly<Record<string, unknown>>,
    slots: readonly TableSlot[],
    matchId: number,
  ) => void;
  readonly onMatchStart?: (slots: readonly TableSlot[], matchId: number) => void;
  readonly onReturnToLobby?: () => void;
  readonly onSpectatorJoined?: () => void;
}): TableMatchState {
  const {
    furnitureId,
    kind,
    seatCount,
    selfId,
    playerName,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    getSubGame,
    onSyncSubGame,
    getLiveSnapshot,
    onApplyLiveSnapshot,
    onMatchStart,
    onReturnToLobby,
    onSpectatorJoined,
  } = params;

  const myId = selfId && selfId.length > 0 ? selfId : `local-${playerName}`;
  const [slots, setSlots] = useState<readonly TableSlot[]>(() => createEmptySlots(seatCount));
  const [phase, setPhase] = useState<TablePhase>("lobby");
  const [matchId, setMatchId] = useState(0);
  const [hostActorId, setHostActorId] = useState(myId);

  const slotsRef = useRef<readonly TableSlot[]>(slots);
  const phaseRef = useRef<TablePhase>(phase);
  const matchIdRef = useRef<number>(matchId);
  const hostActorIdRef = useRef<string>(hostActorId);
  const revRef = useRef(0);
  const lastEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const sendRef = useRef(onSendMatchEvent);
  const getSubGameRef = useRef(getSubGame);
  const onSyncSubGameRef = useRef(onSyncSubGame);
  const getLiveSnapshotRef = useRef(getLiveSnapshot);
  const onApplyLiveSnapshotRef = useRef(onApplyLiveSnapshot);
  const onMatchStartRef = useRef(onMatchStart);
  const onReturnToLobbyRef = useRef(onReturnToLobby);
  const onSpectatorJoinedRef = useRef(onSpectatorJoined);

  sendRef.current = onSendMatchEvent;
  getSubGameRef.current = getSubGame;
  onSyncSubGameRef.current = onSyncSubGame;
  getLiveSnapshotRef.current = getLiveSnapshot;
  onApplyLiveSnapshotRef.current = onApplyLiveSnapshot;
  onMatchStartRef.current = onMatchStart;
  onReturnToLobbyRef.current = onReturnToLobby;
  onSpectatorJoinedRef.current = onSpectatorJoined;

  const commitSlots = useCallback((next: readonly TableSlot[]) => {
    slotsRef.current = next;
    setSlots(next);
  }, []);

  const commitPhase = useCallback((next: TablePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const empty = createEmptySlots(seatCount);
    slotsRef.current = empty;
    phaseRef.current = "lobby";
    matchIdRef.current = 0;
    hostActorIdRef.current = myId;
    revRef.current = 0;
    setSlots(empty);
    setPhase("lobby");
    setMatchId(0);
    setHostActorId(myId);

    sendRef.current?.(furnitureId, kind, {
      type: "spectate_request",
      senderId: myId,
      actorId: myId,
      actorName: playerName,
    });

    return () => {
      if (phaseRef.current === "playing") {
        const snapshot = getLiveSnapshotRef.current?.() ?? {};
        const sub = getSubGameRef.current?.();
        const syncPayload: Record<string, unknown> = {
          type: "table_snapshot",
          senderId: myId,
          phase: "playing",
          matchId: matchIdRef.current,
          hostActorId: hostActorIdRef.current,
          slots: serializeSlots(slotsRef.current),
          state: snapshot,
        };
        if (sub !== undefined) {
          syncPayload.subGame = sub;
        }
        sendRef.current?.(furnitureId, kind, syncPayload);
      }
    };
  }, [furnitureId, kind, myId, playerName, seatCount]);

  useEffect(() => {
    if (phase !== "playing") return;
    const syncToServer = () => {
      if (phaseRef.current !== "playing") return;
      const snapshot = getLiveSnapshotRef.current?.() ?? {};
      const sub = getSubGameRef.current?.();
      const syncPayload: Record<string, unknown> = {
        type: "table_snapshot",
        senderId: myId,
        phase: "playing",
        matchId: matchIdRef.current,
        hostActorId: hostActorIdRef.current,
        slots: serializeSlots(slotsRef.current),
        state: snapshot,
      };
      if (sub !== undefined) {
        syncPayload.subGame = sub;
      }
      sendRef.current?.(furnitureId, kind, syncPayload);
    };
    syncToServer();
    const timer = window.setInterval(syncToServer, 2000);
    return () => window.clearInterval(timer);
  }, [furnitureId, kind, myId, phase]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;

    for (const ev of matchEvents) {
      if (ev.id <= lastEventIdRef.current) continue;
      lastEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;

      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === myId || (selfId && ev.actorId === selfId)) continue;

      const type = readString(ev.payload, "type");
      if (!type) continue;

      if (type === "spectate_request") {
        const sub = getSubGameRef.current?.();
        if (phaseRef.current === "playing") {
          if (hostActorIdRef.current === myId) {
            onSpectatorJoinedRef.current?.();
            const snapshot = getLiveSnapshotRef.current?.() ?? {};
            const syncPayload: Record<string, unknown> = {
              type: "spectate_sync",
              senderId: myId,
              phase: "playing",
              matchId: matchIdRef.current,
              hostActorId: myId,
              slots: serializeSlots(slotsRef.current),
              state: snapshot,
            };
            if (sub !== undefined) {
              syncPayload.subGame = sub;
            }
            sendRef.current?.(furnitureId, kind, syncPayload);
          }
        } else {
          const firstHuman = slotsRef.current.find((s) => s.kind === "human");
          const hasAnyFilled = slotsRef.current.some((s) => s.kind !== "empty");
          const shouldReply =
            (firstHuman !== undefined && firstHuman.id === myId) ||
            (firstHuman === undefined && hasAnyFilled && revRef.current > 0);
          if (shouldReply) {
            const syncPayload: Record<string, unknown> = {
              type: "slot_sync",
              senderId: myId,
              phase: phaseRef.current,
              matchId: matchIdRef.current,
              hostActorId: hostActorIdRef.current,
              slots: serializeSlots(slotsRef.current),
              rev: revRef.current,
            };
            if (sub !== undefined) {
              syncPayload.subGame = sub;
            }
            sendRef.current?.(furnitureId, kind, syncPayload);
          }
        }
        continue;
      }

      if (type === "slot_sync") {
        if (phaseRef.current !== "lobby") continue;
        const incomingRev = readNumber(ev.payload, "rev") ?? 0;
        const parsed = parseSlots(ev.payload.slots, seatCount);
        if (!parsed) continue;
        if (revRef.current === 0 || incomingRev >= revRef.current) {
          revRef.current = Math.max(revRef.current, Math.trunc(incomingRev));
          commitSlots(parsed);
          const sub = readString(ev.payload, "subGame");
          if (sub !== null) {
            onSyncSubGameRef.current?.(sub);
          }
        }
        continue;
      }

      if (type === "slot_action") {
        if (phaseRef.current !== "lobby") continue;
        const action = readString(ev.payload, "action");
        const seatIndex = readNumber(ev.payload, "seatIndex");
        if (!action || seatIndex === null) continue;
        const idx = Math.trunc(seatIndex);
        if (idx < 0 || idx >= seatCount) continue;
        const incomingRev = readNumber(ev.payload, "rev");
        if (incomingRev !== null) {
          revRef.current = Math.max(revRef.current, Math.trunc(incomingRev));
        }

        const cur = slotsRef.current.slice();
        const target = cur[idx];
        if (!target) continue;

        if (action === "take") {
          const actorId = readString(ev.payload, "actorId") ?? senderId;
          const actorName = readString(ev.payload, "actorName") ?? ev.actorName;
          if (!actorId) continue;
          const canTake =
            target.kind === "empty" ||
            (target.kind === "human" && target.id === actorId) ||
            (target.kind === "human" && actorId.localeCompare(target.id) < 0);
          if (!canTake) continue;
          for (let i = 0; i < cur.length; i += 1) {
            const s = cur[i];
            if (s && s.kind === "human" && s.id === actorId) {
              cur[i] = { index: i, kind: "empty", id: "", name: "", ready: false };
            }
          }
          cur[idx] = { index: idx, kind: "human", id: actorId, name: actorName, ready: true };
          commitSlots(cur);
        } else if (action === "leave") {
          const actorId = readString(ev.payload, "actorId") ?? senderId;
          if (target.kind === "human" && target.id === actorId) {
            cur[idx] = { index: idx, kind: "empty", id: "", name: "", ready: false };
            commitSlots(cur);
          }
        } else if (action === "ready") {
          const actorId = readString(ev.payload, "actorId") ?? senderId;
          const ready = readBoolean(ev.payload, "ready");
          if (ready !== null && target.kind === "human" && target.id === actorId) {
            cur[idx] = { ...target, ready };
            commitSlots(cur);
          }
        } else if (action === "add_bot") {
          const botId = readString(ev.payload, "botId");
          const botName = readString(ev.payload, "botName");
          if (target.kind === "empty" && botId && botName) {
            cur[idx] = { index: idx, kind: "bot", id: botId, name: botName, ready: true };
            commitSlots(cur);
          }
        } else if (action === "remove_bot") {
          if (target.kind === "bot") {
            cur[idx] = { index: idx, kind: "empty", id: "", name: "", ready: false };
            commitSlots(cur);
          }
        }
        continue;
      }

      if (type === "match_start") {
        const parsed = parseSlots(ev.payload.slots, seatCount);
        const nextMatchId = readNumber(ev.payload, "matchId");
        const nextHost = readString(ev.payload, "hostActorId");
        if (!parsed || nextMatchId === null) continue;
        const sub = readString(ev.payload, "subGame");
        if (sub !== null) {
          onSyncSubGameRef.current?.(sub);
        }
        const resolvedMatchId = Math.trunc(nextMatchId);
        const resolvedHost = nextHost && nextHost.length > 0 ? nextHost : resolveMatchHostId(parsed, senderId);
        matchIdRef.current = resolvedMatchId;
        hostActorIdRef.current = resolvedHost;
        setMatchId(resolvedMatchId);
        setHostActorId(resolvedHost);
        commitSlots(parsed);
        commitPhase("playing");
        onMatchStartRef.current?.(parsed, resolvedMatchId);
        continue;
      }

      if (type === "match_lobby") {
        const parsed = parseSlots(ev.payload.slots, seatCount);
        if (parsed) {
          commitSlots(parsed);
        }
        const incomingRev = readNumber(ev.payload, "rev");
        if (incomingRev !== null) {
          revRef.current = Math.max(revRef.current, Math.trunc(incomingRev));
        }
        commitPhase("lobby");
        onReturnToLobbyRef.current?.();
        continue;
      }

      if (type === "spectate_sync") {
        const parsed = parseSlots(ev.payload.slots, seatCount);
        const incomingMatchId = readNumber(ev.payload, "matchId");
        const incomingHost = readString(ev.payload, "hostActorId");
        const stateObj = readRecord(ev.payload, "state");
        if (!parsed || incomingMatchId === null) continue;
        const resolvedMatchId = Math.trunc(incomingMatchId);
        if (phaseRef.current === "playing" && resolvedMatchId === matchIdRef.current) continue;
        const sub = readString(ev.payload, "subGame");
        if (sub !== null) {
          onSyncSubGameRef.current?.(sub);
        }
        const resolvedHost = incomingHost && incomingHost.length > 0 ? incomingHost : resolveMatchHostId(parsed, senderId);
        matchIdRef.current = resolvedMatchId;
        hostActorIdRef.current = resolvedHost;
        setMatchId(resolvedMatchId);
        setHostActorId(resolvedHost);
        commitSlots(parsed);
        commitPhase("playing");
        if (stateObj) {
          onApplyLiveSnapshotRef.current?.(stateObj, parsed, resolvedMatchId);
        }
      }
    }
  }, [commitPhase, commitSlots, furnitureId, kind, matchEvents, myId, seatCount, selfId]);

  const applyLocalSlotChange = useCallback(
    (
      next: readonly TableSlot[],
      actionPayload: Record<string, unknown>,
      clickVol = 0.65,
    ) => {
      soundEngine.unlock();
      soundEngine.playKeyClick(clickVol, "key");
      revRef.current += 1;
      commitSlots(next);
      sendRef.current?.(furnitureId, kind, {
        type: "slot_action",
        senderId: myId,
        rev: revRef.current,
        ...actionPayload,
      });
    },
    [commitSlots, furnitureId, kind, myId, soundEngine],
  );

  const takeSlot = useCallback(
    (seatIndex: number) => {
      if (phaseRef.current !== "lobby") return;
      const cur = slotsRef.current;
      const target = cur[seatIndex];
      if (!target || target.kind !== "empty") return;
      const next = cur.map((s) =>
        s.index === seatIndex
          ? { index: seatIndex, kind: "human" as const, id: myId, name: playerName, ready: true }
          : s.kind === "human" && s.id === myId
            ? { index: s.index, kind: "empty" as const, id: "", name: "", ready: false }
            : s,
      );
      applyLocalSlotChange(next, { action: "take", seatIndex, actorId: myId, actorName: playerName });
    },
    [applyLocalSlotChange, myId, playerName],
  );

  const leaveSlot = useCallback(
    (seatIndex: number) => {
      if (phaseRef.current !== "lobby") return;
      const target = slotsRef.current[seatIndex];
      if (!target || target.kind !== "human" || target.id !== myId) return;
      const next = slotsRef.current.map((s) =>
        s.index === seatIndex ? { index: seatIndex, kind: "empty" as const, id: "", name: "", ready: false } : s,
      );
      applyLocalSlotChange(next, { action: "leave", seatIndex, actorId: myId }, 0.55);
    },
    [applyLocalSlotChange, myId],
  );

  const toggleReady = useCallback(
    (seatIndex: number) => {
      if (phaseRef.current !== "lobby") return;
      const target = slotsRef.current[seatIndex];
      if (!target || target.kind !== "human" || target.id !== myId) return;
      const ready = !target.ready;
      const next = slotsRef.current.map((s) => (s.index === seatIndex ? { ...s, ready } : s));
      applyLocalSlotChange(next, { action: "ready", seatIndex, actorId: myId, ready }, 0.6);
    },
    [applyLocalSlotChange, myId],
  );

  const addBot = useCallback(
    (seatIndex: number) => {
      if (phaseRef.current !== "lobby") return;
      const cur = slotsRef.current;
      const target = cur[seatIndex];
      if (!target || target.kind !== "empty") return;
      const bot = pickAvailableBot(cur);
      const next = cur.map((s) =>
        s.index === seatIndex ? { index: seatIndex, kind: "bot" as const, id: bot.id, name: bot.name, ready: true } : s,
      );
      applyLocalSlotChange(next, { action: "add_bot", seatIndex, botId: bot.id, botName: bot.name });
    },
    [applyLocalSlotChange],
  );

  const removeBot = useCallback(
    (seatIndex: number) => {
      if (phaseRef.current !== "lobby") return;
      const target = slotsRef.current[seatIndex];
      if (!target || target.kind !== "bot") return;
      const next = slotsRef.current.map((s) =>
        s.index === seatIndex ? { index: seatIndex, kind: "empty" as const, id: "", name: "", ready: false } : s,
      );
      applyLocalSlotChange(next, { action: "remove_bot", seatIndex }, 0.55);
    },
    [applyLocalSlotChange],
  );

  const startMatch = useCallback(() => {
    const cur = slotsRef.current;
    const filled = cur.filter((s) => s.kind !== "empty");
    if (filled.length < 2) return;
    soundEngine.unlock();
    soundEngine.playArcadeCoin();
    const nextMatchId = matchIdRef.current + 1;
    const nextHost = resolveMatchHostId(cur, myId);
    matchIdRef.current = nextMatchId;
    hostActorIdRef.current = nextHost;
    setMatchId(nextMatchId);
    setHostActorId(nextHost);
    commitPhase("playing");
    const sub = getSubGameRef.current?.();
    const payload: Record<string, unknown> = {
      type: "match_start",
      senderId: myId,
      matchId: nextMatchId,
      hostActorId: nextHost,
      slots: serializeSlots(cur),
    };
    if (sub !== undefined) {
      payload.subGame = sub;
    }
    sendRef.current?.(furnitureId, kind, payload);
    onMatchStartRef.current?.(cur, nextMatchId);
  }, [commitPhase, furnitureId, kind, myId, soundEngine]);

  const returnToLobby = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playKeyClick(0.6, "key");
    revRef.current += 1;
    commitPhase("lobby");
    sendRef.current?.(furnitureId, kind, {
      type: "match_lobby",
      senderId: myId,
      slots: serializeSlots(slotsRef.current),
      rev: revRef.current,
    });
    onReturnToLobbyRef.current?.();
  }, [commitPhase, furnitureId, kind, myId, soundEngine]);

  const markEnded = useCallback(() => {
    commitPhase("ended");
  }, [commitPhase]);

  const foundSeat = slots.findIndex((s) => s.kind === "human" && s.id === myId);
  const mySeatIndex = foundSeat >= 0 ? foundSeat : null;
  const isMatchHost = hostActorId === myId;
  const isSpectator = phase !== "lobby" && mySeatIndex === null;
  const filledCount = slots.filter((s) => s.kind !== "empty").length;

  return useMemo(
    () => ({
      myId,
      slots,
      phase,
      matchId,
      hostActorId,
      mySeatIndex,
      isMatchHost,
      isSpectator,
      filledCount,
      takeSlot,
      leaveSlot,
      toggleReady,
      addBot,
      removeBot,
      startMatch,
      returnToLobby,
      markEnded,
    }),
    [
      myId,
      slots,
      phase,
      matchId,
      hostActorId,
      mySeatIndex,
      isMatchHost,
      isSpectator,
      filledCount,
      takeSlot,
      leaveSlot,
      toggleReady,
      addBot,
      removeBot,
      startMatch,
      returnToLobby,
      markEnded,
    ],
  );
}

function SpectatorHudTag() {
  return (
    <span className="qte-watch-tag">
      <Eye size={18} />
      <span>Watching</span>
    </span>
  );
}

function TableLobbyOverlay(props: {
  readonly slots: readonly TableSlot[];
  readonly seatLabels: readonly string[];
  readonly myId: string;
  readonly filledCount: number;
  readonly onTakeSlot: (index: number) => void;
  readonly onLeaveSlot: (index: number) => void;
  readonly onToggleReady: (index: number) => void;
  readonly onAddBot: (index: number) => void;
  readonly onRemoveBot: (index: number) => void;
  readonly onStart: () => void;
}) {
  const {
    slots,
    seatLabels,
    myId,
    filledCount,
    onTakeSlot,
    onLeaveSlot,
    onToggleReady,
    onAddBot,
    onRemoveBot,
    onStart,
  } = props;

  const canStart = filledCount >= 2;

  return (
    <div
      className="qte-lobby-overlay"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="qte-lobby-tray">
        <div className={`qte-lobby-seats is-count-${slots.length}`}>
          {slots.map((slot) => {
            const label = seatLabels[slot.index] ?? `Seat ${slot.index + 1}`;
            const isSelf = slot.kind === "human" && slot.id === myId;

            if (slot.kind === "empty") {
              return (
                <div key={slot.index} className="qte-lobby-seat is-empty">
                  <button
                    type="button"
                    className="qte-lobby-sit-btn"
                    onClick={() => onTakeSlot(slot.index)}
                  >
                    <span className="qte-lobby-seat-tag">{label}</span>
                  </button>
                  <button
                    type="button"
                    className="qte-lobby-bot-add"
                    onClick={() => onAddBot(slot.index)}
                    aria-label={`Add bot to ${label}`}
                  >
                    <Bot size={18} />
                    <span>+</span>
                  </button>
                </div>
              );
            }

            if (slot.kind === "bot") {
              return (
                <div key={slot.index} className="qte-lobby-seat is-bot">
                  <span className="qte-lobby-seat-main">
                    <Bot size={19} className="qte-lobby-bot-ico" />
                    <span className="qte-lobby-seat-name">{slot.name}</span>
                  </span>
                  <button
                    type="button"
                    className="qte-lobby-icon-btn"
                    onClick={() => onRemoveBot(slot.index)}
                    aria-label={`Remove ${slot.name}`}
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            }

            if (isSelf) {
              return (
                <div key={slot.index} className={`qte-lobby-seat is-self ${slot.ready ? "is-ready" : ""}`}>
                  <button
                    type="button"
                    className="qte-lobby-ready-btn"
                    onClick={() => onToggleReady(slot.index)}
                    aria-label={slot.ready ? "Set not ready" : "Set ready"}
                  >
                    <span className={`qte-lobby-dot ${slot.ready ? "is-ready" : ""}`}>
                      {slot.ready && <Check size={15} strokeWidth={3} />}
                    </span>
                    <span className="qte-lobby-seat-name">{slot.name}</span>
                  </button>
                  <button
                    type="button"
                    className="qte-lobby-icon-btn"
                    onClick={() => onLeaveSlot(slot.index)}
                    aria-label="Leave seat"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
              );
            }

            return (
              <div key={slot.index} className="qte-lobby-seat is-peer">
                <span className="qte-lobby-seat-main">
                  <span className={`qte-lobby-live-dot ${slot.ready ? "is-ready" : ""}`} />
                  <span className="qte-lobby-seat-name">{slot.name}</span>
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="qte-lobby-start-btn"
          disabled={!canStart}
          onClick={onStart}
        >
          <Play size={20} fill="currentColor" />
          <span>Start</span>
        </button>
      </div>
    </div>
  );
}

interface FloatingCallout {
  readonly id: number;
  readonly tone: "perfect" | "good" | "miss";
  readonly x: number;
  readonly label: string;
}

const LeaderboardContext = createContext<{
  readonly currentKind: FurnitureKind;
  readonly entries: readonly LeaderboardEntry[];
  readonly allLeaderboards: MinigameLeaderboard;
}>({
  currentKind: "chess_table",
  entries: [],
  allLeaderboards: {},
});

const LEADERBOARD_GAME_LABELS: ReadonlyArray<{ readonly kind: FurnitureKind; readonly label: string }> = [
  { kind: "chess_table", label: "Chess" },
  { kind: "ping_pong", label: "Ping Pong" },
  { kind: "arcade", label: "Arcade" },
  { kind: "synth_station", label: "Synth" },
  { kind: "meeting_table", label: "Table" },
  { kind: "sofa", label: "Couch" },
  { kind: "slot_machine", label: "Slots" },
];

function GameShell(props: {
  readonly label: string;
  readonly hud: ReactNode;
  readonly callout: FloatingCallout | null;
  readonly doneSummary: string | null;
  readonly doneActions?: ReactNode;
  readonly onEndGame?: () => void;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const { label, hud, callout, doneSummary, doneActions, onEndGame, onClose, children } = props;
  const lbCtx = useContext(LeaderboardContext);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [selectedLbKind, setSelectedLbKind] = useState<FurnitureKind>(lbCtx.currentKind);

  useEffect(() => {
    setSelectedLbKind(lbCtx.currentKind);
  }, [lbCtx.currentKind]);

  const activeLbEntries =
    selectedLbKind === lbCtx.currentKind
      ? lbCtx.entries
      : (lbCtx.allLeaderboards[selectedLbKind] ?? []);

  useEffect(() => {
    const suppressContextMenu = (e: MouseEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        target.closest(".drawer, input, textarea, [contenteditable='true']")
      ) {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("contextmenu", suppressContextMenu);
    return () => {
      window.removeEventListener("contextmenu", suppressContextMenu);
    };
  }, []);

  return (
    <div
      className="qte-overlay qte-prop"
      role="dialog"
      aria-label={label}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="qte-hud">
        <div className="qte-hud-scorebar">{hud}</div>
        <div className="qte-hud-controls">
          <button
            type="button"
            className={`qte-lb-btn ${showLeaderboard ? "is-active" : ""}`}
            onClick={() => setShowLeaderboard((v) => !v)}
            title="Leaderboard"
            aria-label="Leaderboard"
            aria-expanded={showLeaderboard}
          >
            <Trophy size={16} />
            <span>Records</span>
            {lbCtx.entries.length > 0 && <span className="qte-lb-count">{lbCtx.entries.length}</span>}
          </button>
          {onEndGame && !doneSummary && (
            <button
              type="button"
              className="qte-end-game-btn"
              onClick={onEndGame}
            >
              End Game
            </button>
          )}
          <button type="button" className="qte-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
      </div>
      <div className={`qte-hit-surface ${doneSummary ? "is-done" : ""}`}>
        {callout && !doneSummary && (
          <div
            key={`c-${callout.id}`}
            className={`qte-float-callout is-${callout.tone}`}
            style={{ left: `${clamp(callout.x * 100, 14, 86)}%` }}
          >
            {callout.label}
          </div>
        )}
        {children}
        {showLeaderboard && (
          <div
            className="qte-lb-panel"
            role="dialog"
            aria-label={`${label} Leaderboard`}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            <div className="qte-lb-head">
              <span className="qte-lb-title">
                <Trophy size={17} />
                <span>Office Leaderboard</span>
              </span>
              <button
                type="button"
                className="qte-close"
                onClick={() => setShowLeaderboard(false)}
                aria-label="Close leaderboard"
              >
                <X size={16} />
              </button>
            </div>
            <div className="qte-lb-tabs">
              {LEADERBOARD_GAME_LABELS.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  className={`qte-lb-tab ${selectedLbKind === item.kind ? "is-active" : ""}`}
                  onClick={() => setSelectedLbKind(item.kind)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="qte-lb-body">
              {activeLbEntries.length === 0 ? (
                <div className="qte-lb-empty">No records yet — finish a match to claim #1!</div>
              ) : (
                <table className="qte-lb-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Player</th>
                      <th>Wins</th>
                      <th>Best</th>
                      <th>Games</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeLbEntries.slice(0, 10).map((entry, idx) => (
                      <tr key={entry.playerName} className={idx < 3 ? `is-top-${idx + 1}` : ""}>
                        <td className="qte-lb-rank">#{idx + 1}</td>
                        <td className="qte-lb-player" title={entry.lastSummary}>
                          {entry.playerName}
                        </td>
                        <td>{entry.wins}</td>
                        <td>{entry.bestScore}</td>
                        <td>{entry.gamesPlayed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
        {doneSummary && (
          <div className="qte-done-ribbon" onPointerDown={(e) => e.stopPropagation()}>
            <span className="qte-done-text">{doneSummary}</span>
            <div className="qte-done-actions">
              {doneActions ?? (
                <button type="button" className="qte-done-btn" onClick={onClose}>
                  Done
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

type ChessColor = "w" | "b";
type ChessPieceType = "K" | "Q" | "R" | "N" | "P";

interface ChessPiece {
  readonly color: ChessColor;
  readonly type: ChessPieceType;
}

type ChessBoard = ReadonlyArray<ChessPiece | null>;

interface ChessMove {
  readonly from: number;
  readonly to: number;
}

const CHESS_SIZE = 6;
const CHESS_FILES: readonly string[] = ["a", "b", "c", "d", "e", "f"];
const CHESS_SEAT_LABELS: readonly string[] = ["White", "Black"];
const CHESS_PIECE_VALUE: Record<ChessPieceType, number> = {
  P: 100,
  N: 320,
  R: 500,
  Q: 900,
  K: 20000,
};

const KNIGHT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const ROOK_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const QUEEN_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function createInitialChessBoard(): ChessBoard {
  const backRank: readonly ChessPieceType[] = ["R", "N", "Q", "K", "N", "R"];
  const cells: Array<ChessPiece | null> = Array.from({ length: 36 }, () => null);
  for (let col = 0; col < CHESS_SIZE; col += 1) {
    const type = backRank[col];
    if (type) {
      cells[col] = { color: "b", type };
      cells[CHESS_SIZE + col] = { color: "b", type: "P" };
      cells[4 * CHESS_SIZE + col] = { color: "w", type: "P" };
      cells[5 * CHESS_SIZE + col] = { color: "w", type };
    }
  }
  return cells;
}

function serializeChessBoard(board: ChessBoard): string[] {
  return board.map((cell) => (cell ? `${cell.color}${cell.type}` : ""));
}

function parseChessBoard(raw: readonly string[]): ChessBoard | null {
  if (raw.length !== 36) return null;
  const out: Array<ChessPiece | null> = [];
  for (const code of raw) {
    if (code === "") {
      out.push(null);
      continue;
    }
    if (code.length !== 2) return null;
    const c = code[0];
    const t = code[1];
    if ((c !== "w" && c !== "b") || (t !== "K" && t !== "Q" && t !== "R" && t !== "N" && t !== "P")) {
      return null;
    }
    out.push({ color: c, type: t });
  }
  return out;
}

function oppositeColor(color: ChessColor): ChessColor {
  return color === "w" ? "b" : "w";
}

function applyChessMove(board: ChessBoard, from: number, to: number): {
  readonly board: ChessBoard;
  readonly captured: ChessPiece | null;
  readonly promoted: boolean;
} {
  const piece = board[from] ?? null;
  const captured = board[to] ?? null;
  const next = board.slice();
  if (!piece) {
    return { board: next, captured: null, promoted: false };
  }
  const toRow = Math.floor(to / CHESS_SIZE);
  const promoted =
    piece.type === "P" && ((piece.color === "w" && toRow === 0) || (piece.color === "b" && toRow === CHESS_SIZE - 1));
  next[from] = null;
  next[to] = promoted ? { color: piece.color, type: "Q" } : piece;
  return { board: next, captured, promoted };
}

function generatePseudoMovesFrom(board: ChessBoard, from: number): ChessMove[] {
  const piece = board[from];
  if (!piece) return [];
  const row = Math.floor(from / CHESS_SIZE);
  const col = from % CHESS_SIZE;
  const moves: ChessMove[] = [];

  if (piece.type === "P") {
    const dir = piece.color === "w" ? -1 : 1;
    const nextRow = row + dir;
    if (nextRow >= 0 && nextRow < CHESS_SIZE) {
      const forward = nextRow * CHESS_SIZE + col;
      if (!board[forward]) {
        moves.push({ from, to: forward });
      }
      for (const dc of [-1, 1]) {
        const nextCol = col + dc;
        if (nextCol >= 0 && nextCol < CHESS_SIZE) {
          const targetIdx = nextRow * CHESS_SIZE + nextCol;
          const target = board[targetIdx];
          if (target && target.color !== piece.color) {
            moves.push({ from, to: targetIdx });
          }
        }
      }
    }
    return moves;
  }

  if (piece.type === "N") {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
        const idx = nr * CHESS_SIZE + nc;
        const target = board[idx];
        if (!target || target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
      }
    }
    return moves;
  }

  if (piece.type === "K") {
    for (const [dr, dc] of QUEEN_DIRS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
        const idx = nr * CHESS_SIZE + nc;
        const target = board[idx];
        if (!target || target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
      }
    }
    return moves;
  }

  const dirs = piece.type === "R" ? ROOK_DIRS : QUEEN_DIRS;
  for (const [dr, dc] of dirs) {
    let nr = row + dr;
    let nc = col + dc;
    while (nr >= 0 && nr < CHESS_SIZE && nc >= 0 && nc < CHESS_SIZE) {
      const idx = nr * CHESS_SIZE + nc;
      const target = board[idx];
      if (!target) {
        moves.push({ from, to: idx });
      } else {
        if (target.color !== piece.color) {
          moves.push({ from, to: idx });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return moves;
}

function findKingSquare(board: ChessBoard, color: ChessColor): number {
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (p && p.color === color && p.type === "K") return i;
  }
  return -1;
}

function isKingInCheck(board: ChessBoard, color: ChessColor): boolean {
  const kingSq = findKingSquare(board, color);
  if (kingSq < 0) return true;
  const attacker = oppositeColor(color);
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p || p.color !== attacker) continue;
    const moves = generatePseudoMovesFrom(board, i);
    for (const mv of moves) {
      if (mv.to === kingSq) return true;
    }
  }
  return false;
}

function generateLegalMoves(board: ChessBoard, color: ChessColor): ChessMove[] {
  const legal: ChessMove[] = [];
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p || p.color !== color) continue;
    const pseudo = generatePseudoMovesFrom(board, i);
    for (const mv of pseudo) {
      const res = applyChessMove(board, mv.from, mv.to);
      if (!isKingInCheck(res.board, color)) {
        legal.push(mv);
      }
    }
  }
  return legal;
}

function evaluateBoardForColor(board: ChessBoard, color: ChessColor): number {
  let score = 0;
  for (let i = 0; i < board.length; i += 1) {
    const p = board[i];
    if (!p) continue;
    const row = Math.floor(i / CHESS_SIZE);
    const col = i % CHESS_SIZE;
    const centerDist = Math.abs(row - 2.5) + Math.abs(col - 2.5);
    const posBonus = (5 - centerDist) * (p.type === "K" ? 4 : 12);
    const advanceBonus = p.type === "P" ? (p.color === "b" ? row * 24 : (5 - row) * 24) : 0;
    const val = CHESS_PIECE_VALUE[p.type] + posBonus + advanceBonus;
    score += p.color === color ? val : -val;
  }
  return score;
}

function pickBotChessMove(board: ChessBoard, botColor: ChessColor): ChessMove | null {
  const botMoves = generateLegalMoves(board, botColor);
  if (botMoves.length === 0) return null;
  const enemyColor = oppositeColor(botColor);

  const scored: Array<{ readonly mv: ChessMove; readonly score: number }> = [];

  for (const mv of botMoves) {
    const afterBot = applyChessMove(board, mv.from, mv.to).board;
    if (findKingSquare(afterBot, enemyColor) < 0) {
      return mv;
    }
    const enemyReplies = generateLegalMoves(afterBot, enemyColor);
    let moveScore: number;
    if (enemyReplies.length === 0) {
      moveScore = isKingInCheck(afterBot, enemyColor) ? 100000 : 0;
    } else {
      let worstForBot = Infinity;
      for (const reply of enemyReplies) {
        const afterEnemy = applyChessMove(afterBot, reply.from, reply.to).board;
        const evalVal = evaluateBoardForColor(afterEnemy, botColor);
        if (evalVal < worstForBot) {
          worstForBot = evalVal;
        }
      }
      const noise = (Math.random() - 0.5) * 50;
      moveScore = worstForBot + (isKingInCheck(afterBot, enemyColor) ? 35 : 0) + noise;
    }
    scored.push({ mv, score: moveScore });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (!top) return botMoves[0] ?? null;

  if (top.score >= 90000 || scored.length === 1) {
    return top.mv;
  }

  const plausible = scored.filter((item) => item.score >= top.score - 360);
  if (plausible.length >= 2 && Math.random() < 0.22) {
    const pickIdx = plausible.length >= 3 && Math.random() < 0.38 ? 2 : 1;
    return plausible[pickIdx]?.mv ?? top.mv;
  }

  return top.mv;
}

function ChessPieceSvg(props: { readonly piece: ChessPiece }) {
  const { color, type } = props.piece;
  const fill = color === "w" ? "#fbf5e6" : "#241b16";
  const stroke = color === "w" ? "#3b2718" : "#e5cba0";
  const accent = color === "w" ? "#d6bf96" : "#4a382c";

  return (
    <svg className={`qte-chess-piece-svg is-${color}`} viewBox="0 0 44 48" fill="none" aria-hidden="true">
      {type === "P" && (
        <>
          <circle cx="22" cy="14" r="6.5" fill={fill} stroke={stroke} strokeWidth="2.2" />
          <path
            d="M16 22C16 25 14 31 11 36H33C30 31 28 25 28 22H16Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="36" width="26" height="5.5" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "R" && (
        <>
          <path
            d="M11 10H16V14H20V10H24V14H28V10H33V19L29 22V35H15V22L11 19V10Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "N" && (
        <>
          <path
            d="M14 36L16 27C13 26.5 11 27.5 9.5 25L12 18L16 14L15 9L20 11C24.5 9.5 31 12.5 32.5 19.5C33.5 25 31.5 31 29 36H14Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="16.5" r="1.6" fill={stroke} />
          <rect x="9" y="36" width="26" height="5.5" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "Q" && (
        <>
          <path
            d="M8 14L14 25L18 11L22 23L26 11L30 25L36 14L32 35H12L8 14Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="18" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="26" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="36" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
      {type === "K" && (
        <>
          <path d="M22 5V13M18.5 8.5H25.5" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M12 18C12 14.5 16 13 22 13C28 13 32 14.5 32 18L29.5 35H14.5L12 18Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="9" y="35.5" width="26" height="6" rx="2.5" fill={accent} stroke={stroke} strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function BlitzChessGame(props: MiniGameQTEProps) {
  const {
    game,
    soundEngine,
    selfId,
    matchEvents,
    subscribeRealtimeMatchEvent,
    onSendMatchEvent,
    onFinish,
    onClose,
  } = props;

  const [board, setBoard] = useState<ChessBoard>(() => createInitialChessBoard());
  const [turn, setTurn] = useState<ChessColor>("w");
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const [whiteCaptures, setWhiteCaptures] = useState(0);
  const [blackCaptures, setBlackCaptures] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();

  const boardRef = useRef<ChessBoard>(board);
  const turnRef = useRef<ChessColor>(turn);
  const lastMoveRef = useRef<ChessMove | null>(lastMove);
  const capturesRef = useRef({ w: 0, b: 0 });
  const finishedRef = useRef(false);
  const botTimerRef = useRef<number | null>(null);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const resetBoard = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    const initial = createInitialChessBoard();
    boardRef.current = initial;
    turnRef.current = "w";
    lastMoveRef.current = null;
    capturesRef.current = { w: 0, b: 0 };
    finishedRef.current = false;
    setBoard(initial);
    setTurn("w");
    setSelectedSq(null);
    setLastMove(null);
    setWhiteCaptures(0);
    setBlackCaptures(0);
    setDoneSummary(null);
    clearCallout();
  }, [clearCallout]);

  const table = useTableMatch({
    furnitureId: game.furnitureId,
    kind: "chess_table",
    seatCount: 2,
    selfId,
    playerName: game.playerName,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    getLiveSnapshot: () => ({
      board: serializeChessBoard(boardRef.current),
      turn: turnRef.current,
      lastFrom: lastMoveRef.current ? lastMoveRef.current.from : -1,
      lastTo: lastMoveRef.current ? lastMoveRef.current.to : -1,
      whiteCaptures: capturesRef.current.w,
      blackCaptures: capturesRef.current.b,
    }),
    onApplyLiveSnapshot: (snap) => {
      const rawBoard = readStringArray(snap, "board");
      const parsedBoard = rawBoard ? parseChessBoard(rawBoard) : null;
      const snapTurn = readString(snap, "turn") === "b" ? "b" : "w";
      const lastFrom = readNumber(snap, "lastFrom") ?? -1;
      const lastTo = readNumber(snap, "lastTo") ?? -1;
      const wc = readNumber(snap, "whiteCaptures") ?? 0;
      const bc = readNumber(snap, "blackCaptures") ?? 0;
      if (parsedBoard) {
        boardRef.current = parsedBoard;
        setBoard(parsedBoard);
      }
      turnRef.current = snapTurn;
      setTurn(snapTurn);
      const lm = lastFrom >= 0 && lastTo >= 0 ? { from: Math.trunc(lastFrom), to: Math.trunc(lastTo) } : null;
      lastMoveRef.current = lm;
      setLastMove(lm);
      capturesRef.current = { w: Math.trunc(wc), b: Math.trunc(bc) };
      setWhiteCaptures(Math.trunc(wc));
      setBlackCaptures(Math.trunc(bc));
      finishedRef.current = false;
      setSelectedSq(null);
      setDoneSummary(null);
    },
    onMatchStart: () => {
      resetBoard();
    },
    onReturnToLobby: () => {
      resetBoard();
    },
  });

  const myColor: ChessColor | null =
    table.mySeatIndex === 0 ? "w" : table.mySeatIndex === 1 ? "b" : null;
  const whiteName = table.slots[0]?.kind !== "empty" ? table.slots[0]!.name : "White";
  const blackName = table.slots[1]?.kind !== "empty" ? table.slots[1]!.name : "Black";
  const slotsRef = useRef(table.slots);
  slotsRef.current = table.slots;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;
  const isSpectatorRef = useRef(table.isSpectator);
  isSpectatorRef.current = table.isSpectator;
  const matchIdRef = useRef(table.matchId);
  matchIdRef.current = table.matchId;

  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
      }
    };
  }, []);

  const concludeMatch = useCallback(
    (winnerColor: ChessColor | null, summary: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDoneSummary(summary);
      table.markEnded();

      const mine = myColorRef.current;
      if (isSpectatorRef.current || mine === null) {
        soundEngine.playSlotWin();
        return;
      }

      const myCaps = mine === "w" ? capturesRef.current.w : capturesRef.current.b;
      const rivalCaps = mine === "w" ? capturesRef.current.b : capturesRef.current.w;
      const won = winnerColor === null ? myCaps >= rivalCaps : winnerColor === mine;
      const score = winnerColor === null ? 6 + myCaps : won ? 15 + myCaps * 2 : Math.max(2, myCaps);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, score, won, summary);
    },
    [game.furnitureId, onFinish, soundEngine, table.markEnded],
  );

  const commitMove = useCallback(
    (from: number, to: number, broadcast: boolean) => {
      if (finishedRef.current) return;
      const currentBoard = boardRef.current;
      const movingPiece = currentBoard[from];
      if (!movingPiece) return;

      const applied = applyChessMove(currentBoard, from, to);
      const nextTurn = oppositeColor(movingPiece.color);
      boardRef.current = applied.board;
      turnRef.current = nextTurn;
      lastMoveRef.current = { from, to };
      setBoard(applied.board);
      setTurn(nextTurn);
      setSelectedSq(null);
      setLastMove({ from, to });
      soundEngine.playChessMove();

      if (applied.captured) {
        if (movingPiece.color === "w") {
          capturesRef.current.w += 1;
          setWhiteCaptures(capturesRef.current.w);
        } else {
          capturesRef.current.b += 1;
          setBlackCaptures(capturesRef.current.b);
        }
      }

      if (broadcast) {
        onSendMatchEvent?.(game.furnitureId, "chess_table", {
          type: "chess_move",
          senderId: table.myId,
          matchId: matchIdRef.current,
          from,
          to,
        });
      }

      const mine = myColorRef.current;
      const colFrac = ((to % CHESS_SIZE) + 0.5) / CHESS_SIZE;
      const displayX = mine === "b" ? 1 - colFrac : colFrac;
      const wLabel = slotsRef.current[0]?.name || "White";
      const bLabel = slotsRef.current[1]?.name || "Black";
      const moverName = movingPiece.color === "w" ? wLabel : bLabel;
      const victimName = movingPiece.color === "w" ? bLabel : wLabel;

      if (applied.captured && applied.captured.type === "K") {
        concludeMatch(movingPiece.color, `${moverName} wins`);
        return;
      }

      const nextLegal = generateLegalMoves(applied.board, nextTurn);
      const nextInCheck = isKingInCheck(applied.board, nextTurn);

      if (nextLegal.length === 0) {
        if (nextInCheck) {
          pushCallout("Checkmate!", mine === null || movingPiece.color === mine ? "perfect" : "miss", displayX);
          concludeMatch(movingPiece.color, `${moverName} checkmates ${victimName}`);
          return;
        }
        concludeMatch(null, `Stalemate · ${wLabel} vs ${bLabel}`);
        return;
      }

      const isGoodForMe = mine === null || movingPiece.color === mine;
      if (applied.promoted) {
        pushCallout("Queen!", "perfect", displayX);
      } else if (nextInCheck) {
        pushCallout("Check!", isGoodForMe ? "perfect" : "miss", displayX);
      } else if (applied.captured) {
        pushCallout("Capture", isGoodForMe ? "good" : "miss", displayX);
      }
    },
    [concludeMatch, game.furnitureId, onSendMatchEvent, pushCallout, soundEngine, table.myId],
  );

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "chess_table") continue;
      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === table.myId || (selfId && ev.actorId === selfId)) continue;
      if (readString(ev.payload, "type") !== "chess_move") continue;
      const evMatchId = readNumber(ev.payload, "matchId");
      if (evMatchId !== null && Math.trunc(evMatchId) !== matchIdRef.current) continue;
      const from = readNumber(ev.payload, "from");
      const to = readNumber(ev.payload, "to");
      if (from === null || to === null) continue;
      const fi = Math.trunc(from);
      const ti = Math.trunc(to);
      if (fi < 0 || fi >= 36 || ti < 0 || ti >= 36) continue;
      const piece = boardRef.current[fi];
      if (!piece || piece.color !== turnRef.current) continue;
      commitMove(fi, ti, false);
    }
  }, [commitMove, game.furnitureId, matchEvents, selfId, table.myId]);

  useEffect(() => {
    if (table.phase !== "playing" || !table.isMatchHost || finishedRef.current) return;
    const activeSlot = turn === "w" ? table.slots[0] : table.slots[1];
    if (!activeSlot || activeSlot.kind !== "bot") return;
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
    }
    const botColor = turn;
    const thinkDelay = Math.round(360 + Math.random() * 280);
    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      if (finishedRef.current || turnRef.current !== botColor) return;
      const botMove = pickBotChessMove(boardRef.current, botColor);
      if (botMove) {
        commitMove(botMove.from, botMove.to, true);
      }
    }, thinkDelay);
    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [commitMove, table.isMatchHost, table.phase, table.slots, turn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const legalMovesForSelected = useMemo(() => {
    if (
      table.phase !== "playing" ||
      table.isSpectator ||
      myColor === null ||
      selectedSq === null ||
      turn !== myColor ||
      doneSummary !== null
    ) {
      return new Set<number>();
    }
    const allLegal = generateLegalMoves(board, myColor);
    const dests = new Set<number>();
    for (const mv of allLegal) {
      if (mv.from === selectedSq) {
        dests.add(mv.to);
      }
    }
    return dests;
  }, [board, doneSummary, myColor, selectedSq, table.isSpectator, table.phase, turn]);

  const checkedKingSq = useMemo(() => {
    if (table.phase === "lobby") return -1;
    return isKingInCheck(board, turn) ? findKingSquare(board, turn) : -1;
  }, [board, table.phase, turn]);

  const handleSquareClick = (sq: number) => {
    if (table.phase !== "playing" || table.isSpectator || myColor === null || doneSummary !== null || turn !== myColor) {
      return;
    }
    soundEngine.unlock();
    if (selectedSq !== null && legalMovesForSelected.has(sq)) {
      commitMove(selectedSq, sq, true);
      return;
    }
    const piece = board[sq];
    if (piece && piece.color === myColor) {
      setSelectedSq(selectedSq === sq ? null : sq);
      return;
    }
    setSelectedSq(null);
  };

  const flipped = myColor === "b";
  const displaySquares = useMemo(() => {
    const indices: number[] = [];
    for (let r = 0; r < CHESS_SIZE; r += 1) {
      for (let c = 0; c < CHESS_SIZE; c += 1) {
        const boardRow = flipped ? CHESS_SIZE - 1 - r : r;
        const boardCol = flipped ? CHESS_SIZE - 1 - c : c;
        indices.push(boardRow * CHESS_SIZE + boardCol);
      }
    }
    return indices;
  }, [flipped]);

  const fileLabels = flipped ? [...CHESS_FILES].reverse() : CHESS_FILES;

  return (
    <GameShell
      label="Chess"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <TableDoneActions
          isSpectator={table.isSpectator}
          onRematch={table.startMatch}
          onLobby={table.returnToLobby}
        />
      }
      onEndGame={table.phase === "playing" && !table.isSpectator ? table.returnToLobby : undefined}
      onClose={onClose}
      hud={
        <>
          <span className={`qte-chess-turn-dot is-white ${table.phase === "playing" && turn === "w" ? "is-active" : ""}`} />
          <span className={`qte-hud-name ${myColor !== "w" ? "is-rival" : ""}`}>{whiteName}</span>
          <span className="qte-hud-score">
            {whiteCaptures} – {blackCaptures}
          </span>
          <span className={`qte-hud-name ${myColor !== "b" ? "is-rival" : ""}`}>{blackName}</span>
          <span className={`qte-chess-turn-dot is-black ${table.phase === "playing" && turn === "b" ? "is-active" : ""}`} />
          {table.isSpectator && <SpectatorHudTag />}
        </>
      }
    >
      <div className="qte-scene qte-chess-scene">
        <div className={`qte-chess-slab qte-chess-board-slab ${impactClass}`}>
          <div className="qte-chess-inlay qte-chess-board-inlay">
            <div className="qte-chess-6x6">
              {displaySquares.map((sq) => {
                const r = Math.floor(sq / CHESS_SIZE);
                const c = sq % CHESS_SIZE;
                const isLight = (r + c) % 2 === 0;
                const piece = board[sq] ?? null;
                const isSelected = selectedSq === sq;
                const isLegalTarget = legalMovesForSelected.has(sq);
                const isLast = table.phase !== "lobby" && lastMove !== null && (lastMove.from === sq || lastMove.to === sq);
                const isChecked = checkedKingSq === sq;
                const canSelect =
                  table.phase === "playing" &&
                  !table.isSpectator &&
                  myColor !== null &&
                  !doneSummary &&
                  turn === myColor &&
                  piece !== null &&
                  piece.color === myColor;

                return (
                  <button
                    key={sq}
                    type="button"
                    className={`qte-chess-cell ${isLight ? "is-light" : "is-dark"} ${
                      isSelected ? "is-selected" : ""
                    } ${isLegalTarget ? "is-legal" : ""} ${
                      isLegalTarget && piece ? "is-capture" : ""
                    } ${isLast ? "is-last-move" : ""} ${isChecked ? "is-check" : ""} ${
                      canSelect || isLegalTarget ? "is-clickable" : ""
                    }`}
                    onClick={() => handleSquareClick(sq)}
                    aria-label={`${CHESS_FILES[c] ?? "a"}${CHESS_SIZE - r}`}
                  >
                    {piece && <ChessPieceSvg piece={piece} />}
                    {isLegalTarget && !piece && <span className="qte-chess-legal-dot" />}
                    {isLegalTarget && piece && <span className="qte-chess-capture-ring" />}
                  </button>
                );
              })}
            </div>
            {table.phase === "lobby" && (
              <TableLobbyOverlay
                slots={table.slots}
                seatLabels={CHESS_SEAT_LABELS}
                myId={table.myId}
                filledCount={table.filledCount}
                onTakeSlot={table.takeSlot}
                onLeaveSlot={table.leaveSlot}
                onToggleReady={table.toggleReady}
                onAddBot={table.addBot}
                onRemoveBot={table.removeBot}
                onStart={table.startMatch}
              />
            )}
          </div>
          <div className="qte-chess-files qte-chess-files-6" aria-hidden="true">
            {fileLabels.map((file) => (
              <span key={file}>{file}</span>
            ))}
          </div>
        </div>
        <div className="qte-floor-shadow qte-chess-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

function PingPongPaddleSvg(props: { readonly tone: "player" | "rival" }) {
  const isPlayer = props.tone === "player";
  const gradId = isPlayer ? "qtePaddleRed" : "qtePaddleNavy";
  return (
    <svg className="qte-pp-paddle-svg" viewBox="0 0 64 84" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor={isPlayer ? "#ef5a4e" : "#4f86c6"} />
          <stop offset="68%" stopColor={isPlayer ? "#be3229" : "#274e82"} />
          <stop offset="100%" stopColor={isPlayer ? "#851d17" : "#162d4f"} />
        </radialGradient>
        <linearGradient id="qtePaddleHandleWood" x1="25" y1="50" x2="39" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e5c79e" />
          <stop offset="52%" stopColor="#c59966" />
          <stop offset="100%" stopColor="#8d6237" />
        </linearGradient>
      </defs>
      <ellipse
        cx="32"
        cy="30"
        rx="24"
        ry="25"
        fill={`url(#${gradId})`}
        stroke="#f5ece3"
        strokeWidth="2.4"
      />
      <path
        d="M24.5 52.5H39.5L37.4 77.6C37.2 79.8 35.4 81.5 33.2 81.5H30.8C28.6 81.5 26.8 79.8 26.6 77.6L24.5 52.5Z"
        fill="url(#qtePaddleHandleWood)"
        stroke="#5d3e1f"
        strokeWidth="1.8"
      />
      <rect x="29.5" y="54" width="5" height="24" rx="2.5" fill="rgba(255,255,255,0.22)" />
    </svg>
  );
}

const PP_TARGET_POINTS = 5;
const PP_PADDLE_HALF = 0.13;
const PP_SEAT_LABELS: readonly string[] = ["Near", "Far"];
const PP_PIPS: readonly number[] = [0, 1, 2, 3, 4];

function PingPongGame(props: MiniGameQTEProps) {
  const {
    game,
    soundEngine,
    selfId,
    matchEvents,
    subscribeRealtimeMatchEvent,
    onSendMatchEvent,
    onFinish,
    onClose,
  } = props;

  const [scores, setScores] = useState<readonly [number, number]>([0, 0]);
  const [trackingActive, setTrackingActive] = useState(false);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();
  const [swingTick, setSwingTick] = useState(0);
  const [farSwingTick, setFarSwingTick] = useState(0);

  const playfieldRef = useRef<HTMLDivElement | null>(null);
  const ballWrapRef = useRef<HTMLDivElement | null>(null);
  const ballInnerRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const nearPaddleRef = useRef<HTMLDivElement | null>(null);
  const farPaddleRef = useRef<HTMLDivElement | null>(null);

  const sizeRef = useRef({ w: 720, h: 248 });
  const keysRef = useRef({ left: false, right: false });
  const trackingRef = useRef(false);
  const finishedRef = useRef(false);
  const hasSpectatorsRef = useRef(false);
  const lastPaddleBroadcastRef = useRef(0);
  const lastPaddleSentXRef = useRef(0.5);
  const lastPaddleVelXRef = useRef(0);
  const lastSpectateBroadcastRef = useRef(0);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const physRef = useRef({
    ballX: 0.5,
    ballY: 0.5,
    vx: 0,
    vy: 0,
    spin: 0,
    speed: 0.78,
    playerX: 0.5,
    rivalX: 0.5,
    remoteNearTargetX: 0.5,
    remoteRivalTargetX: 0.5,
    remoteRivalVx: 0,
    remoteRivalUpdatedAt: 0,
    nearBotReactAt: 0,
    nearBotAimX: 0.5,
    nearBotJitter: 0,
    botReactAt: 0,
    botAimX: 0.5,
    botJitter: 0,
    smashUntil: 0,
    ballCharged: false,
    pauseUntil: 0,
    waitingRemoteSince: 0,
    rallyCount: 0,
    s0: 0,
    s1: 0,
  });

  const initMatchPhysics = useCallback(
    (slots: readonly TableSlot[], mySeat: number | null) => {
      const bothHumans = slots[0]?.kind === "human" && slots[1]?.kind === "human";
      const waitingServe = bothHumans && mySeat === 1;
      finishedRef.current = false;
      hasSpectatorsRef.current = false;
      physRef.current = {
        ballX: 0.5,
        ballY: waitingServe ? 0.1 : 0.2,
        vx: 0.24,
        vy: waitingServe ? 0 : 0.76,
        spin: 0,
        speed: 0.78,
        playerX: 0.5,
        rivalX: 0.5,
        remoteNearTargetX: 0.5,
        remoteRivalTargetX: 0.5,
        remoteRivalVx: 0,
        remoteRivalUpdatedAt: 0,
        nearBotReactAt: 0,
        nearBotAimX: 0.5,
        nearBotJitter: 0,
        botReactAt: 0,
        botAimX: 0.5,
        botJitter: 0,
        smashUntil: 0,
        ballCharged: false,
        pauseUntil: performance.now() + 500,
        waitingRemoteSince: waitingServe ? performance.now() : 0,
        rallyCount: 0,
        s0: 0,
        s1: 0,
      };
      setScores([0, 0]);
      setDoneSummary(null);
      clearCallout();
      const shouldTrack = mySeat !== null;
      trackingRef.current = shouldTrack;
      setTrackingActive(shouldTrack);
    },
    [clearCallout],
  );

  const mySeatRef = useRef<number | null>(null);

  const table = useTableMatch({
    furnitureId: game.furnitureId,
    kind: "ping_pong",
    seatCount: 2,
    selfId,
    playerName: game.playerName,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onSpectatorJoined: () => {
      hasSpectatorsRef.current = true;
    },
    getLiveSnapshot: () => {
      const p = physRef.current;
      const flip = mySeatRef.current === 1;
      return {
        ballX: Number((flip ? 1 - p.ballX : p.ballX).toFixed(3)),
        ballY: Number((flip ? 1 - p.ballY : p.ballY).toFixed(3)),
        vx: Number((flip ? -p.vx : p.vx).toFixed(3)),
        vy: Number((flip ? -p.vy : p.vy).toFixed(3)),
        p0X: Number((flip ? 1 - p.rivalX : p.playerX).toFixed(3)),
        p1X: Number((flip ? 1 - p.playerX : p.rivalX).toFixed(3)),
        s0: p.s0,
        s1: p.s1,
        charged: p.ballCharged,
      };
    },
    onApplyLiveSnapshot: (snap) => {
      const bx = readNumber(snap, "ballX") ?? 0.5;
      const by = readNumber(snap, "ballY") ?? 0.5;
      const vx = readNumber(snap, "vx") ?? 0;
      const vy = readNumber(snap, "vy") ?? 0;
      const p0X = readNumber(snap, "p0X") ?? 0.5;
      const p1X = readNumber(snap, "p1X") ?? 0.5;
      const s0 = Math.trunc(readNumber(snap, "s0") ?? 0);
      const s1 = Math.trunc(readNumber(snap, "s1") ?? 0);
      const charged = readBoolean(snap, "charged") ?? false;
      const p = physRef.current;
      p.ballX = clamp(bx, 0.04, 0.96);
      p.ballY = clamp(by, 0.04, 0.96);
      p.vx = vx;
      p.vy = vy;
      p.playerX = clamp(p0X, 0.06, 0.94);
      p.rivalX = clamp(p1X, 0.06, 0.94);
      p.remoteNearTargetX = p.playerX;
      p.remoteRivalTargetX = p.rivalX;
      p.ballCharged = charged;
      p.s0 = s0;
      p.s1 = s1;
      finishedRef.current = false;
      trackingRef.current = false;
      setTrackingActive(false);
      setScores([s0, s1]);
      setDoneSummary(null);
    },
    onMatchStart: (nextSlots) => {
      const idx = nextSlots.findIndex((s) => s.kind === "human" && s.id === (selfId && selfId.length > 0 ? selfId : `local-${game.playerName}`));
      initMatchPhysics(nextSlots, idx >= 0 ? idx : null);
    },
    onReturnToLobby: () => {
      finishedRef.current = false;
      trackingRef.current = false;
      setTrackingActive(false);
      exitPointerLockSafe();
      setDoneSummary(null);
      clearCallout();
      setScores([0, 0]);
      physRef.current.ballX = 0.5;
      physRef.current.ballY = 0.5;
      physRef.current.playerX = 0.5;
      physRef.current.rivalX = 0.5;
      physRef.current.vx = 0;
      physRef.current.vy = 0;
    },
  });

  const isPvp = table.slots[0]?.kind === "human" && table.slots[1]?.kind === "human";
  const isBotVsBot = table.slots[0]?.kind === "bot" && table.slots[1]?.kind === "bot";
  const mySlot = table.mySeatIndex ?? 0;
  const rivalSlot = mySlot === 0 ? 1 : 0;
  const nearName = table.slots[mySlot]?.kind !== "empty" ? table.slots[mySlot]!.name : "Near";
  const farName = table.slots[rivalSlot]?.kind !== "empty" ? table.slots[rivalSlot]!.name : "Far";
  const canControl = table.phase === "playing" && !table.isSpectator && doneSummary === null;

  mySeatRef.current = table.mySeatIndex;
  const canControlRef = useRef(canControl);
  canControlRef.current = canControl;
  const phaseRef = useRef(table.phase);
  phaseRef.current = table.phase;
  const isSpectatorRef = useRef(table.isSpectator);
  isSpectatorRef.current = table.isSpectator;
  const isHostRef = useRef(table.isMatchHost);
  isHostRef.current = table.isMatchHost;
  const isPvpRef = useRef(isPvp);
  isPvpRef.current = isPvp;
  const isBotVsBotRef = useRef(isBotVsBot);
  isBotVsBotRef.current = isBotVsBot;
  const slotsRef = useRef(table.slots);
  slotsRef.current = table.slots;
  const matchIdRef = useRef(table.matchId);
  matchIdRef.current = table.matchId;

  const conclude = useCallback(
    (s0: number, s1: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      trackingRef.current = false;
      setTrackingActive(false);
      exitPointerLockSafe();
      table.markEnded();

      const winnerSlot = s0 >= s1 ? 0 : 1;
      const winnerName = slotsRef.current[winnerSlot]?.name || (winnerSlot === 0 ? "Near" : "Far");
      const summary = `${winnerName} wins (${Math.max(s0, s1)}–${Math.min(s0, s1)})`;
      setDoneSummary(summary);

      const mine = mySeatRef.current;
      if (isSpectatorRef.current || mine === null) {
        soundEngine.playSlotWin();
        return;
      }

      const myPts = mine === 0 ? s0 : s1;
      const rivalPts = mine === 0 ? s1 : s0;
      const won = myPts > rivalPts;
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, myPts, won, summary);
    },
    [game.furnitureId, onFinish, soundEngine, table.markEnded],
  );

  const resetServe = useCallback((serveToNear: boolean) => {
    const p = physRef.current;
    p.ballX = 0.5;
    p.ballY = serveToNear ? 0.16 : 0.84;
    p.speed = 0.78;
    p.spin = 0;
    p.ballCharged = false;
    p.vx = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.2);
    p.vy = serveToNear ? 0.74 : -0.74;
    p.rallyCount = 0;
    p.botReactAt = 0;
    p.botAimX = 0.5;
    p.botJitter = 0;
    p.nearBotReactAt = 0;
    p.nearBotAimX = 0.5;
    p.nearBotJitter = 0;
    p.waitingRemoteSince = 0;
    p.pauseUntil = performance.now() + 620;
  }, []);

  const assignBotReaction = useCallback((now: number, isSmash: boolean, isNearBot = false) => {
    const p = physRef.current;
    const delayMs = 122 + Math.random() * 44 + (isSmash ? 24 : 0);
    const speedStress = Math.max(0, p.speed - 0.78) * 0.14;
    const smashStress = isSmash ? 0.105 : 0.022;
    const fatigueStress = Math.min(0.11, p.rallyCount * 0.0085);
    const mag = speedStress + smashStress + fatigueStress;
    const sign = Math.random() < 0.5 ? -1 : 1;
    const extraMisread = isSmash && Math.abs(p.vx) > 0.72 && Math.random() < 0.34 ? 0.09 : 0;
    const jitter = sign * (mag * (0.55 + Math.random() * 0.75) + extraMisread);
    if (isNearBot) {
      p.nearBotReactAt = now + delayMs;
      p.nearBotJitter = jitter;
    } else {
      p.botReactAt = now + delayMs;
      p.botJitter = jitter;
    }
  }, []);

  const applyPoint = useCallback(
    (scorerSlot: number, broadcast: boolean) => {
      if (finishedRef.current) return;
      const p = physRef.current;
      if (scorerSlot === 0) {
        p.s0 += 1;
      } else {
        p.s1 += 1;
      }
      setScores([p.s0, p.s1]);

      const scorerName = slotsRef.current[scorerSlot]?.name || "Player";
      const mine = mySeatRef.current;
      const iScored = mine !== null && scorerSlot === mine;
      if (iScored || mine === null) {
        soundEngine.playQteHit((scorerSlot === 0 ? p.s0 : p.s1) + 2);
        pushCallout(`${scorerName} +1`, "perfect", p.ballX);
      } else {
        soundEngine.playQteMiss();
        pushCallout(`${scorerName} +1`, "miss", p.ballX);
      }

      if (broadcast) {
        onSendMatchEvent?.(game.furnitureId, "ping_pong", {
          type: "pp_point",
          senderId: table.myId,
          matchId: matchIdRef.current,
          scorerSlot,
        });
      }

      if (p.s0 >= PP_TARGET_POINTS || p.s1 >= PP_TARGET_POINTS) {
        conclude(p.s0, p.s1);
        return;
      }

      if (isSpectatorRef.current && !isHostRef.current) return;

      const nextServerSlot = (p.s0 + p.s1) % 2;
      if (isPvpRef.current) {
        if (nextServerSlot === mine) {
          resetServe(true);
        } else {
          p.ballX = 0.5;
          p.ballY = 0.1;
          p.vx = 0;
          p.vy = 0;
          p.spin = 0;
          p.ballCharged = false;
          p.waitingRemoteSince = performance.now();
          p.pauseUntil = performance.now() + 550;
        }
      } else {
        resetServe(true);
      }
    },
    [conclude, game.furnitureId, onSendMatchEvent, pushCallout, resetServe, soundEngine, table.myId],
  );

  const triggerSmash = useCallback(() => {
    if (!canControlRef.current || finishedRef.current) return;
    soundEngine.unlock();
    const now = performance.now();
    const p = physRef.current;
    p.smashUntil = now + 220;
    setSwingTick((n) => n + 1);

    if (
      p.waitingRemoteSince === 0 &&
      now >= p.pauseUntil &&
      p.vy > 0 &&
      p.ballY >= 0.72 &&
      p.ballY <= 1.03 &&
      Math.abs(p.ballX - p.playerX) <= PP_PADDLE_HALF + 0.065
    ) {
      const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
      p.rallyCount += 1;
      p.speed = Math.min(1.56, p.speed + 0.15);
      p.vx = clamp(offset * 1.18 + (Math.random() - 0.5) * 0.08, -1.32, 1.32);
      p.spin = clamp(offset * 0.65, -0.7, 0.7);
      p.ballCharged = true;
      p.vy = -p.speed;
      p.ballY = Math.min(p.ballY, 0.9);
      assignBotReaction(now, true, false);
      soundEngine.playPingPongRally();
      pushCallout("Smash!", "perfect", p.ballX);
      if (isPvpRef.current) {
        onSendMatchEvent?.(game.furnitureId, "ping_pong", {
          type: "pp_return",
          senderId: table.myId,
          matchId: matchIdRef.current,
          x: p.ballX,
          vx: p.vx,
          spin: p.spin,
          speed: p.speed,
          isSmash: true,
        });
      }
    }
  }, [assignBotReaction, game.furnitureId, onSendMatchEvent, pushCallout, soundEngine, table.myId]);

  useEffect(() => {
    if (!subscribeRealtimeMatchEvent) return;
    return subscribeRealtimeMatchEvent((ev) => {
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "ping_pong") return;
      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === table.myId || (selfId && ev.actorId === selfId)) return;
      const evMatchId = readNumber(ev.payload, "matchId");
      if (evMatchId !== null && Math.trunc(evMatchId) !== matchIdRef.current) return;
      const type = readString(ev.payload, "type");
      if (type === "pp_paddle" && !isSpectatorRef.current) {
        const rx = readNumber(ev.payload, "x");
        const rvx = readNumber(ev.payload, "vx") ?? 0;
        if (rx !== null) {
          physRef.current.remoteRivalTargetX = clamp(1 - rx, 0.06, 0.94);
          physRef.current.remoteRivalVx = clamp(-rvx, -3, 3);
          physRef.current.remoteRivalUpdatedAt = performance.now();
        }
      } else if (type === "pp_spectate" && isSpectatorRef.current && !isHostRef.current) {
        const bx = readNumber(ev.payload, "ballX");
        const by = readNumber(ev.payload, "ballY");
        const vx = readNumber(ev.payload, "vx");
        const vy = readNumber(ev.payload, "vy");
        const p0X = readNumber(ev.payload, "p0X");
        const p1X = readNumber(ev.payload, "p1X");
        const s0 = readNumber(ev.payload, "s0");
        const s1 = readNumber(ev.payload, "s1");
        const charged = readBoolean(ev.payload, "charged") ?? false;
        const p = physRef.current;
        if (bx !== null) p.ballX = clamp(bx, 0.04, 0.96);
        if (by !== null) p.ballY = clamp(by, 0.04, 0.96);
        if (vx !== null) p.vx = vx;
        if (vy !== null) p.vy = vy;
        if (p0X !== null) p.remoteNearTargetX = clamp(p0X, 0.06, 0.94);
        if (p1X !== null) p.remoteRivalTargetX = clamp(p1X, 0.06, 0.94);
        p.ballCharged = charged;
        if (s0 !== null && s1 !== null) {
          const ns0 = Math.trunc(s0);
          const ns1 = Math.trunc(s1);
          if (ns0 !== p.s0 || ns1 !== p.s1) {
            p.s0 = ns0;
            p.s1 = ns1;
            setScores([ns0, ns1]);
          }
        }
      }
    });
  }, [game.furnitureId, selfId, subscribeRealtimeMatchEvent, table.myId]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "ping_pong") continue;
      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === table.myId || (selfId && ev.actorId === selfId)) continue;
      const evMatchId = readNumber(ev.payload, "matchId");
      if (evMatchId !== null && Math.trunc(evMatchId) !== matchIdRef.current) continue;

      const type = readString(ev.payload, "type");
      if (type === "pp_paddle" && !isSpectatorRef.current) {
        const rx = readNumber(ev.payload, "x");
        const rvx = readNumber(ev.payload, "vx") ?? 0;
        if (rx !== null) {
          physRef.current.remoteRivalTargetX = clamp(1 - rx, 0.06, 0.94);
          physRef.current.remoteRivalVx = clamp(-rvx, -3, 3);
          physRef.current.remoteRivalUpdatedAt = performance.now();
        }
      } else if (type === "pp_return" && !isSpectatorRef.current) {
        const x = readNumber(ev.payload, "x");
        const vx = readNumber(ev.payload, "vx");
        const speed = readNumber(ev.payload, "speed");
        const spin = readNumber(ev.payload, "spin") ?? 0;
        const isSmash = readBoolean(ev.payload, "isSmash") ?? false;
        if (x === null || vx === null || speed === null) continue;
        const p = physRef.current;
        const latencySec = clamp((Date.now() - ev.timestamp) / 1000, 0, 0.14);
        const startX = clamp(1 - x, 0.06, 0.94);
        const normVx = clamp(-vx, -1.35, 1.35);
        const normSpeed = clamp(speed, 0.72, 1.58);
        let predX = startX + normVx * latencySec;
        let predVx = normVx;
        if (predX < 0.04) {
          predX = 0.08 - predX;
          predVx = Math.abs(predVx);
        } else if (predX > 0.96) {
          predX = 1.92 - predX;
          predVx = -Math.abs(predVx);
        }
        p.ballX = clamp(predX, 0.04, 0.96);
        p.ballY = clamp(0.095 + normSpeed * latencySec, 0.095, 0.34);
        p.remoteRivalTargetX = startX;
        p.vx = predVx;
        p.spin = clamp(-spin, -0.7, 0.7);
        p.speed = normSpeed;
        p.vy = normSpeed;
        p.ballCharged = isSmash;
        p.waitingRemoteSince = 0;
        p.pauseUntil = 0;
        soundEngine.playPingPongRally();
      } else if (type === "pp_point") {
        const scorerSlot = readNumber(ev.payload, "scorerSlot");
        if (scorerSlot !== null) {
          applyPoint(Math.trunc(scorerSlot), false);
        }
      }
    }
  }, [applyPoint, game.furnitureId, matchEvents, selfId, soundEngine, table.myId]);

  useEffect(() => {
    if (!canControl) {
      exitPointerLockSafe();
    }
  }, [canControl]);

  useEffect(() => {
    const updatePaddleFromClientX = (clientX: number) => {
      const el = playfieldRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const normX = (clientX - rect.left) / rect.width;
      physRef.current.playerX = clamp(normX, 0.06, 0.94);
    };

    const onWindowPointerMove = (e: globalThis.PointerEvent) => {
      if (!canControlRef.current || !trackingRef.current) return;
      if (document.pointerLockElement) {
        const el = playfieldRef.current;
        const width = Math.max(420, el?.getBoundingClientRect().width ?? 640);
        physRef.current.playerX = clamp(physRef.current.playerX + e.movementX / width, 0.06, 0.94);
      } else {
        updatePaddleFromClientX(e.clientX);
      }
    };

    const swallowWhileCaptured = (e: Event) => {
      if (!canControlRef.current || !trackingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onWindowPointerDown = (e: globalThis.PointerEvent) => {
      if (!canControlRef.current) return;
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        if (trackingRef.current) {
          trackingRef.current = false;
          setTrackingActive(false);
          exitPointerLockSafe();
        }
        return;
      }
      if (trackingRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (e.button === 0) {
          requestPointerLockSafe(playfieldRef.current);
          if (!document.pointerLockElement) {
            updatePaddleFromClientX(e.clientX);
          }
          triggerSmash();
        }
        return;
      }
      const target = e.target;
      if (target instanceof Element && target.closest("button, a, input, textarea")) {
        return;
      }
      if (e.button === 0 && target instanceof Element && target.closest(".qte-pp-scene")) {
        e.preventDefault();
        e.stopPropagation();
        trackingRef.current = true;
        setTrackingActive(true);
        updatePaddleFromClientX(e.clientX);
        requestPointerLockSafe(playfieldRef.current);
        triggerSmash();
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (!canControlRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
        exitPointerLockSafe();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        exitPointerLockSafe();
        onClose();
        return;
      }
      if (!canControlRef.current) return;
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = true;
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = true;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        triggerSmash();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = false;
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = false;
      }
    };

    let wasPointerLocked = false;
    const onPointerLockChange = () => {
      const locked = Boolean(document.pointerLockElement);
      if (wasPointerLocked && !locked && trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
      }
      wasPointerLocked = locked;
    };

    window.addEventListener("pointermove", onWindowPointerMove, true);
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("mousedown", swallowWhileCaptured, true);
    window.addEventListener("mouseup", swallowWhileCaptured, true);
    window.addEventListener("click", swallowWhileCaptured, true);
    window.addEventListener("dblclick", swallowWhileCaptured, true);
    window.addEventListener("dragstart", swallowWhileCaptured, true);
    window.addEventListener("selectstart", swallowWhileCaptured, true);
    window.addEventListener("wheel", swallowWhileCaptured, { capture: true, passive: false });
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      exitPointerLockSafe();
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("pointermove", onWindowPointerMove, true);
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("mousedown", swallowWhileCaptured, true);
      window.removeEventListener("mouseup", swallowWhileCaptured, true);
      window.removeEventListener("click", swallowWhileCaptured, true);
      window.removeEventListener("dblclick", swallowWhileCaptured, true);
      window.removeEventListener("dragstart", swallowWhileCaptured, true);
      window.removeEventListener("selectstart", swallowWhileCaptured, true);
      window.removeEventListener("wheel", swallowWhileCaptured, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [onClose, triggerSmash]);

  useEffect(() => {
    const el = playfieldRef.current;
    if (el) {
      sizeRef.current = { w: el.clientWidth, h: el.clientHeight };
    }
    const observer =
      el && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              sizeRef.current = {
                w: entry.contentRect.width,
                h: entry.contentRect.height,
              };
            }
          })
        : null;
    if (observer && el) observer.observe(el);

    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const p = physRef.current;

      if (phaseRef.current === "playing" && !finishedRef.current) {
        const spectatorOnly = isSpectatorRef.current && !isHostRef.current;

        if (spectatorOnly) {
          p.ballX = clamp(p.ballX + p.vx * dt, 0.04, 0.96);
          p.ballY = clamp(p.ballY + p.vy * dt, 0.04, 0.96);
          p.playerX += (p.remoteNearTargetX - p.playerX) * Math.min(1, dt * 14);
          p.rivalX += (p.remoteRivalTargetX - p.rivalX) * Math.min(1, dt * 14);
        } else {
          const botNear = isBotVsBotRef.current;
          const pvp = isPvpRef.current;
          const activeMySlot = mySeatRef.current ?? 0;
          const activeRivalSlot = activeMySlot === 0 ? 1 : 0;

          if (!botNear) {
            const moveDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
            if (moveDir !== 0) {
              p.playerX = clamp(p.playerX + moveDir * 1.18 * dt, 0.06, 0.94);
            }
          }

          if (pvp && now - lastPaddleBroadcastRef.current >= 33) {
            const deltaX = p.playerX - lastPaddleSentXRef.current;
            const elapsedSec = Math.max(0.016, (now - lastPaddleBroadcastRef.current) / 1000);
            const curVx = deltaX / elapsedSec;
            if (Math.abs(deltaX) >= 0.003 || Math.abs(lastPaddleVelXRef.current) > 0.02) {
              lastPaddleBroadcastRef.current = now;
              lastPaddleSentXRef.current = p.playerX;
              lastPaddleVelXRef.current = Math.abs(deltaX) >= 0.003 ? curVx : 0;
              onSendMatchEvent?.(game.furnitureId, "ping_pong", {
                type: "pp_paddle",
                senderId: table.myId,
                matchId: matchIdRef.current,
                x: Number(p.playerX.toFixed(3)),
                vx: Number(clamp(lastPaddleVelXRef.current, -3, 3).toFixed(2)),
              });
            }
          }

          const smoothRivalTrack = (stepDt: number) => {
            const sinceUpdateSec = clamp((now - p.remoteRivalUpdatedAt) / 1000, 0, 0.09);
            const predictedX = clamp(p.remoteRivalTargetX + p.remoteRivalVx * sinceUpdateSec, 0.06, 0.94);
            const blend = 1 - Math.exp(-26 * stepDt);
            p.rivalX += (predictedX - p.rivalX) * blend;
          };

          if (p.waitingRemoteSince > 0) {
            smoothRivalTrack(dt);
            if (now - p.waitingRemoteSince > 2400) {
              p.waitingRemoteSince = 0;
              p.ballY = 0.09;
              p.vx = (Math.random() - 0.5) * 0.68;
              p.vy = Math.max(0.8, p.speed);
              p.spin = 0;
              soundEngine.playPingPongRally();
            }
          } else if (now >= p.pauseUntil) {
            const subSteps = Math.max(1, Math.min(8, Math.ceil(dt / (1 / 180))));
            const subDt = dt / subSteps;
            for (let stepIdx = 0; stepIdx < subSteps; stepIdx += 1) {
              if (finishedRef.current || p.waitingRemoteSince > 0 || now < p.pauseUntil) break;
              p.vx = clamp(p.vx + p.spin * subDt * 0.65, -1.42, 1.42);
              p.ballX += p.vx * subDt;
              p.ballY += p.vy * subDt;

              if (p.ballX <= 0.04) {
                p.ballX = 0.04;
                p.vx = Math.abs(p.vx);
                p.spin *= -0.5;
                if (!pvp && p.vy < 0) assignBotReaction(now, p.ballCharged, false);
                if (botNear && p.vy > 0) assignBotReaction(now, p.ballCharged, true);
              } else if (p.ballX >= 0.96) {
                p.ballX = 0.96;
                p.vx = -Math.abs(p.vx);
                p.spin *= -0.5;
                if (!pvp && p.vy < 0) assignBotReaction(now, p.ballCharged, false);
                if (botNear && p.vy > 0) assignBotReaction(now, p.ballCharged, true);
              }

              if (botNear) {
                if (p.vy > 0) {
                  if (now >= p.nearBotReactAt) {
                    p.nearBotAimX = clamp(p.ballX + p.nearBotJitter, 0.09, 0.91);
                  }
                } else {
                  p.nearBotAimX = 0.5 + p.nearBotJitter * 0.25;
                }
                const fatigue = Math.min(0.18, p.rallyCount * 0.015);
                const botMaxSpeed = clamp(0.55 - fatigue, 0.34, 0.56);
                const eff = now < p.nearBotReactAt && p.vy > 0 ? botMaxSpeed * 0.2 : botMaxSpeed;
                p.playerX = clamp(p.playerX + clamp(p.nearBotAimX - p.playerX, -eff * subDt, eff * subDt), 0.1, 0.9);
              }

              if (!pvp) {
                if (p.vy < 0) {
                  if (now >= p.botReactAt) {
                    p.botAimX = clamp(p.ballX + p.botJitter, 0.09, 0.91);
                  }
                } else {
                  p.botAimX = 0.5 + p.botJitter * 0.25;
                }
                const fatigue = Math.min(0.18, p.rallyCount * 0.015);
                const botMaxSpeed = clamp(0.55 - fatigue, 0.34, 0.56);
                const eff = now < p.botReactAt && p.vy < 0 ? botMaxSpeed * 0.2 : botMaxSpeed;
                p.rivalX = clamp(p.rivalX + clamp(p.botAimX - p.rivalX, -eff * subDt, eff * subDt), 0.1, 0.9);
              } else {
                smoothRivalTrack(subDt);
              }

              if (p.vy > 0 && p.ballY >= 0.91 && p.ballY <= 1.03) {
                const dist = Math.abs(p.ballX - p.playerX);
                if (dist <= PP_PADDLE_HALF) {
                  const isSmash = !botNear && now <= p.smashUntil;
                  const offset = clamp((p.ballX - p.playerX) / PP_PADDLE_HALF, -1, 1);
                  p.rallyCount += 1;
                  p.speed = Math.min(1.54, p.speed + (isSmash ? 0.14 : 0.065));
                  p.vx = clamp(offset * (isSmash ? 1.18 : 0.92), -1.32, 1.32);
                  p.spin = isSmash ? clamp(offset * 0.65, -0.7, 0.7) : offset * 0.16;
                  p.ballCharged = isSmash;
                  p.vy = -p.speed;
                  p.ballY = 0.9;
                  assignBotReaction(now, isSmash, false);
                  soundEngine.playPingPongRally();
                  if (!botNear && isSmash) {
                    pushCallout("Smash!", "perfect", p.ballX);
                  }
                  if (pvp) {
                    onSendMatchEvent?.(game.furnitureId, "ping_pong", {
                      type: "pp_return",
                      senderId: table.myId,
                      matchId: matchIdRef.current,
                      x: p.ballX,
                      vx: p.vx,
                      spin: p.spin,
                      speed: p.speed,
                      isSmash,
                    });
                  }
                }
              }

              if (p.vy > 0 && p.ballY > 1.05) {
                applyPoint(activeRivalSlot, true);
                break;
              } else if (p.vy < 0 && p.ballY <= 0.09) {
                if (pvp) {
                  if (Math.abs(p.ballX - p.rivalX) <= PP_PADDLE_HALF + 0.08) {
                    const predOffset = clamp((p.ballX - p.rivalX) / PP_PADDLE_HALF, -1, 1);
                    p.ballY = 0.095;
                    p.vx = clamp(predOffset * 0.85, -1.25, 1.25);
                    p.vy = p.speed;
                    soundEngine.playPingPongRally();
                  } else if (p.ballY <= 0.02) {
                    p.ballY = 0.02;
                    p.vx *= 0.25;
                    p.vy = 0;
                    p.waitingRemoteSince = now;
                  }
                } else if (p.ballY >= 0.015) {
                  const botDist = Math.abs(p.ballX - p.rivalX);
                  if (botDist <= PP_PADDLE_HALF) {
                    const offset = clamp((p.ballX - p.rivalX) / PP_PADDLE_HALF, -1, 1);
                    p.rallyCount += 1;
                    p.speed = Math.min(1.38, p.speed + 0.05);
                    p.vx = clamp(offset * 0.84 + (Math.random() - 0.5) * 0.28, -1.08, 1.08);
                    p.spin = 0;
                    p.ballCharged = false;
                    p.vy = p.speed;
                    p.ballY = 0.095;
                    if (botNear) assignBotReaction(now, false, true);
                    soundEngine.playPingPongRally();
                  }
                } else if (p.ballY < -0.025) {
                  applyPoint(activeMySlot, true);
                  break;
                }
              }
            }
          }

          if (isHostRef.current && hasSpectatorsRef.current && now - lastSpectateBroadcastRef.current >= 75) {
            lastSpectateBroadcastRef.current = now;
            const flip = mySeatRef.current === 1;
            onSendMatchEvent?.(game.furnitureId, "ping_pong", {
              type: "pp_spectate",
              senderId: table.myId,
              matchId: matchIdRef.current,
              ballX: Number((flip ? 1 - p.ballX : p.ballX).toFixed(3)),
              ballY: Number((flip ? 1 - p.ballY : p.ballY).toFixed(3)),
              vx: Number((flip ? -p.vx : p.vx).toFixed(3)),
              vy: Number((flip ? -p.vy : p.vy).toFixed(3)),
              p0X: Number((flip ? 1 - p.rivalX : p.playerX).toFixed(3)),
              p1X: Number((flip ? 1 - p.playerX : p.rivalX).toFixed(3)),
              s0: p.s0,
              s1: p.s1,
              charged: p.ballCharged,
            });
          }
        }
      }

      if (sizeRef.current.w <= 0 && playfieldRef.current) {
        sizeRef.current = {
          w: playfieldRef.current.clientWidth,
          h: playfieldRef.current.clientHeight,
        };
      }

      const { w, h } = sizeRef.current;
      const bx = p.ballX * w;
      const by = p.ballY * h;
      const bounceArc = Math.abs(Math.sin(((p.ballY - 0.25) / 0.5) * Math.PI));
      const arcZ = 10 + bounceArc * 52;
      const depthScale = 0.78 + p.ballY * 0.34;

      if (ballWrapRef.current) {
        ballWrapRef.current.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
      }
      if (ballInnerRef.current) {
        ballInnerRef.current.style.transform = `translate3d(0, 0, ${arcZ.toFixed(1)}px) rotateX(-28deg) scale(${(
          depthScale *
          (0.92 + bounceArc * 0.2)
        ).toFixed(3)})`;
        ballInnerRef.current.classList.toggle("is-charged", p.ballCharged);
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `translate3d(${(bounceArc * 8).toFixed(1)}px, ${(
          bounceArc * 8
        ).toFixed(1)}px, 1px) scale(${(depthScale * (1.12 - bounceArc * 0.42)).toFixed(3)})`;
        shadowRef.current.style.opacity = (0.58 - bounceArc * 0.32).toFixed(3);
      }
      if (nearPaddleRef.current) {
        const px = p.playerX * w;
        const tilt = (p.playerX - 0.5) * 20;
        nearPaddleRef.current.style.transform = `translate3d(${px.toFixed(1)}px, 0, 26px) rotateX(-28deg) rotateZ(${tilt.toFixed(1)}deg)`;
      }
      if (farPaddleRef.current) {
        const rx = p.rivalX * w;
        const tilt = (p.rivalX - 0.5) * 14;
        farPaddleRef.current.style.transform = `translate3d(${rx.toFixed(1)}px, 0, 14px) rotateX(-28deg) rotateZ(${tilt.toFixed(1)}deg) scale(0.76)`;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [applyPoint, assignBotReaction, game.furnitureId, onSendMatchEvent, pushCallout, soundEngine, table.myId]);

  const nearScore = mySlot === 0 ? scores[0] : scores[1];
  const farScore = mySlot === 0 ? scores[1] : scores[0];

  return (
    <GameShell
      label="Ping Pong"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <TableDoneActions
          isSpectator={table.isSpectator}
          onRematch={table.startMatch}
          onLobby={table.returnToLobby}
        />
      }
      onEndGame={table.phase === "playing" && !table.isSpectator ? table.returnToLobby : undefined}
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-name">{nearName}</span>
          <span className="qte-pips" aria-hidden="true">
            {PP_PIPS.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < nearScore ? "is-player" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-score">
            {nearScore} – {farScore}
          </span>
          <span className="qte-pips" aria-hidden="true">
            {PP_PIPS.map((pip) => (
              <span key={pip} className={`qte-pip ${pip < farScore ? "is-rival" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-name is-rival">{farName}</span>
          {canControl && (
            <span className="qte-hud-pill is-capture">
              {trackingActive ? "RMB to free cursor" : "Click table to capture"}
            </span>
          )}
          {table.isSpectator && <SpectatorHudTag />}
        </>
      }
    >
      {canControl && trackingActive && (
        <div className="qte-capture-shield" aria-hidden="true" />
      )}
      <div className={`qte-scene qte-pp-scene ${canControl && trackingActive ? "is-tracking" : ""}`}>
        <div className={`qte-pp-table qte-pp-rally-table ${impactClass}`}>
          <div className="qte-pp-deck-clip" aria-hidden="true">
            <div className="qte-pp-sheen" />
            <div className="qte-pp-border" />
            <div className="qte-pp-centerline-v" />
            <div className="qte-pp-net-shadow-h" />
          </div>
          <div className="qte-pp-playfield" ref={playfieldRef}>
            <div className="qte-pp-net-assembly-h" aria-hidden="true">
              <span className="qte-pp-post-h is-left" />
              <div className="qte-pp-net-wall-h">
                <span className="qte-pp-net-tape-h" />
              </div>
              <span className="qte-pp-post-h is-right" />
            </div>
            <div className="qte-pp-far-paddle" ref={farPaddleRef} aria-hidden="true">
              <div
                key={`fsw-${farSwingTick}`}
                className={`qte-pp-paddle-body ${farSwingTick > 0 ? "is-swinging" : ""}`}
              >
                <PingPongPaddleSvg tone="rival" />
              </div>
            </div>
            <div className="qte-pp-ball-wrap" ref={ballWrapRef}>
              <div className="qte-pp-shadow-2d" ref={shadowRef} />
              <div className="qte-pp-ball-2d" ref={ballInnerRef} />
            </div>
            <div className="qte-pp-near-paddle" ref={nearPaddleRef} aria-hidden="true">
              <div
                key={`sw-${swingTick}`}
                className={`qte-pp-paddle-body ${swingTick > 0 ? "is-swinging" : ""}`}
              >
                <PingPongPaddleSvg tone="player" />
              </div>
            </div>
          </div>
          {table.phase === "lobby" && (
            <TableLobbyOverlay
              slots={table.slots}
              seatLabels={PP_SEAT_LABELS}
              myId={table.myId}
              filledCount={table.filledCount}
              onTakeSlot={table.takeSlot}
              onLeaveSlot={table.leaveSlot}
              onToggleReady={table.toggleReady}
              onAddBot={table.addBot}
              onRemoveBot={table.removeBot}
              onStart={table.startMatch}
            />
          )}
        </div>
        <div className="qte-floor-shadow qte-pp-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

interface SynthNote {
  readonly id: number;
  readonly lane: number;
  y: number;
  hit: boolean;
  missed: boolean;
}

interface SynthSpark {
  readonly lane: number;
  readonly color: string;
  age: number;
}

const SYNTH_LANES: ReadonlyArray<{
  readonly key: string;
  readonly code: string;
  readonly color: string;
  readonly glow: string;
}> = [
  { key: "A", code: "KeyA", color: "#f6c96c", glow: "rgba(246, 201, 108, 0.55)" },
  { key: "S", code: "KeyS", color: "#5eead4", glow: "rgba(94, 234, 212, 0.55)" },
  { key: "D", code: "KeyD", color: "#fb7185", glow: "rgba(251, 113, 133, 0.55)" },
  { key: "F", code: "KeyF", color: "#a78bfa", glow: "rgba(167, 139, 250, 0.55)" },
];

const SYNTH_KNOB_ANGLES: readonly number[] = [-38, 18, -14, 46];
const SYNTH_PATTERNS: ReadonlyArray<readonly number[]> = [
  [0, 1, 2, 3, 2, 1, 0, 2],
  [0, 2, 1, 3, 0, 3, 2, 1],
  [3, 2, 1, 0, 1, 2, 3, 1],
  [0, 1, 0, 2, 1, 3, 2, 3],
];
const SYNTH_STRIKE_Y = 0.85;
const SYNTH_LIFE_SLOTS: readonly number[] = [0, 1, 2];

function SynthJamGame(props: MiniGameQTEProps) {
  const { game, soundEngine, selfId, matchEvents, onSendMatchEvent, onFinish, onClose } = props;
  const isPvp = game.opponents.length > 0;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : null;

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [activeLanes, setActiveLanes] = useState<readonly boolean[]>([false, false, false, false]);
  const [oledFlash, setOledFlash] = useState(false);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const rivalScoreRef = useRef(0);
  const laneTimersRef = useRef<Array<number | null>>([null, null, null, null]);
  const oledTimerRef = useRef<number | null>(null);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const simRef = useRef({
    notes: [] as SynthNote[],
    sparks: [] as SynthSpark[],
    nextId: 1,
    spawnTimer: 0.35,
    patternIdx: 0,
    stepIdx: 0,
    notesSpawned: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: 3,
  });

  const resetRun = useCallback(() => {
    finishedRef.current = false;
    simRef.current = {
      notes: [],
      sparks: [],
      nextId: 1,
      spawnTimer: 0.3,
      patternIdx: Math.floor(Math.random() * SYNTH_PATTERNS.length),
      stepIdx: 0,
      notesSpawned: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      lives: 3,
    };
    setScore(0);
    setCombo(0);
    setLives(3);
    setDoneSummary(null);
    clearCallout();
  }, [clearCallout]);

  const conclude = useCallback(
    (finalScore: number, bestCombo: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const won = isPvp ? finalScore >= rivalScoreRef.current : finalScore >= 24;
      const summary = `${game.playerName} · ${finalScore} pts (${bestCombo}x)`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, finalScore, won, summary);
    },
    [game.furnitureId, game.playerName, isPvp, onFinish, soundEngine],
  );

  useEffect(() => {
    resetRun();
    setRivalScore(0);
  }, [game.furnitureId, resetRun]);

  useEffect(() => {
    return () => {
      for (const timer of laneTimersRef.current) {
        if (timer !== null) window.clearTimeout(timer);
      }
      if (oledTimerRef.current !== null) {
        window.clearTimeout(oledTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "synth_station") continue;
      if (selfId && ev.actorId === selfId) continue;
      if (readString(ev.payload, "type") === "synth_score") {
        const nextRival = readNumber(ev.payload, "score");
        if (nextRival !== null) {
          rivalScoreRef.current = Math.trunc(nextRival);
          setRivalScore(rivalScoreRef.current);
        }
      }
    }
  }, [game.furnitureId, matchEvents, selfId]);

  const flashLane = useCallback((lane: number) => {
    setActiveLanes((prev) => prev.map((v, idx) => (idx === lane ? true : v)));
    const existing = laneTimersRef.current[lane];
    if (existing !== null && existing !== undefined) {
      window.clearTimeout(existing);
    }
    laneTimersRef.current[lane] = window.setTimeout(() => {
      setActiveLanes((prev) => prev.map((v, idx) => (idx === lane ? false : v)));
      laneTimersRef.current[lane] = null;
    }, 135);

    setOledFlash(true);
    if (oledTimerRef.current !== null) {
      window.clearTimeout(oledTimerRef.current);
    }
    oledTimerRef.current = window.setTimeout(() => {
      setOledFlash(false);
      oledTimerRef.current = null;
    }, 145);
  }, []);

  const hitLane = useCallback(
    (lane: number) => {
      if (finishedRef.current || lane < 0 || lane > 3) return;
      soundEngine.unlock();
      flashLane(lane);

      const s = simRef.current;
      let bestNote: SynthNote | null = null;
      let bestDist = Infinity;
      for (const note of s.notes) {
        if (note.lane !== lane || note.hit || note.missed) continue;
        const dist = Math.abs(note.y - SYNTH_STRIKE_Y);
        if (dist < bestDist) {
          bestDist = dist;
          bestNote = note;
        }
      }

      const laneX = (lane + 0.5) / 4;
      const laneMeta = SYNTH_LANES[lane];

      if (bestNote && bestDist <= 0.145) {
        bestNote.hit = true;
        const perfect = bestDist <= 0.072;
        s.combo += 1;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        const mult = s.combo >= 16 ? 4 : s.combo >= 9 ? 3 : s.combo >= 4 ? 2 : 1;
        s.score += (perfect ? 2 : 1) * mult;
        setScore(s.score);
        setCombo(s.combo);
        soundEngine.playSynthChord(lane);
        if (laneMeta) {
          s.sparks.push({ lane, color: laneMeta.color, age: 0 });
        }
        pushCallout(perfect ? `Perfect · ${mult}x` : `${mult}x`, perfect ? "perfect" : "good", laneX);
        if (isPvp) {
          onSendMatchEvent?.(game.furnitureId, "synth_station", {
            type: "synth_score",
            score: s.score,
            combo: s.combo,
          });
        }
      } else {
        s.combo = 0;
        setCombo(0);
        soundEngine.playQteMiss();
        pushCallout("Early", "miss", laneX);
      }
    },
    [flashLane, game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.repeat) return;
      if (finishedRef.current && e.code === "Space") {
        e.preventDefault();
        resetRun();
        return;
      }
      const laneIdx = SYNTH_LANES.findIndex((item) => item.code === e.code);
      if (laneIdx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        hitLane(laneIdx);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [hitLane, onClose, resetRun]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = simRef.current;

      if (!finishedRef.current) {
        const wave = Math.floor(s.notesSpawned / 12);
        const speed = Math.min(0.95, 0.48 + wave * 0.065);
        const beatInterval = Math.max(0.28, 0.62 - wave * 0.055);

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const pattern = SYNTH_PATTERNS[s.patternIdx % SYNTH_PATTERNS.length] ?? [0, 1, 2, 3];
          const lane = pattern[s.stepIdx % pattern.length] ?? 0;
          s.notes.push({
            id: s.nextId,
            lane,
            y: -0.08,
            hit: false,
            missed: false,
          });
          s.nextId += 1;
          s.stepIdx += 1;
          s.notesSpawned += 1;
          if (s.stepIdx >= pattern.length) {
            s.stepIdx = 0;
            s.patternIdx = (s.patternIdx + 1) % SYNTH_PATTERNS.length;
          }
          s.spawnTimer = beatInterval;
        }

        for (const note of s.notes) {
          if (!note.hit) {
            note.y += speed * dt;
            if (!note.missed && note.y > 1.02) {
              note.missed = true;
              s.combo = 0;
              s.lives -= 1;
              setCombo(0);
              setLives(s.lives);
              soundEngine.playQteMiss();
              pushCallout("Miss", "miss", (note.lane + 0.5) / 4);
              if (s.lives <= 0) {
                conclude(s.score, s.bestCombo);
              }
            }
          }
        }
        s.notes = s.notes.filter((n) => !n.hit && n.y <= 1.12);
      }

      for (const spark of s.sparks) {
        spark.age += dt;
      }
      s.sparks = s.sparks.filter((sp) => sp.age < 0.28);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const laneW = w / 4;
            const strikeY = h * SYNTH_STRIKE_Y;

            for (let i = 0; i < 4; i += 1) {
              const laneMeta = SYNTH_LANES[i];
              if (!laneMeta) continue;
              const x0 = i * laneW;
              ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.08)";
              ctx.fillRect(x0, 0, laneW, h);

              if (i > 0) {
                ctx.strokeStyle = "rgba(255,255,255,0.08)";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x0, 0);
                ctx.lineTo(x0, h);
                ctx.stroke();
              }

              ctx.fillStyle = laneMeta.glow;
              ctx.globalAlpha = 0.22;
              ctx.fillRect(x0 + 8, strikeY - 6, laneW - 16, 12);
              ctx.globalAlpha = 1;
            }

            ctx.strokeStyle = "rgba(255, 248, 225, 0.72)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(6, strikeY);
            ctx.lineTo(w - 6, strikeY);
            ctx.stroke();

            for (const note of s.notes) {
              const laneMeta = SYNTH_LANES[note.lane];
              if (!laneMeta) continue;
              const nx = note.lane * laneW + 12;
              const nw = laneW - 24;
              const nh = 22;
              const ny = note.y * h - nh / 2;
              const nearStrike = Math.abs(note.y - SYNTH_STRIKE_Y) <= 0.12;

              ctx.save();
              ctx.shadowColor = laneMeta.color;
              ctx.shadowBlur = nearStrike ? 20 : 10;
              ctx.fillStyle = laneMeta.color;
              ctx.beginPath();
              ctx.roundRect(nx, ny, nw, nh, 7);
              ctx.fill();

              ctx.fillStyle = "rgba(255,255,255,0.52)";
              ctx.beginPath();
              ctx.roundRect(nx + 4, ny + 3, nw - 8, 5, 3);
              ctx.fill();
              ctx.restore();
            }

            for (const spark of s.sparks) {
              const t = spark.age / 0.28;
              const cx = (spark.lane + 0.5) * laneW;
              ctx.save();
              ctx.globalAlpha = 1 - t;
              ctx.strokeStyle = spark.color;
              ctx.lineWidth = 3 * (1 - t * 0.5);
              ctx.beginPath();
              ctx.arc(cx, strikeY, 12 + t * 34, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [conclude, pushCallout, soundEngine]);

  const mult = combo >= 16 ? 4 : combo >= 9 ? 3 : combo >= 4 ? 2 : 1;

  return (
    <GameShell
      label="Synth"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <>
          <button type="button" className="qte-done-btn is-primary" onClick={resetRun}>
            <RotateCcw size={18} />
            <span>Again</span>
          </button>
          <button type="button" className="qte-done-btn" onClick={onClose}>
            Done
          </button>
        </>
      }
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-score">{score}</span>
          {combo > 1 && <span className="qte-hud-streak">{mult}x</span>}
          {rivalLabel && (
            <span className="qte-hud-name is-rival">
              {rivalLabel} {rivalScore}
            </span>
          )}
          <span className="qte-pips" aria-label={`${lives} notes left`}>
            {SYNTH_LIFE_SLOTS.map((slot) => (
              <span key={slot} className={`qte-pip ${slot < lives ? "is-life" : ""}`} />
            ))}
          </span>
        </>
      }
    >
      <div className="qte-scene qte-synth-scene">
        <div className={`qte-synth-deck qte-synth-rhythm-deck ${impactClass}`}>
          <div className="qte-synth-cheek is-left" aria-hidden="true" />
          <div className="qte-synth-cheek is-right" aria-hidden="true" />
          <div className="qte-synth-panel" aria-hidden="true">
            <div className="qte-synth-knobs">
              {SYNTH_KNOB_ANGLES.map((angle, idx) => (
                <span key={idx} className="qte-synth-knob">
                  <span
                    className="qte-synth-knob-tick"
                    style={{ transform: `rotate(${angle}deg)` }}
                  />
                </span>
              ))}
            </div>
            <div className={`qte-synth-oled ${oledFlash ? "is-active" : ""}`}>
              <span className="qte-synth-wave" />
            </div>
          </div>

          <div
            className="qte-synth-highway"
            onPointerDown={(e) => {
              if (doneSummary) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const lane = Math.min(3, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 4)));
              hitLane(lane);
            }}
          >
            <canvas ref={canvasRef} className="qte-synth-canvas" />
          </div>

          <div className="qte-synth-lane-keys">
            {SYNTH_LANES.map((laneMeta, idx) => {
              const pressed = activeLanes[idx] === true;
              return (
                <button
                  key={laneMeta.key}
                  type="button"
                  className={`qte-synth-cluster is-lane-${idx} ${pressed ? "is-depressed" : ""}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    hitLane(idx);
                  }}
                >
                  <span className="qte-synth-cluster-whites" aria-hidden="true">
                    <span className="qte-synth-wkey-mini" />
                    <span className="qte-synth-wkey-mini" />
                    <span className="qte-synth-wkey-mini" />
                  </span>
                  <span className="qte-synth-cluster-blacks" aria-hidden="true">
                    <span className="qte-synth-bkey-mini is-a" />
                    <span className="qte-synth-bkey-mini is-b" />
                  </span>
                  <span className="qte-synth-keycap">{laneMeta.key}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="qte-floor-shadow qte-synth-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

interface InvaderEntity {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  readonly maxHp: number;
  readonly kind: "scout" | "striker" | "cruiser";
  phase: number;
  fireTimer: number;
}

interface LaserBolt {
  x: number;
  y: number;
  readonly piercing: boolean;
  readonly hitIds: Set<number>;
  hitAny: boolean;
}

interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly kind: "bolt" | "spread" | "orb";
  age: number;
}

interface PhosphorBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  life: number;
}

const ARCADE_LIFE_SLOTS: readonly number[] = [0, 1, 2];
const ARCADE_RAIL_SLOTS: readonly number[] = [0, 1, 2];
const ARCADE_FIRE_COOLDOWN_MS = 260;
const ARCADE_HEAT_PER_SHOT = 22;
const ARCADE_OVERHEAT_MS = 1150;

function createInvaderWave(wave: number, startId: number): { readonly items: InvaderEntity[]; readonly nextId: number } {
  const items: InvaderEntity[] = [];
  let id = startId;
  const cols = Math.min(7, 4 + wave);
  const rows = Math.min(3, 2 + Math.floor((wave - 1) / 2));
  const baseSpeed = 0.044 + (wave - 1) * 0.012;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const kind: InvaderEntity["kind"] =
        r === 0 && wave >= 2 ? "cruiser" : r === 0 || (c + r) % 3 === 0 ? "striker" : "scout";
      const maxHp = kind === "cruiser" ? 2 : 1;
      const spacing = 0.78 / Math.max(1, cols - 1);
      const x = cols === 1 ? 0.5 : 0.11 + c * spacing;
      const y = -0.05 - r * 0.14;
      const baseFire = kind === "cruiser" ? 2.4 : kind === "striker" ? 2.1 : 1.9;
      items.push({
        id,
        x,
        y,
        vx: (kind === "striker" ? 0.17 : 0.085) * (c % 2 === 0 ? 1 : -1),
        vy: baseSpeed * (kind === "striker" ? 1.15 : 0.94),
        hp: maxHp,
        maxHp,
        kind,
        phase: c * 0.8 + r * 1.1,
        fireTimer: Math.max(0.7, baseFire - wave * 0.14) + Math.random() * 2.4,
      });
      id += 1;
    }
  }
  return { items, nextId: id };
}

function ArcadeShooterGame(props: MiniGameQTEProps) {
  const {
    game,
    soundEngine,
    selfId,
    matchEvents,
    subscribeRealtimeMatchEvent,
    onSendMatchEvent,
    onFinish,
    onClose,
  } = props;
  const isPvp = game.opponents.length > 0;
  const rivalLabel = isPvp ? game.opponents.join(" & ") : null;

  const [score, setScore] = useState(0);
  const [rivalScore, setRivalScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [railCharge, setRailCharge] = useState(0);
  const [overheated, setOverheated] = useState(false);
  const [trackingActive, setTrackingActive] = useState(true);
  const [isFiring, setIsFiring] = useState(false);
  const [stickTilt, setStickTilt] = useState(0);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();

  const crtRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heatFillRef = useRef<HTMLSpanElement | null>(null);
  const finishedRef = useRef(false);
  const trackingRef = useRef(true);
  const overheatedRef = useRef(false);
  const rivalScoreRef = useRef(0);
  const keysRef = useRef({ left: false, right: false, fire: false });
  const fireFlashTimerRef = useRef<number | null>(null);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const simRef = useRef({
    shipX: 0.5,
    invaders: createInvaderWave(1, 1).items,
    nextId: 50,
    bolts: [] as LaserBolt[],
    enemyShots: [] as EnemyProjectile[],
    bursts: [] as PhosphorBurst[],
    wave: 1,
    score: 0,
    combo: 0,
    lives: 3,
    heat: 0,
    overheatUntil: 0,
    accurateStreak: 0,
    invulnUntil: 0,
    lastShotAt: 0,
    shieldFlash: 0,
    waveBannerUntil: performance.now() + 1000,
  });

  const resetRun = useCallback(() => {
    const first = createInvaderWave(1, 1);
    finishedRef.current = false;
    trackingRef.current = true;
    overheatedRef.current = false;
    setTrackingActive(true);
    setOverheated(false);
    simRef.current = {
      shipX: 0.5,
      invaders: first.items,
      nextId: first.nextId,
      bolts: [],
      enemyShots: [],
      bursts: [],
      wave: 1,
      score: 0,
      combo: 0,
      lives: 3,
      heat: 0,
      overheatUntil: 0,
      accurateStreak: 0,
      invulnUntil: 0,
      lastShotAt: 0,
      shieldFlash: 0,
      waveBannerUntil: performance.now() + 900,
    };
    setScore(0);
    setWave(1);
    setCombo(0);
    setLives(3);
    setRailCharge(0);
    setDoneSummary(null);
    clearCallout();
  }, [clearCallout]);

  const conclude = useCallback(
    (finalScore: number, reachedWave: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const won = isPvp ? finalScore >= rivalScoreRef.current : finalScore >= 120 || reachedWave >= 3;
      const summary = `${game.playerName} · ${finalScore} pts (W${reachedWave})`;
      setDoneSummary(summary);
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(game.furnitureId, finalScore, won, summary);
    },
    [game.furnitureId, game.playerName, isPvp, onFinish, soundEngine],
  );

  useEffect(() => {
    resetRun();
    setRivalScore(0);
  }, [game.furnitureId, resetRun]);

  useEffect(() => {
    return () => {
      if (fireFlashTimerRef.current !== null) {
        window.clearTimeout(fireFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== "arcade") continue;
      if (selfId && ev.actorId === selfId) continue;
      if (readString(ev.payload, "type") === "arcade_score") {
        const nextRival = readNumber(ev.payload, "score");
        if (nextRival !== null) {
          rivalScoreRef.current = Math.trunc(nextRival);
          setRivalScore(rivalScoreRef.current);
        }
      }
    }
  }, [game.furnitureId, matchEvents, selfId]);

  const fireLaser = useCallback(() => {
    if (finishedRef.current) return;
    const now = performance.now();
    const s = simRef.current;
    if (now < s.overheatUntil) return;
    if (now - s.lastShotAt < ARCADE_FIRE_COOLDOWN_MS) return;

    s.lastShotAt = now;
    soundEngine.unlock();

    const isRail = s.accurateStreak >= 3;
    if (isRail) {
      s.accurateStreak = 0;
      setRailCharge(0);
      s.heat = Math.min(100, s.heat + 14);
      soundEngine.playSynthChord(3);
      pushCallout("RAIL SHOT!", "perfect", s.shipX);
    } else {
      s.heat = Math.min(100, s.heat + ARCADE_HEAT_PER_SHOT);
      soundEngine.playKeyClick(0.9, "space");
    }

    s.bolts.push({
      x: s.shipX,
      y: 0.84,
      piercing: isRail,
      hitIds: new Set<number>(),
      hitAny: false,
    });

    if (s.heat >= 100) {
      s.overheatUntil = now + ARCADE_OVERHEAT_MS;
      overheatedRef.current = true;
      setOverheated(true);
      soundEngine.playEspressoSteam();
      pushCallout("OVERHEAT!", "miss", s.shipX);
    }

    setIsFiring(true);
    if (fireFlashTimerRef.current !== null) {
      window.clearTimeout(fireFlashTimerRef.current);
    }
    fireFlashTimerRef.current = window.setTimeout(() => {
      setIsFiring(false);
      fireFlashTimerRef.current = null;
    }, 110);
  }, [pushCallout, soundEngine]);

  useEffect(() => {
    if (doneSummary) {
      exitPointerLockSafe();
    }
  }, [doneSummary]);

  useEffect(() => {
    const updateShipFromClientX = (clientX: number) => {
      const el = crtRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nextX = clamp((clientX - rect.left) / rect.width, 0.06, 0.94);
      const delta = nextX - simRef.current.shipX;
      if (Math.abs(delta) > 0.004) {
        setStickTilt(delta > 0 ? 1 : -1);
      }
      simRef.current.shipX = nextX;
    };

    const onWindowPointerMove = (e: globalThis.PointerEvent) => {
      if (finishedRef.current || !trackingRef.current) return;
      if (document.pointerLockElement) {
        const el = crtRef.current;
        const width = Math.max(420, el?.getBoundingClientRect().width ?? 640);
        const delta = e.movementX / width;
        if (Math.abs(delta) > 0.003) {
          setStickTilt(delta > 0 ? 1 : -1);
        }
        simRef.current.shipX = clamp(simRef.current.shipX + delta, 0.06, 0.94);
      } else {
        updateShipFromClientX(e.clientX);
      }
    };

    const swallowWhileCaptured = (e: Event) => {
      if (finishedRef.current || !trackingRef.current) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onWindowPointerDown = (e: globalThis.PointerEvent) => {
      if (finishedRef.current) return;
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        keysRef.current.fire = false;
        if (trackingRef.current) {
          trackingRef.current = false;
          setTrackingActive(false);
          exitPointerLockSafe();
        }
        return;
      }
      if (trackingRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (e.button === 0) {
          requestPointerLockSafe(crtRef.current);
          if (!document.pointerLockElement) {
            updateShipFromClientX(e.clientX);
          }
          keysRef.current.fire = true;
          fireLaser();
        }
        return;
      }
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest("button, a, input, textarea") &&
        !target.closest(".qte-arcade-fire-btn")
      ) {
        return;
      }
      if (e.button === 0 && target instanceof Element && target.closest(".qte-arcade-scene")) {
        e.preventDefault();
        e.stopPropagation();
        trackingRef.current = true;
        setTrackingActive(true);
        if (!target.closest(".qte-arcade-fire-btn")) {
          updateShipFromClientX(e.clientX);
        }
        requestPointerLockSafe(crtRef.current);
        keysRef.current.fire = true;
        fireLaser();
      }
    };

    const onWindowPointerUp = (e: globalThis.PointerEvent) => {
      if (e.button === 0) {
        keysRef.current.fire = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (finishedRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      keysRef.current.fire = false;
      if (trackingRef.current) {
        trackingRef.current = false;
        setTrackingActive(false);
        exitPointerLockSafe();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        exitPointerLockSafe();
        onClose();
        return;
      }
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = true;
        setStickTilt(-1);
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = true;
        setStickTilt(1);
      }
      if (e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        if (finishedRef.current) {
          resetRun();
        } else {
          keysRef.current.fire = true;
          fireLaser();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        keysRef.current.left = false;
        setStickTilt(keysRef.current.right ? 1 : 0);
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        keysRef.current.right = false;
        setStickTilt(keysRef.current.left ? -1 : 0);
      }
      if (e.code === "Space") {
        keysRef.current.fire = false;
      }
    };

    let wasPointerLocked = false;
    const onPointerLockChange = () => {
      const locked = Boolean(document.pointerLockElement);
      if (wasPointerLocked && !locked && trackingRef.current) {
        keysRef.current.fire = false;
        trackingRef.current = false;
        setTrackingActive(false);
      }
      wasPointerLocked = locked;
    };

    window.addEventListener("pointermove", onWindowPointerMove, true);
    window.addEventListener("pointerdown", onWindowPointerDown, true);
    window.addEventListener("pointerup", onWindowPointerUp, true);
    window.addEventListener("mousedown", swallowWhileCaptured, true);
    window.addEventListener("mouseup", swallowWhileCaptured, true);
    window.addEventListener("click", swallowWhileCaptured, true);
    window.addEventListener("dblclick", swallowWhileCaptured, true);
    window.addEventListener("dragstart", swallowWhileCaptured, true);
    window.addEventListener("selectstart", swallowWhileCaptured, true);
    window.addEventListener("wheel", swallowWhileCaptured, { capture: true, passive: false });
    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      exitPointerLockSafe();
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("pointermove", onWindowPointerMove, true);
      window.removeEventListener("pointerdown", onWindowPointerDown, true);
      window.removeEventListener("pointerup", onWindowPointerUp, true);
      window.removeEventListener("mousedown", swallowWhileCaptured, true);
      window.removeEventListener("mouseup", swallowWhileCaptured, true);
      window.removeEventListener("click", swallowWhileCaptured, true);
      window.removeEventListener("dblclick", swallowWhileCaptured, true);
      window.removeEventListener("dragstart", swallowWhileCaptured, true);
      window.removeEventListener("selectstart", swallowWhileCaptured, true);
      window.removeEventListener("wheel", swallowWhileCaptured, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [fireLaser, onClose, resetRun]);

  useEffect(() => {
    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const s = simRef.current;

      if (!finishedRef.current) {
        const moveDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (moveDir !== 0) {
          s.shipX = clamp(s.shipX + moveDir * 0.94 * dt, 0.06, 0.94);
        }

        if (now < s.overheatUntil) {
          const remainFrac = (s.overheatUntil - now) / ARCADE_OVERHEAT_MS;
          s.heat = clamp(remainFrac * 100, 0, 100);
        } else {
          if (overheatedRef.current) {
            overheatedRef.current = false;
            setOverheated(false);
          }
          if (now - s.lastShotAt > 140) {
            s.heat = Math.max(0, s.heat - 34 * dt);
          }
        }

        if (keysRef.current.fire) {
          fireLaser();
        }

        for (let bi = s.bolts.length - 1; bi >= 0; bi -= 1) {
          const bolt = s.bolts[bi];
          if (!bolt) continue;
          bolt.y -= (bolt.piercing ? 2.25 : 1.68) * dt;
          if (bolt.y < -0.06) {
            if (!bolt.piercing && !bolt.hitAny && s.accurateStreak > 0) {
              s.accurateStreak = 0;
              setRailCharge(0);
            }
            s.bolts.splice(bi, 1);
          }
        }

        const maxEnemyShots = Math.min(12, 4 + s.wave * 2);

        for (const inv of s.invaders) {
          inv.phase += dt * 3.2;
          inv.x += (inv.vx + Math.sin(inv.phase) * 0.055) * dt;
          if (inv.x <= 0.06) {
            inv.x = 0.06;
            inv.vx = Math.abs(inv.vx);
          } else if (inv.x >= 0.94) {
            inv.x = 0.94;
            inv.vx = -Math.abs(inv.vx);
          }
          inv.y += inv.vy * dt;

          if (inv.y > 0.04 && inv.y < 0.72) {
            inv.fireTimer -= dt;
            if (inv.fireTimer <= 0 && s.enemyShots.length < maxEnemyShots) {
              if (inv.kind === "scout") {
                const dx = s.shipX - inv.x;
                const dy = Math.max(0.18, 0.88 - inv.y);
                const aimVx = clamp((dx / dy) * 0.32, -0.22, 0.22);
                s.enemyShots.push({
                  x: inv.x,
                  y: inv.y + 0.03,
                  vx: aimVx,
                  vy: 0.44 + Math.min(0.16, s.wave * 0.025),
                  kind: "bolt",
                  age: 0,
                });
                inv.fireTimer = Math.max(1.35, 2.7 - s.wave * 0.16) + Math.random() * 1.4;
              } else if (inv.kind === "striker") {
                const vy = 0.46 + Math.min(0.16, s.wave * 0.024);
                s.enemyShots.push(
                  { x: inv.x - 0.015, y: inv.y + 0.03, vx: -0.17, vy, kind: "spread", age: 0 },
                  { x: inv.x + 0.015, y: inv.y + 0.03, vx: 0.17, vy, kind: "spread", age: 0 },
                );
                inv.fireTimer = Math.max(1.5, 3.0 - s.wave * 0.16) + Math.random() * 1.5;
              } else {
                const dx = s.shipX - inv.x;
                const dy = Math.max(0.2, 0.88 - inv.y);
                const aimVx = clamp((dx / dy) * 0.22, -0.14, 0.14);
                s.enemyShots.push({
                  x: inv.x,
                  y: inv.y + 0.04,
                  vx: aimVx,
                  vy: 0.36 + Math.min(0.14, s.wave * 0.02),
                  kind: "orb",
                  age: 0,
                });
                inv.fireTimer = Math.max(1.75, 3.3 - s.wave * 0.16) + Math.random() * 1.4;
              }
            }
          }
        }

        for (let ei = s.enemyShots.length - 1; ei >= 0; ei -= 1) {
          const shot = s.enemyShots[ei];
          if (!shot) continue;
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          shot.age += dt;
          if (shot.y > 1.06 || shot.x < -0.05 || shot.x > 1.05) {
            s.enemyShots.splice(ei, 1);
            continue;
          }
          const hitW = shot.kind === "orb" ? 0.027 : 0.02;
          const hitH = shot.kind === "orb" ? 0.038 : 0.03;
          if (
            now >= s.invulnUntil &&
            Math.abs(shot.x - s.shipX) <= hitW &&
            Math.abs(shot.y - 0.88) <= hitH
          ) {
            s.enemyShots.splice(ei, 1);
            s.lives -= 1;
            s.combo = 0;
            s.accurateStreak = 0;
            s.invulnUntil = now + 1350;
            s.shieldFlash = 0.48;
            setLives(s.lives);
            setCombo(0);
            setRailCharge(0);
            soundEngine.playQteMiss();
            pushCallout("Shield Hit!", "miss", s.shipX);
            for (let k = 0; k < 14; k += 1) {
              const ang = (Math.PI * 2 * k) / 14;
              const spd = 0.22 + Math.random() * 0.34;
              s.bursts.push({
                x: s.shipX,
                y: 0.88,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                color: "#fb7185",
                age: 0,
                life: 0.36,
              });
            }
            if (s.lives <= 0) {
              conclude(s.score, s.wave);
            }
          }
        }

        for (let bi = s.bolts.length - 1; bi >= 0; bi -= 1) {
          const bolt = s.bolts[bi];
          if (!bolt) continue;
          let removeBolt = false;
          for (let ii = s.invaders.length - 1; ii >= 0; ii -= 1) {
            const inv = s.invaders[ii];
            if (!inv || bolt.hitIds.has(inv.id)) continue;
            const hitX = bolt.piercing ? 0.054 : 0.044;
            if (Math.abs(bolt.x - inv.x) <= hitX && Math.abs(bolt.y - inv.y) <= 0.068) {
              bolt.hitIds.add(inv.id);
              bolt.hitAny = true;
              inv.hp -= bolt.piercing ? 2 : 1;

              if (!bolt.piercing) {
                const nextStreak = Math.min(3, s.accurateStreak + 1);
                if (nextStreak !== s.accurateStreak) {
                  s.accurateStreak = nextStreak;
                  setRailCharge(nextStreak);
                  if (nextStreak === 3) {
                    pushCallout("Rail Ready!", "perfect", s.shipX);
                  }
                }
                removeBolt = true;
              }

              const color = bolt.piercing
                ? "#38bdf8"
                : inv.kind === "cruiser"
                  ? "#f472b6"
                  : inv.kind === "striker"
                    ? "#fbbf24"
                    : "#7ff5d4";
              const burstCount = inv.hp <= 0 ? 12 : 5;
              for (let k = 0; k < burstCount; k += 1) {
                const ang = (Math.PI * 2 * k) / burstCount + Math.random() * 0.4;
                const spd = 0.18 + Math.random() * 0.35;
                s.bursts.push({
                  x: inv.x,
                  y: inv.y,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  color,
                  age: 0,
                  life: 0.32 + Math.random() * 0.18,
                });
              }

              if (inv.hp <= 0) {
                s.invaders.splice(ii, 1);
                s.combo += 1;
                const pts =
                  (inv.kind === "cruiser" ? 30 : inv.kind === "striker" ? 20 : 10) +
                  Math.min(20, s.combo * 2) +
                  (bolt.piercing ? 10 : 0);
                s.score += pts;
                setScore(s.score);
                setCombo(s.combo);
                soundEngine.playQteHit(s.combo);
                if (s.combo % 5 === 0) {
                  pushCallout(`${s.combo}x`, "perfect", inv.x);
                }
                if (isPvp) {
                  onSendMatchEvent?.(game.furnitureId, "arcade", {
                    type: "arcade_score",
                    score: s.score,
                    wave: s.wave,
                  });
                }
              } else {
                soundEngine.playSlotTick(2);
              }

              if (removeBolt) break;
            }
          }
          if (removeBolt) {
            s.bolts.splice(bi, 1);
          }
        }

        for (let ii = s.invaders.length - 1; ii >= 0; ii -= 1) {
          const inv = s.invaders[ii];
          if (!inv) continue;
          if (inv.y >= 0.87) {
            s.invaders.splice(ii, 1);
            s.lives -= 1;
            s.combo = 0;
            s.accurateStreak = 0;
            s.shieldFlash = 0.35;
            setLives(s.lives);
            setCombo(0);
            setRailCharge(0);
            soundEngine.playQteMiss();
            pushCallout("Breach!", "miss", inv.x);
            if (s.lives <= 0) {
              conclude(s.score, s.wave);
            }
          }
        }

        if (s.invaders.length === 0 && !finishedRef.current) {
          s.wave += 1;
          setWave(s.wave);
          soundEngine.playArcadeCoin();
          const next = createInvaderWave(s.wave, s.nextId);
          s.invaders = next.items;
          s.nextId = next.nextId;
          s.enemyShots = [];
          s.waveBannerUntil = now + 1000;
          pushCallout(`Wave ${s.wave}`, "perfect", 0.5);
        }
      }

      if (heatFillRef.current) {
        heatFillRef.current.style.width = `${clamp(s.heat, 0, 100).toFixed(1)}%`;
        heatFillRef.current.dataset.level =
          now < s.overheatUntil ? "overheat" : s.heat >= 70 ? "hot" : s.heat >= 40 ? "warm" : "cool";
      }

      s.shieldFlash = Math.max(0, s.shieldFlash - dt);
      for (const p of s.bursts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.age += dt;
      }
      s.bursts = s.bursts.filter((p) => p.age < p.life);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w > 0 && h > 0) {
          if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const shieldY = h * 0.88;
            ctx.strokeStyle =
              s.shieldFlash > 0
                ? `rgba(248, 113, 113, ${0.5 + s.shieldFlash})`
                : "rgba(127, 245, 212, 0.34)";
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(16, shieldY);
            ctx.lineTo(w - 16, shieldY);
            ctx.stroke();
            ctx.setLineDash([]);

            for (const bolt of s.bolts) {
              const bx = bolt.x * w;
              const by = bolt.y * h;
              ctx.save();
              if (bolt.piercing) {
                ctx.shadowColor = "#38bdf8";
                ctx.shadowBlur = 22;
                ctx.fillStyle = "rgba(56, 189, 248, 0.38)";
                ctx.fillRect(bx - 6, by - 36, 12, 46);
                ctx.fillStyle = "#e0f2fe";
                ctx.fillRect(bx - 2.5, by - 34, 5, 42);
              } else {
                ctx.shadowColor = "#7ff5d4";
                ctx.shadowBlur = 12;
                ctx.fillStyle = "#eafff8";
                ctx.fillRect(bx - 2, by - 12, 4, 16);
              }
              ctx.restore();
            }

            for (const shot of s.enemyShots) {
              const ex = shot.x * w;
              const ey = shot.y * h;
              ctx.save();
              if (shot.kind === "orb") {
                const pulse = 6.5 + Math.sin(shot.age * 18) * 1.4;
                ctx.shadowColor = "#f43f5e";
                ctx.shadowBlur = 16;
                ctx.fillStyle = "#fb7185";
                ctx.beginPath();
                ctx.arc(ex, ey, pulse, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#fff1f2";
                ctx.beginPath();
                ctx.arc(ex, ey, pulse * 0.45, 0, Math.PI * 2);
                ctx.fill();
              } else if (shot.kind === "spread") {
                ctx.shadowColor = "#fb923c";
                ctx.shadowBlur = 11;
                ctx.fillStyle = "#fdba74";
                ctx.beginPath();
                ctx.moveTo(ex, ey + 7);
                ctx.lineTo(ex + 4, ey - 4);
                ctx.lineTo(ex - 4, ey - 4);
                ctx.closePath();
                ctx.fill();
              } else {
                ctx.shadowColor = "#fbbf24";
                ctx.shadowBlur = 10;
                ctx.fillStyle = "#fde68a";
                ctx.fillRect(ex - 2, ey - 7, 4, 13);
              }
              ctx.restore();
            }

            for (const inv of s.invaders) {
              const ix = inv.x * w;
              const iy = inv.y * h;
              const color =
                inv.kind === "cruiser" ? "#f472b6" : inv.kind === "striker" ? "#fbbf24" : "#7ff5d4";
              const wing = Math.sin(inv.phase * 2.2) * 3;
              ctx.save();
              ctx.shadowColor = color;
              ctx.shadowBlur = 12;
              ctx.fillStyle = color;

              if (inv.kind === "cruiser") {
                ctx.beginPath();
                ctx.moveTo(ix, iy - 13);
                ctx.lineTo(ix + 18, iy - 2);
                ctx.lineTo(ix + 13, iy + 11);
                ctx.lineTo(ix - 13, iy + 11);
                ctx.lineTo(ix - 18, iy - 2);
                ctx.closePath();
                ctx.fill();
                if (inv.hp === 2) {
                  ctx.strokeStyle = "#ffffff";
                  ctx.lineWidth = 1.6;
                  ctx.stroke();
                }
              } else if (inv.kind === "striker") {
                ctx.beginPath();
                ctx.moveTo(ix, iy + 12);
                ctx.lineTo(ix + 14, iy - 8 + wing);
                ctx.lineTo(ix + 4, iy - 4);
                ctx.lineTo(ix, iy - 12);
                ctx.lineTo(ix - 4, iy - 4);
                ctx.lineTo(ix - 14, iy - 8 + wing);
                ctx.closePath();
                ctx.fill();
              } else {
                ctx.fillRect(ix - 12, iy - 6, 24, 11);
                ctx.fillRect(ix - 7, iy - 11, 14, 5);
                ctx.fillRect(ix - 15, iy - 1 + wing, 4, 7);
                ctx.fillRect(ix + 11, iy - 1 + wing, 4, 7);
              }

              ctx.fillStyle = "#081418";
              ctx.fillRect(ix - 6, iy - 3, 3.5, 3.5);
              ctx.fillRect(ix + 2.5, iy - 3, 3.5, 3.5);
              ctx.restore();
            }

            for (const burst of s.bursts) {
              const alpha = Math.max(0, 1 - burst.age / burst.life);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = burst.color;
              ctx.shadowColor = burst.color;
              ctx.shadowBlur = 8;
              ctx.fillRect(burst.x * w - 2.5, burst.y * h - 2.5, 5, 5);
              ctx.restore();
            }

            const sx = s.shipX * w;
            const sy = shieldY;
            const invuln = now < s.invulnUntil;
            const blinkHide = invuln && Math.floor(now / 70) % 2 === 0;
            if (!blinkHide) {
              ctx.save();
              const railArmed = s.accurateStreak >= 3;
              ctx.shadowColor = railArmed ? "#38bdf8" : "#7ff5d4";
              ctx.shadowBlur = railArmed ? 20 : 14;
              ctx.fillStyle = railArmed ? "#e0f2fe" : "#eafff8";
              ctx.beginPath();
              ctx.moveTo(sx, sy - 16);
              ctx.lineTo(sx + 15, sy + 7);
              ctx.lineTo(sx + 5, sy + 3);
              ctx.lineTo(sx, sy + 9);
              ctx.lineTo(sx - 5, sy + 3);
              ctx.lineTo(sx - 15, sy + 7);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = railArmed ? "#38bdf8" : "#22d3ee";
              ctx.beginPath();
              ctx.arc(sx, sy - 2, 3.2, 0, Math.PI * 2);
              ctx.fill();
              if (invuln) {
                ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(sx, sy - 2, 18, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
            }

            if (now < s.waveBannerUntil) {
              const alpha = Math.min(1, (s.waveBannerUntil - now) / 400);
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = "#eafff8";
              ctx.font = "700 22px system-ui, sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(`WAVE ${s.wave}`, w / 2, h * 0.48);
              ctx.restore();
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [conclude, fireLaser, game.furnitureId, isPvp, onSendMatchEvent, pushCallout, soundEngine]);

  return (
    <GameShell
      label="Arcade"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <>
          <button type="button" className="qte-done-btn is-primary" onClick={resetRun}>
            <RotateCcw size={18} />
            <span>Again</span>
          </button>
          <button type="button" className="qte-done-btn" onClick={onClose}>
            Done
          </button>
        </>
      }
      onClose={onClose}
      hud={
        <>
          <span className="qte-hud-score">{score}</span>
          <span className="qte-hud-streak">W{wave}</span>
          {combo > 1 && <span className="qte-hud-name">{combo}x</span>}
          {rivalLabel && (
            <span className="qte-hud-name is-rival">
              {rivalLabel} {rivalScore}
            </span>
          )}
          <span className="qte-pips" aria-label={`${lives} shields left`}>
            {ARCADE_LIFE_SLOTS.map((slot) => (
              <span key={slot} className={`qte-pip ${slot < lives ? "is-life" : ""}`} />
            ))}
          </span>
          <span className="qte-hud-pill is-capture">
            {trackingActive ? "RMB to free cursor" : "Click screen to capture"}
          </span>
        </>
      }
    >
      {trackingActive && doneSummary === null && (
        <div className="qte-capture-shield" aria-hidden="true" />
      )}
      <div className="qte-scene qte-arcade-scene">
        <div className={`qte-arcade-cabinet ${impactClass}`}>
          <div className="qte-arcade-bezel">
            <div
              ref={crtRef}
              className={`qte-arcade-crt qte-arcade-crt-shooter ${isFiring ? "is-flash" : ""} ${
                overheated ? "is-overheated" : ""
              } ${railCharge >= 3 ? "is-rail-ready" : ""}`}
            >
              <div className="qte-arcade-grid" aria-hidden="true" />
              <canvas ref={canvasRef} className="qte-arcade-canvas" />
              <div className="qte-arcade-scanlines" aria-hidden="true" />
              <div className="qte-arcade-glass" aria-hidden="true" />
            </div>
          </div>
          <div className="qte-arcade-console">
            <div className="qte-arcade-stick" aria-hidden="true">
              <span className="qte-arcade-stick-base" />
              <span
                className="qte-arcade-stick-ball"
                style={{ transform: `translateX(${stickTilt * 6}px)` }}
              />
            </div>
            <div className="qte-arcade-telemetry" aria-label="Weapon heat and rail charge">
              <div className={`qte-arcade-heat-track ${overheated ? "is-overheated" : ""}`}>
                <span ref={heatFillRef} className="qte-arcade-heat-fill" />
              </div>
              <div className="qte-arcade-rail-pips" aria-hidden="true">
                {ARCADE_RAIL_SLOTS.map((slot) => (
                  <span
                    key={slot}
                    className={`qte-arcade-rail-pip ${slot < railCharge ? "is-charged" : ""} ${
                      railCharge >= 3 ? "is-full" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              type="button"
              className={`qte-arcade-fire-btn ${isFiring ? "is-depressed" : ""} ${
                overheated ? "is-overheated" : ""
              } ${railCharge >= 3 ? "is-rail" : ""}`}
              onPointerDown={(e) => {
                e.preventDefault();
                fireLaser();
              }}
              tabIndex={-1}
              aria-label="Fire"
            />
          </div>
        </div>
        <div className="qte-floor-shadow qte-arcade-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

type PartySubGame = "duel" | "memory";

function isPartySubGame(val: string): val is PartySubGame {
  return val === "duel" || val === "memory";
}

const PARTY_SUBGAMES: ReadonlyArray<{ readonly id: PartySubGame; readonly label: string }> = [
  { id: "duel", label: "Quick Draw" },
  { id: "memory", label: "Pattern Race" },
];

const PARTY_SEAT_LABELS: readonly string[] = ["Seat 1", "Seat 2", "Seat 3"];

interface PartyBoardProps {
  readonly furnitureId: string;
  readonly kind: "meeting_table" | "sofa";
  readonly table: TableMatchState;
  readonly soundEngine: OfficeSoundEngine;
  readonly matchEvents: readonly MiniGameMatchEvent[] | undefined;
  readonly onSendMatchEvent: MiniGameQTEProps["onSendMatchEvent"];
  readonly onFinish: MiniGameQTEProps["onFinish"];
  readonly onClose: () => void;
  readonly subGameSwitcher: ReactNode;
  readonly registerSnapshotProvider: (fn: () => Record<string, unknown>) => void;
  readonly registerSnapshotApplier: (fn: (snap: Readonly<Record<string, unknown>>) => void) => void;
}

type DuelPhase = "idle" | "waiting" | "draw" | "round_over";

interface DuelReaction {
  readonly seatIndex: number;
  readonly name: string;
  readonly ms: number;
  readonly falseStart: boolean;
}

const DUEL_TARGET_WINS = 3;
const DUEL_STUDS: readonly number[] = [0, 1, 2];

function parseDuelReactions(raw: unknown): DuelReaction[] {
  if (!Array.isArray(raw)) return [];
  const out: DuelReaction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const seatIndex = typeof rec.seatIndex === "number" ? Math.trunc(rec.seatIndex) : -1;
    const name = typeof rec.name === "string" ? rec.name : "";
    const ms = typeof rec.ms === "number" ? Math.trunc(rec.ms) : 9999;
    const falseStart = typeof rec.falseStart === "boolean" ? rec.falseStart : false;
    if (seatIndex >= 0 && seatIndex <= 2) {
      out.push({ seatIndex, name, ms, falseStart });
    }
  }
  return out;
}

function PartyDuelBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    table,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSwitcher,
    registerSnapshotProvider,
    registerSnapshotApplier,
  } = props;

  const [duelPhase, setDuelPhase] = useState<DuelPhase>("idle");
  const [wins, setWins] = useState<readonly [number, number, number]>([0, 0, 0]);
  const [roundResults, setRoundResults] = useState<readonly DuelReaction[]>([]);
  const [plungerDown, setPlungerDown] = useState(false);
  const [myFault, setMyFault] = useState(false);
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();
  const { clearTimers, schedule } = useMatchTimers();

  const slotsRef = useRef(table.slots);
  slotsRef.current = table.slots;
  const tablePhaseRef = useRef(table.phase);
  tablePhaseRef.current = table.phase;
  const mySeatRef = useRef(table.mySeatIndex);
  mySeatRef.current = table.mySeatIndex;
  const isHostRef = useRef(table.isMatchHost);
  isHostRef.current = table.isMatchHost;
  const isSpectatorRef = useRef(table.isSpectator);
  isSpectatorRef.current = table.isSpectator;
  const matchIdRef = useRef(table.matchId);
  matchIdRef.current = table.matchId;

  const finishedRef = useRef(false);
  const phaseRef = useRef<DuelPhase>("idle");
  const roundRef = useRef(1);
  const drawAtRef = useRef(0);
  const expectedDrawAtRef = useRef(0);
  const bestMsRef = useRef(9999);
  const myReactedRoundRef = useRef(0);
  const reactionsMapRef = useRef<Map<number, DuelReaction>>(new Map());
  const winsRef = useRef<[number, number, number]>([0, 0, 0]);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const conclude = useCallback(
    (finalWins: readonly [number, number, number], winnerSeat: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      table.markEnded();
      const winnerName = slotsRef.current[winnerSeat]?.name || "Player";
      const bestText = bestMsRef.current < 9000 ? ` · ${bestMsRef.current} ms` : "";
      const summary = `${winnerName} wins (${finalWins[winnerSeat] ?? 3})${bestText}`;
      setDoneSummary(summary);

      const mine = mySeatRef.current;
      if (isSpectatorRef.current || mine === null) {
        soundEngine.playSlotWin();
        return;
      }

      const won = winnerSeat === mine;
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      const myPts = finalWins[mine] ?? 0;
      onFinish(
        furnitureId,
        myPts * 10 + (bestMsRef.current < 9000 ? Math.max(0, 500 - bestMsRef.current) : 0),
        won,
        summary,
      );
    },
    [clearTimers, furnitureId, onFinish, soundEngine, table.markEnded],
  );

  const startRoundRef = useRef<(nextRound: number, forcedDelayMs?: number) => void>(() => {});

  const applyRoundResult = useCallback(
    (winnerSeat: number, nextWins: readonly [number, number, number], broadcast: boolean) => {
      if (finishedRef.current || phaseRef.current === "round_over") return;
      clearTimers();
      phaseRef.current = "round_over";
      setDuelPhase("round_over");
      winsRef.current = [nextWins[0], nextWins[1], nextWins[2]];
      setWins([nextWins[0], nextWins[1], nextWins[2]]);

      if (broadcast && isHostRef.current) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "duel_result",
          senderId: table.myId,
          matchId: matchIdRef.current,
          round: roundRef.current,
          winnerSeat,
          wins: [nextWins[0], nextWins[1], nextWins[2]],
        });
      }

      const list = Array.from(reactionsMapRef.current.values());
      list.sort((a, b) => {
        if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
        return a.ms - b.ms;
      });
      setRoundResults(list);

      const mine = mySeatRef.current;
      if (winnerSeat < 0 || winnerSeat > 2) {
        pushCallout("No Draw", "miss");
      } else {
        const winnerRes = reactionsMapRef.current.get(winnerSeat);
        const winnerName = slotsRef.current[winnerSeat]?.name || "Player";
        const msText = winnerRes && !winnerRes.falseStart ? `${winnerRes.ms} ms` : "+1";
        if (mine !== null && winnerSeat === mine) {
          pushCallout(msText, "perfect");
          soundEngine.playQteHit((nextWins[mine] ?? 1) + 3);
        } else {
          pushCallout(`${winnerName} · ${msText}`, mine === null ? "good" : "miss");
          if (mine === null) {
            soundEngine.playQteHit(3);
          } else {
            soundEngine.playQteMiss();
          }
        }
      }

      const matchWinner = nextWins.findIndex((w) => w >= DUEL_TARGET_WINS);
      if (matchWinner >= 0) {
        schedule(() => conclude(nextWins, matchWinner), 950);
        return;
      }

      const nextRound = roundRef.current + 1;
      schedule(() => {
        if (isHostRef.current) {
          startRoundRef.current(nextRound);
        } else {
          roundRef.current = nextRound;
          phaseRef.current = "idle";
          setDuelPhase("idle");
        }
      }, 1450);
    },
    [clearTimers, conclude, furnitureId, kind, onSendMatchEvent, pushCallout, schedule, soundEngine, table.myId],
  );

  const resolveRoundAsHost = useCallback(() => {
    if (!isHostRef.current || finishedRef.current || phaseRef.current === "round_over") return;
    const list = Array.from(reactionsMapRef.current.values());
    list.sort((a, b) => {
      if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
      return a.ms - b.ms;
    });
    const winner = list[0];
    const nextWins: [number, number, number] = [winsRef.current[0], winsRef.current[1], winsRef.current[2]];
    let winnerSeat = -1;
    if (winner && !winner.falseStart) {
      winnerSeat = winner.seatIndex;
      nextWins[winner.seatIndex] = (nextWins[winner.seatIndex] ?? 0) + 1;
    }
    applyRoundResult(winnerSeat, nextWins, true);
  }, [applyRoundResult]);

  const recordReaction = useCallback(
    (reaction: DuelReaction) => {
      const targetRound = roundRef.current;
      if (reactionsMapRef.current.has(reaction.seatIndex)) return;
      reactionsMapRef.current.set(reaction.seatIndex, reaction);
      const list = Array.from(reactionsMapRef.current.values());
      list.sort((a, b) => {
        if (a.falseStart !== b.falseStart) return a.falseStart ? 1 : -1;
        return a.ms - b.ms;
      });
      setRoundResults(list);

      const activeCount = slotsRef.current.filter((s) => s.kind !== "empty").length;
      if (isHostRef.current) {
        if (list.length >= Math.max(2, activeCount)) {
          resolveRoundAsHost();
        } else if (!reaction.falseStart) {
          schedule(() => {
            if (roundRef.current === targetRound && phaseRef.current !== "round_over") {
              resolveRoundAsHost();
            }
          }, 1250);
        }
      }
    },
    [resolveRoundAsHost, schedule],
  );

  const startRound = useCallback(
    (nextRound: number, forcedDelayMs?: number) => {
      if (finishedRef.current || tablePhaseRef.current !== "playing") return;
      clearTimers();
      roundRef.current = nextRound;
      reactionsMapRef.current = new Map();
      setRoundResults([]);
      myReactedRoundRef.current = 0;
      setPlungerDown(false);
      setMyFault(false);
      phaseRef.current = "waiting";
      setDuelPhase("waiting");

      const fireDelay = forcedDelayMs ?? Math.round(1450 + Math.random() * 2150);
      expectedDrawAtRef.current = performance.now() + fireDelay;

      if (isHostRef.current && forcedDelayMs === undefined) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "duel_round",
          senderId: table.myId,
          matchId: matchIdRef.current,
          round: nextRound,
          fireAtOffsetMs: fireDelay,
          wins: [winsRef.current[0], winsRef.current[1], winsRef.current[2]],
        });

        for (const seat of slotsRef.current) {
          if (seat.kind !== "bot") continue;
          if (fireDelay > 1700 && Math.random() < 0.12) {
            const earlyOffset = Math.max(450, Math.round(fireDelay - (240 + Math.random() * 440)));
            schedule(() => {
              if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "waiting") return;
              onSendMatchEvent?.(furnitureId, kind, {
                type: "duel_react",
                senderId: table.myId,
                matchId: matchIdRef.current,
                round: nextRound,
                seatIndex: seat.index,
                ms: 9999,
                falseStart: true,
              });
              recordReaction({
                seatIndex: seat.index,
                name: seat.name,
                ms: 9999,
                falseStart: true,
              });
            }, earlyOffset);
          }
        }
      }

      schedule(() => {
        if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "waiting") {
          return;
        }
        drawAtRef.current = performance.now();
        phaseRef.current = "draw";
        setDuelPhase("draw");
        soundEngine.playArcadeCoin();

        if (isHostRef.current) {
          for (const seat of slotsRef.current) {
            if (seat.kind !== "bot") continue;
            if (reactionsMapRef.current.has(seat.index)) continue;
            const slipUp = Math.random() < 0.14;
            const botMs = slipUp
              ? Math.round(510 + Math.random() * 75)
              : Math.round(210 + Math.random() * 280);
            schedule(() => {
              if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "draw") return;
              onSendMatchEvent?.(furnitureId, kind, {
                type: "duel_react",
                senderId: table.myId,
                matchId: matchIdRef.current,
                round: nextRound,
                seatIndex: seat.index,
                ms: botMs,
                falseStart: false,
              });
              recordReaction({
                seatIndex: seat.index,
                name: seat.name,
                ms: botMs,
                falseStart: false,
              });
            }, botMs);
          }

          schedule(() => {
            if (roundRef.current === nextRound && phaseRef.current === "draw") {
              resolveRoundAsHost();
            }
          }, 2400);
        }
      }, fireDelay);
    },
    [clearTimers, furnitureId, kind, onSendMatchEvent, recordReaction, resolveRoundAsHost, schedule, soundEngine, table.myId],
  );

  startRoundRef.current = startRound;

  useEffect(() => {
    registerSnapshotProvider(() => ({
      duelPhase: phaseRef.current,
      round: roundRef.current,
      remainingDrawMs:
        phaseRef.current === "waiting" ? Math.max(0, Math.round(expectedDrawAtRef.current - performance.now())) : 0,
      wins: [winsRef.current[0], winsRef.current[1], winsRef.current[2]],
      roundResults: Array.from(reactionsMapRef.current.values()).map((r) => ({
        seatIndex: r.seatIndex,
        name: r.name,
        ms: r.ms,
        falseStart: r.falseStart,
      })),
    }));
    registerSnapshotApplier((snap) => {
      clearTimers();
      finishedRef.current = false;
      setDoneSummary(null);
      clearCallout();
      const pRaw = readString(snap, "duelPhase");
      const nextPhase: DuelPhase =
        pRaw === "waiting" || pRaw === "draw" || pRaw === "round_over" ? pRaw : "idle";
      const rNum = Math.trunc(readNumber(snap, "round") ?? 1);
      const remMs = Math.max(0, Math.trunc(readNumber(snap, "remainingDrawMs") ?? 0));
      const wArr = readNumberArray(snap, "wins");
      const nextWins: [number, number, number] =
        wArr && wArr.length === 3 ? [wArr[0] ?? 0, wArr[1] ?? 0, wArr[2] ?? 0] : [0, 0, 0];
      const list = parseDuelReactions(snap.roundResults);
      roundRef.current = rNum;
      phaseRef.current = nextPhase;
      winsRef.current = nextWins;
      reactionsMapRef.current = new Map(list.map((r) => [r.seatIndex, r]));
      setDuelPhase(nextPhase);
      setWins(nextWins);
      setRoundResults(list);
      setPlungerDown(false);
      setMyFault(false);
      if (nextPhase === "waiting" && remMs > 0) {
        schedule(() => {
          if (!finishedRef.current && roundRef.current === rNum && phaseRef.current === "waiting") {
            drawAtRef.current = performance.now();
            phaseRef.current = "draw";
            setDuelPhase("draw");
            soundEngine.playArcadeCoin();
          }
        }, remMs);
      }
    });
  }, [clearCallout, clearTimers, registerSnapshotApplier, registerSnapshotProvider, schedule, soundEngine]);

  useEffect(() => {
    clearTimers();
    if (table.phase === "lobby") {
      finishedRef.current = false;
      winsRef.current = [0, 0, 0];
      bestMsRef.current = 9999;
      roundRef.current = 1;
      phaseRef.current = "idle";
      reactionsMapRef.current = new Map();
      setWins([0, 0, 0]);
      setRoundResults([]);
      setDuelPhase("idle");
      setPlungerDown(false);
      setMyFault(false);
      setDoneSummary(null);
      clearCallout();
      return;
    }

    if (table.phase === "playing" && (!table.isSpectator || table.isMatchHost)) {
      finishedRef.current = false;
      winsRef.current = [0, 0, 0];
      bestMsRef.current = 9999;
      roundRef.current = 1;
      phaseRef.current = "idle";
      reactionsMapRef.current = new Map();
      setWins([0, 0, 0]);
      setRoundResults([]);
      setDuelPhase("idle");
      setPlungerDown(false);
      setMyFault(false);
      setDoneSummary(null);
      clearCallout();

      if (table.isMatchHost) {
        schedule(() => {
          if (phaseRef.current === "idle" && roundRef.current === 1 && tablePhaseRef.current === "playing") {
            startRoundRef.current(1);
          }
        }, 480);
      }
    }

    return () => clearTimers();
  }, [clearCallout, clearTimers, schedule, table.isMatchHost, table.isSpectator, table.matchId, table.phase]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;
      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === table.myId) continue;
      const evMatchId = readNumber(ev.payload, "matchId");
      if (evMatchId !== null && Math.trunc(evMatchId) !== matchIdRef.current) continue;

      const type = readString(ev.payload, "type");
      if (type === "duel_round" && !isHostRef.current) {
        const evRound = readNumber(ev.payload, "round");
        const offsetMs = readNumber(ev.payload, "fireAtOffsetMs");
        const evWins = readNumberArray(ev.payload, "wins");
        if (evWins && evWins.length === 3) {
          winsRef.current = [evWins[0] ?? 0, evWins[1] ?? 0, evWins[2] ?? 0];
          setWins([winsRef.current[0], winsRef.current[1], winsRef.current[2]]);
        }
        if (evRound !== null && offsetMs !== null) {
          startRound(Math.trunc(evRound), clamp(Math.trunc(offsetMs), 600, 4200));
        }
      } else if (type === "duel_react") {
        const evRound = readNumber(ev.payload, "round");
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const ms = readNumber(ev.payload, "ms");
        const falseStart = readBoolean(ev.payload, "falseStart");
        if (evRound === null || seatIndex === null || ms === null || falseStart === null) continue;
        if (Math.trunc(evRound) !== roundRef.current) continue;
        const si = Math.trunc(seatIndex);
        if (si < 0 || si > 2) continue;
        if (mySeatRef.current !== null && si === mySeatRef.current) continue;
        recordReaction({
          seatIndex: si,
          name: slotsRef.current[si]?.name || `Seat ${si + 1}`,
          ms: Math.trunc(ms),
          falseStart,
        });
      } else if (type === "duel_result" && !isHostRef.current) {
        const winnerSeat = readNumber(ev.payload, "winnerSeat");
        const evWins = readNumberArray(ev.payload, "wins");
        if (winnerSeat !== null && evWins && evWins.length === 3) {
          applyRoundResult(
            Math.trunc(winnerSeat),
            [evWins[0] ?? 0, evWins[1] ?? 0, evWins[2] ?? 0],
            false,
          );
        }
      }
    }
  }, [applyRoundResult, furnitureId, kind, matchEvents, recordReaction, startRound, table.myId]);

  const handlePlungerStrike = useCallback(() => {
    if (tablePhaseRef.current !== "playing" || isSpectatorRef.current || finishedRef.current) return;
    const mine = mySeatRef.current;
    if (mine === null) return;
    const currentPhase = phaseRef.current;
    const currentRound = roundRef.current;
    if (currentPhase !== "waiting" && currentPhase !== "draw") return;
    if (myReactedRoundRef.current === currentRound) return;

    soundEngine.unlock();
    myReactedRoundRef.current = currentRound;
    setPlungerDown(true);

    if (currentPhase === "waiting") {
      setMyFault(true);
      soundEngine.playQteMiss();
      pushCallout("FAULT", "miss");
      onSendMatchEvent?.(furnitureId, kind, {
        type: "duel_react",
        senderId: table.myId,
        matchId: matchIdRef.current,
        round: currentRound,
        seatIndex: mine,
        ms: 9999,
        falseStart: true,
      });
      recordReaction({
        seatIndex: mine,
        name: slotsRef.current[mine]?.name || "Player",
        ms: 9999,
        falseStart: true,
      });
      return;
    }

    const ms = Math.max(1, Math.round(performance.now() - drawAtRef.current));
    bestMsRef.current = Math.min(bestMsRef.current, ms);
    soundEngine.playQteHit(4);
    onSendMatchEvent?.(furnitureId, kind, {
      type: "duel_react",
      senderId: table.myId,
      matchId: matchIdRef.current,
      round: currentRound,
      seatIndex: mine,
      ms,
      falseStart: false,
    });
    recordReaction({
      seatIndex: mine,
      name: slotsRef.current[mine]?.name || "Player",
      ms,
      falseStart: false,
    });
  }, [furnitureId, kind, onSendMatchEvent, pushCallout, recordReaction, soundEngine, table.myId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        if (tablePhaseRef.current === "playing" && !isSpectatorRef.current && !finishedRef.current) {
          e.preventDefault();
          e.stopPropagation();
          handlePlungerStrike();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [handlePlungerStrike, onClose]);

  const activeSeats = table.slots.filter((s) => s.kind !== "empty");
  const displaySeats = activeSeats.length >= 2 ? activeSeats : table.slots;
  const myReaction = table.mySeatIndex !== null
    ? roundResults.find((r) => r.seatIndex === table.mySeatIndex)
    : undefined;
  const plungerLabel =
    duelPhase === "draw"
      ? myReaction
        ? `${myReaction.ms} ms`
        : "DRAW"
      : myFault
        ? "FAULT"
        : duelPhase === "waiting"
          ? "HOLD"
          : duelPhase === "round_over"
            ? roundResults[0] && !roundResults[0].falseStart
              ? `${roundResults[0].ms} ms`
              : "HOLD"
            : "READY";

  const canPress =
    table.phase === "playing" &&
    !table.isSpectator &&
    !doneSummary &&
    (duelPhase === "waiting" || duelPhase === "draw") &&
    !plungerDown;

  return (
    <GameShell
      label="Quick Draw"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <TableDoneActions
          isSpectator={table.isSpectator}
          onRematch={table.startMatch}
          onLobby={table.returnToLobby}
        />
      }
      onEndGame={table.phase === "playing" && !table.isSpectator ? table.returnToLobby : undefined}
      onClose={onClose}
      hud={
        <>
          {displaySeats.map((seat) => {
            const isSelf = seat.kind === "human" && seat.id === table.myId;
            return (
              <span key={seat.index} className="qte-hud-pair">
                <span className={`qte-hud-name ${isSelf ? "" : "is-rival"}`}>
                  {seat.kind === "empty" ? `Seat ${seat.index + 1}` : seat.name}
                </span>
                <span className="qte-hud-score">{wins[seat.index] ?? 0}</span>
              </span>
            );
          })}
          {table.isSpectator && <SpectatorHudTag />}
        </>
      }
    >
      {table.phase === "lobby" && subGameSwitcher}
      <div className="qte-scene qte-qd-scene">
        <div className={`qte-qd-deck ${impactClass} is-phase-${duelPhase}`}>
          <div className="qte-qd-grain" aria-hidden="true" />
          <div className="qte-qd-brass-inlay" aria-hidden="true" />

          <div className={`qte-qd-plaques is-cols-${displaySeats.length}`}>
            {displaySeats.map((seat) => {
              const isSelf = seat.kind === "human" && seat.id === table.myId;
              const res = roundResults.find((r) => r.seatIndex === seat.index);
              const isRoundWinner =
                duelPhase === "round_over" &&
                roundResults[0]?.seatIndex === seat.index &&
                !roundResults[0].falseStart;
              return (
                <div
                  key={seat.index}
                  className={`qte-qd-plaque ${isSelf ? "is-self" : ""} ${
                    res?.falseStart ? "is-fault" : ""
                  } ${isRoundWinner ? "is-winner" : ""}`}
                >
                  <span className="qte-qd-plaque-name">
                    {seat.kind === "empty" ? `Seat ${seat.index + 1}` : seat.name}
                  </span>
                  <span className="qte-qd-studs" aria-hidden="true">
                    {DUEL_STUDS.map((stud) => (
                      <span
                        key={stud}
                        className={`qte-qd-stud ${stud < (wins[seat.index] ?? 0) ? "is-lit" : ""}`}
                      />
                    ))}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="qte-qd-plunger-bay">
            <div
              className={`qte-qd-bezel ${duelPhase === "draw" ? "is-armed" : ""} ${
                myFault ? "is-fault" : ""
              }`}
            >
              <button
                type="button"
                className={`qte-qd-plunger ${duelPhase === "draw" ? "is-armed" : ""} ${
                  plungerDown ? "is-pressed" : ""
                } ${myFault ? "is-fault" : ""}`}
                disabled={!canPress}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePlungerStrike();
                }}
                aria-label={plungerLabel}
              >
                <span className="qte-qd-plunger-face">
                  <span className="qte-qd-plunger-label">{plungerLabel}</span>
                </span>
              </button>
            </div>
          </div>

          <div className="qte-qd-readout" aria-live="polite">
            {roundResults.map((res, idx) => (
              <span
                key={res.seatIndex}
                className={`qte-qd-readout-item ${
                  idx === 0 && !res.falseStart ? "is-winner" : ""
                } ${res.falseStart ? "is-fault" : ""}`}
              >
                <span className="qte-qd-readout-name">{res.name}</span>
                <span className="qte-qd-readout-val">
                  {res.falseStart ? "FAULT" : `${res.ms} ms`}
                </span>
              </span>
            ))}
          </div>

          {table.phase === "lobby" && (
            <TableLobbyOverlay
              slots={table.slots}
              seatLabels={PARTY_SEAT_LABELS}
              myId={table.myId}
              filledCount={table.filledCount}
              onTakeSlot={table.takeSlot}
              onLeaveSlot={table.leaveSlot}
              onToggleReady={table.toggleReady}
              onAddBot={table.addBot}
              onRemoveBot={table.removeBot}
              onStart={table.startMatch}
            />
          )}
        </div>
        <div className="qte-floor-shadow qte-qd-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

function isEditableElement(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

const MEMORY_TARGET_WINS = 3;
const MEMORY_TILES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const MEMORY_STUDS: readonly number[] = [0, 1, 2];
const MEMORY_PAD_RGB: readonly string[] = [
  "245, 178, 72",
  "246, 224, 152",
  "94, 158, 232",
  "74, 198, 148",
  "228, 114, 92",
  "218, 144, 78",
  "72, 186, 188",
  "178, 124, 214",
  "236, 196, 96",
];

function generatePattern(length: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i += 1) {
    let next = Math.floor(Math.random() * 9);
    if (i > 0 && next === out[i - 1]) {
      next = (next + 1 + Math.floor(Math.random() * 8)) % 9;
    }
    out.push(next);
  }
  return out;
}

function parseMemoryProgress(raw: unknown): [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] {
  const fallback: [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] = [
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
  ];
  if (!Array.isArray(raw) || raw.length !== 3) return fallback;
  const out: MemorySeatProgress[] = [];
  for (let i = 0; i < 3; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      out.push({ step: 0, done: false, fault: false });
      continue;
    }
    const rec = item as Record<string, unknown>;
    out.push({
      step: typeof rec.step === "number" ? Math.trunc(rec.step) : 0,
      done: typeof rec.done === "boolean" ? rec.done : false,
      fault: typeof rec.fault === "boolean" ? rec.fault : false,
    });
  }
  return [out[0]!, out[1]!, out[2]!];
}

function PartyMemoryBoard(props: PartyBoardProps) {
  const {
    furnitureId,
    kind,
    table,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSwitcher,
    registerSnapshotProvider,
    registerSnapshotApplier,
  } = props;

  const [memPhase, setMemPhase] = useState<MemoryPhase>("idle");
  const [pattern, setPattern] = useState<readonly number[]>([]);
  const [showingStep, setShowingStep] = useState(-1);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [flashTile, setFlashTile] = useState<{ readonly tile: number; readonly tone: "good" | "miss" } | null>(null);
  const [scores, setScores] = useState<readonly [number, number, number]>([0, 0, 0]);
  const [progress, setProgress] = useState<
    readonly [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress]
  >([
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
  ]);
  const [statusLabel, setStatusLabel] = useState("READY");
  const [doneSummary, setDoneSummary] = useState<string | null>(null);
  const { callout, impactClass, pushCallout, clearCallout } = useCallout();
  const { clearTimers, schedule } = useMatchTimers();
  const { clearTimers: clearShowingTimers, schedule: scheduleShowing } = useMatchTimers();
  const flashTimerRef = useRef<number | null>(null);

  const clearFlash = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setFlashTile(null);
  }, []);

  const triggerFlash = useCallback((tile: number, tone: "good" | "miss", durationMs: number) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashTile({ tile, tone });
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlashTile(null);
    }, durationMs);
  }, []);

  const slotsRef = useRef(table.slots);
  slotsRef.current = table.slots;
  const tablePhaseRef = useRef(table.phase);
  tablePhaseRef.current = table.phase;
  const mySeatRef = useRef(table.mySeatIndex);
  mySeatRef.current = table.mySeatIndex;
  const isHostRef = useRef(table.isMatchHost);
  isHostRef.current = table.isMatchHost;
  const isSpectatorRef = useRef(table.isSpectator);
  isSpectatorRef.current = table.isSpectator;
  const matchIdRef = useRef(table.matchId);
  matchIdRef.current = table.matchId;

  const finishedRef = useRef(false);
  const phaseRef = useRef<MemoryPhase>("idle");
  const lastTileShownRef = useRef(false);
  const roundRef = useRef(1);
  const patternRef = useRef<readonly number[]>([]);
  const scoresRef = useRef<[number, number, number]>([0, 0, 0]);
  const progressRef = useRef<[MemorySeatProgress, MemorySeatProgress, MemorySeatProgress]>([
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
    { step: 0, done: false, fault: false },
  ]);
  const lastProcessedEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  const conclude = useCallback(
    (finalScores: readonly [number, number, number], winnerSeat: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      clearShowingTimers();
      table.markEnded();
      const winnerName = slotsRef.current[winnerSeat]?.name || "Player";
      const summary = `${winnerName} wins (${finalScores[winnerSeat] ?? 3})`;
      setDoneSummary(summary);

      const mine = mySeatRef.current;
      if (isSpectatorRef.current || mine === null) {
        soundEngine.playSlotWin();
        return;
      }

      const won = winnerSeat === mine;
      if (won) {
        soundEngine.playSlotWin();
      } else {
        soundEngine.playQteMiss();
      }
      onFinish(furnitureId, (finalScores[mine] ?? 0) * 15, won, summary);
    },
    [clearShowingTimers, clearTimers, furnitureId, onFinish, soundEngine, table.markEnded],
  );

  const startRoundRef = useRef<(nextRound: number, forcedPattern?: readonly number[]) => void>(() => {});

  const finishRound = useCallback(
    (winnerSeat: number, nextScores: readonly [number, number, number], broadcast: boolean) => {
      if (finishedRef.current || phaseRef.current === "round_over") return;
      clearTimers();
      clearShowingTimers();
      lastTileShownRef.current = false;
      phaseRef.current = "round_over";
      setMemPhase("round_over");
      setLitTile(null);
      setShowingStep(-1);
      scoresRef.current = [nextScores[0], nextScores[1], nextScores[2]];
      setScores([nextScores[0], nextScores[1], nextScores[2]]);

      if (broadcast && isHostRef.current) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_result",
          senderId: table.myId,
          matchId: matchIdRef.current,
          round: roundRef.current,
          winnerSeat,
          scores: [nextScores[0], nextScores[1], nextScores[2]],
        });
      }

      const mine = mySeatRef.current;
      if (winnerSeat >= 0 && winnerSeat <= 2) {
        const winnerName = slotsRef.current[winnerSeat]?.name || "Player";
        setStatusLabel(`${winnerName} +1`);
        if (mine !== null && winnerSeat === mine) {
          soundEngine.playQteHit(5);
          pushCallout("Clean!", "perfect");
        } else {
          if (mine === null) {
            soundEngine.playQteHit(3);
          } else {
            soundEngine.playQteMiss();
          }
          pushCallout(`${winnerName} +1`, mine === null ? "good" : "miss");
        }
      } else {
        setStatusLabel("FAULT");
        pushCallout("Fault", "miss");
      }

      const matchWinner = nextScores.findIndex((s) => s >= MEMORY_TARGET_WINS);
      if (matchWinner >= 0) {
        schedule(() => conclude(nextScores, matchWinner), 1000);
        return;
      }

      const nextRound = roundRef.current + 1;
      schedule(() => {
        if (isHostRef.current && tablePhaseRef.current === "playing") {
          startRoundRef.current(nextRound);
        }
      }, 1400);
    },
    [clearShowingTimers, clearTimers, conclude, furnitureId, kind, onSendMatchEvent, pushCallout, schedule, soundEngine, table.myId],
  );

  const updateSeatProgress = useCallback(
    (seatIndex: number, nextProg: MemorySeatProgress) => {
      if (!canApplyMemoryProgress(phaseRef.current) || finishedRef.current) return;
      if (seatIndex < 0 || seatIndex > 2) return;
      const cur = progressRef.current;
      const updated: [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] = [
        seatIndex === 0 ? nextProg : cur[0],
        seatIndex === 1 ? nextProg : cur[1],
        seatIndex === 2 ? nextProg : cur[2],
      ];
      progressRef.current = updated;
      setProgress(updated);

      if (isHostRef.current) {
        if (nextProg.done) {
          const nextScores: [number, number, number] = [
            scoresRef.current[0],
            scoresRef.current[1],
            scoresRef.current[2],
          ];
          nextScores[seatIndex] = (nextScores[seatIndex] ?? 0) + 1;
          finishRound(seatIndex, nextScores, true);
        } else {
          const active = slotsRef.current.filter((s) => s.kind !== "empty");
          const allFaulted = active.length > 0 && active.every((s) => updated[s.index]?.fault === true);
          if (allFaulted) {
            finishRound(-1, scoresRef.current, true);
          }
        }
      }
    },
    [finishRound],
  );

  const scheduleBotStepRef = useRef<(seatIndex: number, round: number, step: number) => void>(() => {});

  const scheduleBotStep = useCallback(
    (seatIndex: number, round: number, step: number) => {
      const delay = Math.round(380 + Math.random() * 270);
      schedule(() => {
        if (finishedRef.current || roundRef.current !== round || phaseRef.current !== "racing") return;
        const patLen = patternRef.current.length;
        const missChance = patLen >= 4 ? 0.14 : 0.06;
        if (Math.random() < missChance) {
          const prog: MemorySeatProgress = { step, done: false, fault: true };
          onSendMatchEvent?.(furnitureId, kind, {
            type: "memory_progress",
            senderId: table.myId,
            matchId: matchIdRef.current,
            round,
            seatIndex,
            step,
            done: false,
            fault: true,
          });
          updateSeatProgress(seatIndex, prog);
          return;
        }
        const nextStep = step + 1;
        const done = nextStep >= patLen;
        const prog: MemorySeatProgress = { step: nextStep, done, fault: false };
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_progress",
          senderId: table.myId,
          matchId: matchIdRef.current,
          round,
          seatIndex,
          step: nextStep,
          done,
          fault: false,
        });
        updateSeatProgress(seatIndex, prog);
        if (!done) {
          scheduleBotStepRef.current(seatIndex, round, nextStep);
        }
      }, delay);
    },
    [furnitureId, kind, onSendMatchEvent, schedule, table.myId, updateSeatProgress],
  );

  scheduleBotStepRef.current = scheduleBotStep;

  const enterRacing = useCallback(
    (targetRound: number, playCue: boolean) => {
      if (finishedRef.current || roundRef.current !== targetRound || phaseRef.current !== "showing") return;
      clearShowingTimers();
      phaseRef.current = "racing";
      setMemPhase("racing");
      setLitTile(null);
      setShowingStep(-1);
      setStatusLabel("PLAY");
      if (playCue) {
        soundEngine.playArcadeCoin();
      }
      if (isHostRef.current) {
        for (const seat of slotsRef.current) {
          if (seat.kind !== "bot") continue;
          scheduleBotStep(seat.index, targetRound, 0);
        }
      }
    },
    [clearShowingTimers, scheduleBotStep, soundEngine],
  );

  const startRound = useCallback(
    (nextRound: number, forcedPattern?: readonly number[]) => {
      if (finishedRef.current || tablePhaseRef.current !== "playing") return;
      clearTimers();
      clearShowingTimers();
      clearFlash();
      lastTileShownRef.current = false;
      roundRef.current = nextRound;
      const len = Math.min(6, 2 + nextRound);
      const nextPattern = forcedPattern ?? generatePattern(len);
      patternRef.current = nextPattern;
      setPattern(nextPattern);
      const freshProg: [MemorySeatProgress, MemorySeatProgress, MemorySeatProgress] = [
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
      ];
      progressRef.current = freshProg;
      setProgress(freshProg);
      phaseRef.current = "showing";
      setMemPhase("showing");
      setLitTile(null);
      setShowingStep(-1);
      setStatusLabel("WATCH");

      if (isHostRef.current && !forcedPattern) {
        onSendMatchEvent?.(furnitureId, kind, {
          type: "memory_round",
          senderId: table.myId,
          matchId: matchIdRef.current,
          round: nextRound,
          pattern: Array.from(nextPattern),
          scores: [scoresRef.current[0], scoresRef.current[1], scoresRef.current[2]],
        });
      }

      const showSchedule = getMemoryShowSchedule(nextPattern.length);
      showSchedule.steps.forEach((step, idx) => {
        const tile = nextPattern[idx]!;
        const isLast = idx === showSchedule.steps.length - 1;
        scheduleShowing(() => {
          if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "showing") return;
          setLitTile(tile);
          setShowingStep(idx);
          if (isLast) {
            lastTileShownRef.current = true;
          }
          soundEngine.playSynthChord(tile % 4);
        }, step.litAtMs);

        if (!isLast) {
          scheduleShowing(() => {
            if (finishedRef.current || roundRef.current !== nextRound || phaseRef.current !== "showing") return;
            setLitTile(null);
          }, step.offAtMs);
        }
      });

      scheduleShowing(() => {
        enterRacing(nextRound, true);
      }, showSchedule.racingAtMs);
    },
    [clearFlash, clearShowingTimers, clearTimers, enterRacing, furnitureId, kind, onSendMatchEvent, scheduleShowing, soundEngine, table.myId],
  );

  startRoundRef.current = startRound;

  useEffect(() => {
    registerSnapshotProvider(() => ({
      memPhase: phaseRef.current,
      round: roundRef.current,
      scores: [scoresRef.current[0], scoresRef.current[1], scoresRef.current[2]],
      pattern: Array.from(patternRef.current),
      progress: progressRef.current.map((p) => ({
        step: p.step,
        done: p.done,
        fault: p.fault,
      })),
    }));
    registerSnapshotApplier((snap) => {
      clearTimers();
      clearShowingTimers();
      clearFlash();
      finishedRef.current = false;
      setDoneSummary(null);
      clearCallout();
      const pRaw = readString(snap, "memPhase");
      const nextPhase: MemoryPhase =
        pRaw === "showing" || pRaw === "racing" || pRaw === "round_over" ? pRaw : "idle";
      const rNum = Math.trunc(readNumber(snap, "round") ?? 1);
      const scArr = readNumberArray(snap, "scores");
      const patArr = readNumberArray(snap, "pattern") ?? [];
      const nextScores: [number, number, number] =
        scArr && scArr.length === 3 ? [scArr[0] ?? 0, scArr[1] ?? 0, scArr[2] ?? 0] : [0, 0, 0];
      const nextProg = parseMemoryProgress(snap.progress);
      roundRef.current = rNum;
      phaseRef.current = nextPhase;
      lastTileShownRef.current = nextPhase === "racing";
      scoresRef.current = nextScores;
      patternRef.current = patArr;
      progressRef.current = nextProg;
      setMemPhase(nextPhase);
      setScores(nextScores);
      setPattern(patArr);
      setProgress(nextProg);
      setLitTile(null);
      setShowingStep(-1);
      setStatusLabel(nextPhase === "racing" ? "PLAY" : nextPhase === "showing" ? "WATCH" : "READY");
    });
  }, [clearCallout, clearFlash, clearShowingTimers, clearTimers, registerSnapshotApplier, registerSnapshotProvider]);

  useEffect(() => {
    clearTimers();
    clearShowingTimers();
    clearFlash();
    lastTileShownRef.current = false;
    if (table.phase === "lobby") {
      finishedRef.current = false;
      scoresRef.current = [0, 0, 0];
      roundRef.current = 1;
      phaseRef.current = "idle";
      patternRef.current = [];
      progressRef.current = [
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
      ];
      setScores([0, 0, 0]);
      setPattern([]);
      setProgress(progressRef.current);
      setMemPhase("idle");
      setLitTile(null);
      setShowingStep(-1);
      setStatusLabel("READY");
      setDoneSummary(null);
      clearCallout();
      return;
    }

    if (table.phase === "playing" && (!table.isSpectator || table.isMatchHost)) {
      finishedRef.current = false;
      scoresRef.current = [0, 0, 0];
      roundRef.current = 1;
      phaseRef.current = "idle";
      patternRef.current = [];
      progressRef.current = [
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
        { step: 0, done: false, fault: false },
      ];
      setScores([0, 0, 0]);
      setPattern([]);
      setProgress(progressRef.current);
      setMemPhase("idle");
      setLitTile(null);
      setShowingStep(-1);
      setDoneSummary(null);
      clearCallout();
      setStatusLabel("WATCH");
      if (table.isMatchHost) {
        schedule(() => startRoundRef.current(1), 380);
      }
    }

    return () => {
      clearTimers();
      clearShowingTimers();
      clearFlash();
    };
  }, [clearCallout, clearFlash, clearShowingTimers, clearTimers, schedule, table.isMatchHost, table.isSpectator, table.matchId, table.phase]);

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastProcessedEventIdRef.current) continue;
      lastProcessedEventIdRef.current = ev.id;
      if (ev.furnitureId !== furnitureId || ev.kind !== kind) continue;
      const senderId = readString(ev.payload, "senderId") ?? ev.actorId;
      if (senderId === table.myId) continue;
      const evMatchId = readNumber(ev.payload, "matchId");
      if (evMatchId !== null && Math.trunc(evMatchId) !== matchIdRef.current) continue;

      const type = readString(ev.payload, "type");
      if (type === "memory_round" && !isHostRef.current) {
        const round = readNumber(ev.payload, "round");
        const pat = readNumberArray(ev.payload, "pattern");
        const sc = readNumberArray(ev.payload, "scores");
        if (sc && sc.length === 3) {
          scoresRef.current = [sc[0] ?? 0, sc[1] ?? 0, sc[2] ?? 0];
          setScores([scoresRef.current[0], scoresRef.current[1], scoresRef.current[2]]);
        }
        if (round !== null && pat && pat.length > 0) {
          startRound(Math.trunc(round), pat.map((n) => clamp(Math.trunc(n), 0, 8)));
        }
      } else if (type === "memory_progress") {
        const round = readNumber(ev.payload, "round");
        const seatIndex = readNumber(ev.payload, "seatIndex");
        const step = readNumber(ev.payload, "step");
        const done = readBoolean(ev.payload, "done");
        const fault = readBoolean(ev.payload, "fault");
        if (round === null || seatIndex === null || step === null || done === null || fault === null) continue;
        if (Math.trunc(round) !== roundRef.current) continue;
        const si = Math.trunc(seatIndex);
        if (si < 0 || si > 2) continue;
        if (mySeatRef.current !== null && si === mySeatRef.current) continue;
        updateSeatProgress(si, { step: Math.trunc(step), done, fault });
      } else if (type === "memory_result" && !isHostRef.current) {
        const winnerSeat = readNumber(ev.payload, "winnerSeat");
        const sc = readNumberArray(ev.payload, "scores");
        if (winnerSeat !== null && sc && sc.length === 3) {
          finishRound(Math.trunc(winnerSeat), [sc[0] ?? 0, sc[1] ?? 0, sc[2] ?? 0], false);
        }
      }
    }
  }, [finishRound, furnitureId, kind, matchEvents, startRound, table.myId, updateSeatProgress]);

  const handleTileClick = useCallback(
    (tile: number) => {
      if (tablePhaseRef.current !== "playing" || isSpectatorRef.current || finishedRef.current) return;
      if (!canAcceptMemoryInput(phaseRef.current, lastTileShownRef.current)) return;
      if (phaseRef.current === "showing") {
        enterRacing(roundRef.current, false);
      }
      if (phaseRef.current !== "racing") return;
      const mineIdx = mySeatRef.current;
      if (mineIdx === null) return;
      const mine = progressRef.current[mineIdx];
      if (!mine) return;
      const result = evaluateMemoryTilePress(patternRef.current, mine, tile);
      if (!result) return;

      soundEngine.unlock();
      const { outcome, nextProgress } = result;
      if (outcome === "good") {
        triggerFlash(tile, "good", 180);
        soundEngine.playSynthChord(tile % 4);
      } else {
        triggerFlash(tile, "miss", 320);
        soundEngine.playQteMiss();
        pushCallout("Fault", "miss");
      }
      onSendMatchEvent?.(furnitureId, kind, {
        type: "memory_progress",
        senderId: table.myId,
        matchId: matchIdRef.current,
        round: roundRef.current,
        seatIndex: mineIdx,
        step: nextProgress.step,
        done: nextProgress.done,
        fault: nextProgress.fault,
      });
      updateSeatProgress(mineIdx, nextProgress);
    },
    [enterRacing, furnitureId, kind, onSendMatchEvent, pushCallout, soundEngine, table.myId, triggerFlash, updateSeatProgress],
  );

  const handleTileClickRef = useRef(handleTileClick);
  handleTileClickRef.current = handleTileClick;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.repeat || isEditableElement(e.target)) return;
      const tile = resolveMemoryTileFromKey(e);
      if (tile !== null && tablePhaseRef.current === "playing" && !isSpectatorRef.current) {
        e.preventDefault();
        e.stopPropagation();
        handleTileClickRef.current(tile);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const activeSeats = table.slots.filter((s) => s.kind !== "empty");
  const displaySeats = activeSeats.length >= 2 ? activeSeats : table.slots;
  const myProg = table.mySeatIndex !== null ? progress[table.mySeatIndex] : undefined;
  const seqLength = Math.max(3, pattern.length);
  const seqDots = Array.from({ length: seqLength }, (_, idx) => idx);

  return (
    <GameShell
      label="Pattern Race"
      callout={callout}
      doneSummary={doneSummary}
      doneActions={
        <TableDoneActions
          isSpectator={table.isSpectator}
          onRematch={table.startMatch}
          onLobby={table.returnToLobby}
        />
      }
      onEndGame={table.phase === "playing" && !table.isSpectator ? table.returnToLobby : undefined}
      onClose={onClose}
      hud={
        <>
          {displaySeats.map((seat) => {
            const isSelf = seat.kind === "human" && seat.id === table.myId;
            return (
              <span key={seat.index} className="qte-hud-pair">
                <span className={`qte-hud-name ${isSelf ? "" : "is-rival"}`}>
                  {seat.kind === "empty" ? `Seat ${seat.index + 1}` : seat.name}
                </span>
                <span className="qte-hud-score">{scores[seat.index] ?? 0}</span>
              </span>
            );
          })}
          {table.isSpectator && <SpectatorHudTag />}
        </>
      }
    >
      {table.phase === "lobby" && subGameSwitcher}
      <div className="qte-scene qte-pr-scene">
        <div className={`qte-pr-console ${impactClass}`}>
          <div className="qte-pr-grain" aria-hidden="true" />

          <div className="qte-pr-lip">
            <div className="qte-pr-seq-dots" aria-hidden="true">
              {seqDots.map((idx) => {
                const isLitDot =
                  memPhase === "showing"
                    ? idx <= showingStep
                    : memPhase === "racing" && myProg !== undefined
                      ? idx < myProg.step
                      : false;
                const isActiveDot = memPhase === "showing" && idx === showingStep;
                return (
                  <span
                    key={idx}
                    className={`qte-pr-seq-dot ${isLitDot ? "is-lit" : ""} ${
                      isActiveDot ? "is-pulse" : ""
                    }`}
                  />
                );
              })}
            </div>
            <span className={`qte-pr-status is-phase-${memPhase}`}>{statusLabel}</span>
          </div>

          <div className="qte-pr-well">
            <div className="qte-pr-grid">
              {MEMORY_TILES.map((tile) => {
                const isLit = litTile === tile;
                const isFlashGood = flashTile?.tile === tile && flashTile.tone === "good";
                const isFlashMiss = flashTile?.tile === tile && flashTile.tone === "miss";
                const inputReady = canAcceptMemoryInput(
                  memPhase,
                  pattern.length > 0 && showingStep >= pattern.length - 1,
                );
                const clickable =
                  table.phase === "playing" &&
                  !table.isSpectator &&
                  inputReady &&
                  myProg !== undefined &&
                  !myProg.fault &&
                  !myProg.done &&
                  !doneSummary;
                const padStyle = {
                  "--pad-rgb": MEMORY_PAD_RGB[tile] ?? "245, 178, 72",
                } as CSSProperties;

                return (
                  <button
                    key={tile}
                    type="button"
                    disabled={!clickable}
                    style={padStyle}
                    className={`qte-pr-pad ${isLit ? "is-lit" : ""} ${
                      isFlashGood ? "is-good" : ""
                    } ${isFlashMiss ? "is-miss" : ""}`}
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const active = document.activeElement;
                      if (isEditableElement(active)) {
                        active.blur();
                      }
                      handleTileClick(tile);
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) {
                        handleTileClick(tile);
                      }
                    }}
                    aria-label={`Pad ${tile + 1}`}
                  >
                    <span className="qte-pr-pad-num">{tile + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`qte-pr-plaques is-cols-${displaySeats.length}`}>
            {displaySeats.map((seat) => {
              const isSelf = seat.kind === "human" && seat.id === table.myId;
              const p = progress[seat.index];
              const stepText =
                table.phase === "lobby"
                  ? ""
                  : p?.fault
                    ? "✕"
                    : p?.done
                      ? "✓"
                      : `${p?.step ?? 0}/${seqLength}`;
              return (
                <div
                  key={seat.index}
                  className={`qte-pr-plaque ${isSelf ? "is-self" : ""} ${
                    p?.fault ? "is-fault" : ""
                  } ${p?.done ? "is-done" : ""}`}
                >
                  <span className="qte-pr-plaque-name">
                    {seat.kind === "empty" ? `Seat ${seat.index + 1}` : seat.name}
                  </span>
                  <span className="qte-pr-plaque-meta">
                    {stepText && <span className="qte-pr-step">{stepText}</span>}
                    <span className="qte-qd-studs" aria-hidden="true">
                      {MEMORY_STUDS.map((stud) => (
                        <span
                          key={stud}
                          className={`qte-qd-stud ${stud < (scores[seat.index] ?? 0) ? "is-lit" : ""}`}
                        />
                      ))}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>

          {table.phase === "lobby" && (
            <TableLobbyOverlay
              slots={table.slots}
              seatLabels={PARTY_SEAT_LABELS}
              myId={table.myId}
              filledCount={table.filledCount}
              onTakeSlot={table.takeSlot}
              onLeaveSlot={table.leaveSlot}
              onToggleReady={table.toggleReady}
              onAddBot={table.addBot}
              onRemoveBot={table.removeBot}
              onStart={table.startMatch}
            />
          )}
        </div>
        <div className="qte-floor-shadow qte-pr-floor-shadow" aria-hidden="true" />
      </div>
    </GameShell>
  );
}

function PartyTableHub(props: MiniGameQTEProps) {
  const {
    game,
    soundEngine,
    selfId,
    matchEvents,
    subscribeRealtimeMatchEvent,
    onSendMatchEvent,
    onFinish,
    onClose,
  } = props;
  const partyKind: "meeting_table" | "sofa" = game.kind === "sofa" ? "sofa" : "meeting_table";

  const [subGame, setSubGame] = useState<PartySubGame>("duel");
  const subGameRef = useRef<PartySubGame>(subGame);
  subGameRef.current = subGame;

  const snapshotProviderRef = useRef<() => Record<string, unknown>>(() => ({}));
  const snapshotApplierRef = useRef<{
    subGame: PartySubGame;
    fn: (snap: Readonly<Record<string, unknown>>) => void;
  } | null>(null);
  const pendingSnapshotRef = useRef<{
    readonly subGame: PartySubGame;
    readonly snap: Readonly<Record<string, unknown>>;
  } | null>(null);

  const registerSnapshotProvider = useCallback((fn: () => Record<string, unknown>) => {
    snapshotProviderRef.current = fn;
  }, []);

  const registerSnapshotApplier = useCallback((fn: (snap: Readonly<Record<string, unknown>>) => void) => {
    const active = subGameRef.current;
    snapshotApplierRef.current = { subGame: active, fn };
    if (pendingSnapshotRef.current && pendingSnapshotRef.current.subGame === active) {
      const pending = pendingSnapshotRef.current.snap;
      pendingSnapshotRef.current = null;
      fn(pending);
    }
  }, []);

  const table = useTableMatch({
    furnitureId: game.furnitureId,
    kind: partyKind,
    seatCount: 3,
    selfId,
    playerName: game.playerName,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    getSubGame: () => subGameRef.current,
    onSyncSubGame: (incoming) => {
      if (isPartySubGame(incoming)) {
        subGameRef.current = incoming;
        setSubGame(incoming);
      }
    },
    getLiveSnapshot: () => snapshotProviderRef.current(),
    onApplyLiveSnapshot: (snap) => {
      const targetSub = subGameRef.current;
      if (snapshotApplierRef.current && snapshotApplierRef.current.subGame === targetSub) {
        pendingSnapshotRef.current = null;
        snapshotApplierRef.current.fn(snap);
      } else {
        pendingSnapshotRef.current = { subGame: targetSub, snap };
      }
    },
    onReturnToLobby: () => {
      pendingSnapshotRef.current = null;
    },
  });

  const lastSelectEventIdRef = useRef<number>(
    matchEvents && matchEvents.length > 0 ? Math.max(...matchEvents.map((e) => e.id)) : 0,
  );

  useEffect(() => {
    if (!matchEvents || matchEvents.length === 0) return;
    for (const ev of matchEvents) {
      if (ev.id <= lastSelectEventIdRef.current) continue;
      lastSelectEventIdRef.current = ev.id;
      if (ev.furnitureId !== game.furnitureId || ev.kind !== partyKind) continue;
      if (readString(ev.payload, "type") === "party_select") {
        const nextSub = readString(ev.payload, "subGame");
        if (nextSub && isPartySubGame(nextSub)) {
          subGameRef.current = nextSub;
          setSubGame(nextSub);
        }
      }
    }
  }, [game.furnitureId, matchEvents, partyKind]);

  const selectSubGame = (next: PartySubGame) => {
    if (next === subGame || table.phase !== "lobby") return;
    soundEngine.unlock();
    soundEngine.playKeyClick(0.7, "key");
    subGameRef.current = next;
    setSubGame(next);
    onSendMatchEvent?.(game.furnitureId, partyKind, {
      type: "party_select",
      subGame: next,
    });
  };

  const subGameSwitcher = (
    <div className="qte-party-switcher" onPointerDown={(e) => e.stopPropagation()}>
      <div className="qte-party-rocker" role="tablist" aria-label="Table games">
        {PARTY_SUBGAMES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={subGame === item.id}
            className={`qte-party-tab ${subGame === item.id ? "is-active" : ""}`}
            onClick={() => selectSubGame(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );

  const boardProps: PartyBoardProps = {
    furnitureId: game.furnitureId,
    kind: partyKind,
    table,
    soundEngine,
    matchEvents,
    onSendMatchEvent,
    onFinish,
    onClose,
    subGameSwitcher,
    registerSnapshotProvider,
    registerSnapshotApplier,
  };

  return subGame === "duel" ? <PartyDuelBoard {...boardProps} /> : <PartyMemoryBoard {...boardProps} />;
}

export function MiniGameQTE(props: MiniGameQTEProps) {
  const lbValue = useMemo(
    () => ({
      currentKind: props.game.kind,
      entries: props.leaderboard ?? [],
      allLeaderboards: props.allLeaderboards ?? {},
    }),
    [props.allLeaderboards, props.game.kind, props.leaderboard],
  );
  let content: ReactNode;
  switch (props.game.kind) {
    case "chess_table":
      content = <BlitzChessGame {...props} />;
      break;
    case "ping_pong":
      content = <PingPongGame {...props} />;
      break;
    case "synth_station":
      content = <SynthJamGame {...props} />;
      break;
    case "arcade":
      content = <ArcadeShooterGame {...props} />;
      break;
    case "meeting_table":
    case "sofa":
      content = <PartyTableHub {...props} />;
      break;
  }
  return <LeaderboardContext.Provider value={lbValue}>{content}</LeaderboardContext.Provider>;
}
