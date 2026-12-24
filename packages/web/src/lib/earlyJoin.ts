import type { ClientMessage, RoomIdentity } from "@t3-office/protocol";
import { buildWsUrl } from "./appUrl.ts";

interface EarlyJoin {
  readonly socket: WebSocket;
  takeMessages(): readonly MessageEvent[];
}

let earlyJoin: EarlyJoin | null = null;

export function joinMessage(identity: RoomIdentity, resumeMinigamesFrom?: number): ClientMessage {
  return {
    type: "join",
    name: identity.displayName.trim(),
    externalUserId: identity.externalUserId,
    voiceSource: identity.voiceSource,
    resumeMinigamesFrom,
  };
}

export function openRoomSocket(query = ""): WebSocket {
  const socket = new WebSocket(buildWsUrl(`/ws/room${query}`));
  socket.binaryType = "arraybuffer";
  return socket;
}

export function joinEarly(identity: RoomIdentity): void {
  const socket = openRoomSocket(`?join=${encodeURIComponent(JSON.stringify(joinMessage(identity)))}`);
  const received: MessageEvent[] = [];
  const keep = (event: MessageEvent) => void received.push(event);
  socket.addEventListener("message", keep);
  earlyJoin = {
    socket,
    takeMessages() {
      socket.removeEventListener("message", keep);
      return received;
    },
  };
}

export function takeEarlyJoin(): EarlyJoin | null {
  const taken = earlyJoin;
  earlyJoin = null;
  return taken && taken.socket.readyState <= WebSocket.OPEN ? taken : null;
}
