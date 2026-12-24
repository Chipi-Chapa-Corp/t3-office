import { readFileSync } from "node:fs";
import { raiseBuildings } from "./architecture.ts";
import { raiseBuildings as old } from "../world_old/architecture.ts";
import { Masonry } from "./masonry.ts";
const buildings = JSON.parse(readFileSync(new URL("../../../../../.lab/out/buildings.json", import.meta.url), "utf8"));
const count = (blocks: readonly { stone: { index: { length: number } } }[]) => blocks.reduce((sum, { stone }) => sum + stone.index.length / 6, 0);
const kinds: Record<string, number> = {};
for (const b of buildings) kinds[b.kind + ":" + (b.kind === "shop" ? b.style : "")] = (kinds[b.kind + ":" + (b.kind === "shop" ? b.style : "")] ?? 0) + 1;
console.log(JSON.stringify(kinds), "old", count(old(buildings, 0)), "new", count(raiseBuildings(buildings, 0)));
const by: Record<string, number> = {};
for (const b of buildings) { const n = count(raiseBuildings([b], 0)); const k = b.kind + ":" + b.style; by[k] = (by[k] ?? 0) + n; }
console.log(JSON.stringify(by));
const calls: Record<string, number> = {};
Error.stackTraceLimit = 6;
const cost: Record<string, (args: any[]) => number> = { relief: () => 5, box: () => 6, tube: (a) => a[6] * 2, quad: () => 1, upright: () => 1, archway: () => 16, beam: () => 3, walls: () => 4, pierced: (a) => 1 + a[1].reduce((s: number, o: any) => s + (o.arch ? 22 : 7), 0) };
for (const [name, weigh] of Object.entries(cost)) {
  const plain = (Masonry.prototype as any)[name];
  (Masonry.prototype as any)[name] = function (...args: any[]) {
    const caller = new Error().stack!.split("\n").slice(2).find((l) => !l.includes("masonry.ts"))!;
    const key = `${name} ${caller.trim().replace(/^at /, "").replace(/\(?file:.*\/world\//, "").replace(/:\d+\)?$/, "")}`;
    calls[key] = (calls[key] ?? 0) + weigh(args);
    return plain.apply(this, args);
  };
}
raiseBuildings(buildings, 0);
const total = Object.values(calls).reduce((a, b) => a + b);
console.log(total);
for (const [k, v] of Object.entries(calls).sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log(v, ((v / total) * 100).toFixed(1), k);
