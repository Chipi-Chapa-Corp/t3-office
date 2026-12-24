import { describe, expect, it } from "vitest";
import { T3PreviewClient, withoutSecrets } from "./previewClient.ts";
import { T3Rpc } from "./rpc.ts";
import type { T3SocketHandle, T3Transport } from "./transport.ts";

function fakeT3(answer: (tag: string) => unknown) {
  const paths: string[] = [];
  const sent: string[] = [];
  const sockets: { say: (data: string | Uint8Array) => void; hangUp: () => void }[] = [];
  const transport: T3Transport = {
    request: async (_method, path) => ({ status: 200, headers: {}, body: new TextEncoder().encode(JSON.stringify({ ticket: path.split("/").at(-1) })) }),
    openWebSocket: async (path): Promise<T3SocketHandle> => {
      paths.push(path);
      const heard: ((data: string | Uint8Array) => void)[] = [];
      const closed: ((code: number, reason: string) => void)[] = [];
      const say = (data: string | Uint8Array) => heard.forEach((hear) => hear(data));
      sockets.push({ say, hangUp: () => closed.forEach((hear) => hear(1006, "")) });
      return {
        sendText: (data) => {
          sent.push(data);
          const { _tag, id, tag } = JSON.parse(data) as { _tag?: string; id: string; tag: string };
          if (_tag === "Request") say(JSON.stringify([{ _tag: "Exit", requestId: id, exit: answer(tag) }]));
        },
        sendBinary: () => undefined,
        close: () => undefined,
        onMessage: (hear) => heard.push(hear),
        onClose: (hear) => closed.push(hear),
        onError: () => undefined,
      };
    },
  };
  return { client: new T3PreviewClient(transport, new T3Rpc(transport)), paths, sent, sockets };
}

const session = (tabId: string, updatedAt: string, navStatus: unknown, more = {}) => ({ threadId: "t", tabId, navStatus, canGoBack: false, canGoForward: false, updatedAt, ...more });

describe("the pages a thread has open", () => {
  it("lists them newest first, without what an address may hide", async () => {
    const { client, paths } = fakeT3(() => ({
      _tag: "Success",
      value: {
        serverEpoch: "e",
        revision: 1,
        sessions: [
          session("old", "2026-12-24T10:00:00Z", { _tag: "Success", url: "https://ann:pass@shop.test/cart?token=secret#key", title: "Cart" }, { runtime: "server" }),
          session("new", "2026-12-24T11:00:00Z", { _tag: "Loading", url: "http://localhost:3000/?session=secret", title: "localhost:3000/?session=secret" }, { runtime: "desktop" }),
          session("blank", "2026-12-24T12:00:00Z", { _tag: "Idle" }),
        ],
      },
    }));
    const pages = await client.list("t");
    expect(pages.map(({ id, title, address, state, hasStream }) => [id, title, address, state, hasStream])).toEqual([
      ["new", "http://localhost:3000/", "http://localhost:3000/", "loading", false],
      ["old", "Cart", "https://shop.test/cart", "open", true],
    ]);
    expect(JSON.stringify(pages)).not.toMatch(/secret|pass|key/);
    await client.list("t");
    expect(paths).toHaveLength(1);
  });

  it("asks again on a new connection after the old one is gone", async () => {
    const { client, paths, sockets } = fakeT3(() => ({ _tag: "Success", value: { sessions: [] } }));
    await client.list("t");
    sockets[0]!.hangUp();
    await client.list("t");
    expect(paths).toHaveLength(2);
  });

  it("says so when T3 refuses", async () => {
    await expect(fakeT3(() => ({ _tag: "Failure", cause: {} })).client.list("t")).rejects.toThrow("rejected");
  });

  it("only ever looks, and gets the next picture when it asks", async () => {
    const { client, paths, sent, sockets } = fakeT3(() => ({}));
    const pictures: number[] = [];
    const watch = await client.watch("t", "tab", 480, ({ length }) => pictures.push(length), () => undefined);
    const query = new URL(paths[0]!, "http://t3").searchParams;
    expect([query.get("interactive"), query.get("wsTicket"), query.get("maxWidth")]).toEqual(["false", "media", "480"]);
    sockets[0]!.say(JSON.stringify({ type: "viewport" }));
    sockets[0]!.say(new Uint8Array(7));
    expect(pictures).toEqual([7]);
    expect(sent).toEqual([]);
    watch.next();
    expect(sent.map((data) => JSON.parse(data) as unknown)).toEqual([{ type: "ack" }]);
  });
});

it("keeps only the name of a local file, and nothing of what is no address", () => {
  expect([withoutSecrets("file:///home/ann/secret/report.html"), withoutSecrets("data:text/html,secret"), withoutSecrets("nonsense")]).toEqual(["report.html", "data:", ""]);
});
