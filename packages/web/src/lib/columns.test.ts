import { expect, it } from "vitest";
import { type Numbers, toColumns, toRows } from "./columns.ts";

const bytesOf = ({ buffer, byteOffset, byteLength }: Numbers) => new Uint8Array(buffer, byteOffset, byteLength);

it("puts every component next to itself, as the difference to the vertex before", () => {
  expect([...toColumns(Int16Array.of(10, -5, 12, -5, 11, 7), 2)]).toEqual([10, 2, -1, -5, 0, 12]);
});

it.each([
  ["floats with every special value", Float32Array.of(0, -0, 1.5, -1e-40, Infinity, -Infinity, NaN, 3e38, -3e38), 3],
  ["large corner numbers", Uint32Array.of(4294967295, 0, 4294967295, 1, 2147483648, 2147483647), 1],
  ["16 bits that wrap around", Int16Array.of(-32768, 32767, 32767, -32768, 0, -1, 1, 0), 4],
  ["8 bits that wrap around", Uint8Array.of(0, 255, 255, 0, 128, 127, 1, 254), 4],
  ["signed 8 bits", Int8Array.of(-128, 127, 127, -128), 2],
  ["a view into the middle of a buffer", new Uint16Array(Uint16Array.of(9, 9, 1, 2, 3, 4, 9).buffer, 4, 4), 2],
  ["nothing", new Float32Array(0), 3],
] as const)("gives back %s bit for bit", (_name, rows, width) => {
  const back = toRows(toColumns(rows as Numbers, width), width);
  expect(back.constructor).toBe(rows.constructor);
  expect(bytesOf(back)).toEqual(bytesOf(rows as Numbers));
});
