import { expect, it } from "vitest";
import { reuseUnchanged } from "./reuseUnchanged.ts";

const thread = () => ({
  id: "t",
  messages: [
    { id: "a", text: "hello", attachments: [{ url: "1" }] },
    { id: "b", text: "wor", attachments: [] as { url: string }[] },
  ],
});

it("returns the previous value when nothing changed", () => {
  const previous = thread();
  expect(reuseUnchanged(previous, thread())).toBe(previous);
});

it("keeps the identity of every part except the streamed message", () => {
  const previous = thread();
  const next = thread();
  next.messages[1]!.text = "world";
  const merged = reuseUnchanged(previous, next);
  expect(merged).not.toBe(previous);
  expect(merged.messages[0]).toBe(previous.messages[0]);
  expect(merged.messages[1]).toEqual({ id: "b", text: "world", attachments: [] });
  expect(previous.messages[1]!.text).toBe("wor");
});

it.each([
  [[1, 2, 3], [1, 2]],
  [[1], [1, 2]],
  [{ a: 1, b: undefined }, { a: 1 }],
  [{ a: undefined }, { b: undefined }],
  [[], {}],
  [null, {}],
  [{ a: null }, { a: {} }],
  [undefined, []],
])("does not confuse %j with %j", (previous: unknown, next: unknown) => {
  const expected = structuredClone(next);
  const merged = reuseUnchanged(previous, next);
  expect(merged).not.toBe(previous);
  expect(merged).toStrictEqual(expected);
});
