import { readFileSync } from "node:fs";
const { raiseBuildings } = await import(process.argv[2]!);
const buildings = JSON.parse(readFileSync(new URL("../../../../../.lab/out/buildings.json", import.meta.url), "utf8"));
const times: number[] = [];
for (let i = 0; i < 150; i += 1) { const from = performance.now(); raiseBuildings(buildings, 0); times.push(performance.now() - from); }
times.sort((a, b) => a - b);
console.log(process.argv[2], times[0]!.toFixed(1), times[15]!.toFixed(1), times[75]!.toFixed(1));
