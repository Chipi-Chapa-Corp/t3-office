import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { joinEarly } from "./earlyJoin.ts";
import { RoomClient } from "./roomClient.ts";

class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static opened: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  readonly sent: string[] = [];

  constructor(readonly url: string) {
    super();
    FakeSocket.opened.push(this);
  }

  send(message: string): void {
    this.sent.push(message);
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  refuse(): void {
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(new Event("close"));
  }

  receive(message: object): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
}

const PLAYER = { externalUserId: "discord:7", displayName: "Player", voiceSource: "discord" } as const;
const WELCOME = { type: "welcome" };

function connect() {
  const events: string[] = [];
  const client = new RoomClient({
    onOpen: () => events.push("open"),
    onMessage: (message) => events.push(message.type),
    onClose: () => events.push("close"),
  });
  client.connect();
  return events;
}

beforeEach(() => {
  FakeSocket.opened = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("window", { location: new URL("https://office.test/") });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

vi.mock("@t3-office/protocol", () => ({
  ServerMessageSchema: { safeParse: (data: unknown) => ({ success: true, data }) },
}));

it("hands over a welcome that arrived before the interface was ready", () => {
  joinEarly(PLAYER);
  const [socket] = FakeSocket.opened;
  socket!.open();
  expect(JSON.parse(new URL(socket!.url).searchParams.get("join")!)).toMatchObject({ type: "join", name: "Player", externalUserId: "discord:7" });
  socket!.receive(WELCOME);
  const events = connect();
  expect(events).toEqual(["open", "welcome"]);
  expect(FakeSocket.opened).toHaveLength(1);
});

it("reports the connection only with the welcome, so that nobody joins twice", () => {
  joinEarly(PLAYER);
  const [socket] = FakeSocket.opened;
  socket!.open();
  const events = connect();
  expect(events).toEqual([]);
  socket!.receive(WELCOME);
  expect(events).toEqual(["open", "welcome"]);
});

it("connects anew when the early connection was refused", () => {
  joinEarly(PLAYER);
  FakeSocket.opened[0]!.refuse();
  const events = connect();
  expect(FakeSocket.opened).toHaveLength(2);
  FakeSocket.opened[1]!.open();
  expect(events).toEqual(["open"]);
});
