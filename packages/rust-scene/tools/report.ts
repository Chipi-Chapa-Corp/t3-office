import fs from "node:fs";
import { root } from "./browser.ts";

const rows = process.argv.slice(2).flatMap((name) => JSON.parse(fs.readFileSync(`${root}results/${name}.json`, "utf8")) as Record<string, number | string>[]);
const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2;
};
let noise = 1;
const random = () => (noise = (Math.imul(noise, 48271) >>> 0) % 2147483647) / 2147483647;
const interval = (values: readonly number[]) => {
  const medians = Array.from({ length: 4000 }, () => median(values.map(() => values[Math.floor(random() * values.length)]!))).sort((a, b) => a - b);
  return `${median(values).toFixed(2)} [${medians[100]!.toFixed(2)}, ${medians[3899]!.toFixed(2)}]`;
};

for (const view of new Set(rows.map((row) => row.view))) {
  const of = (engine: string, key: string) => rows.filter((row) => row.view === view && row.engine === engine && key in row).map((row) => row[key] as number);
  for (const key of ["p50", "p95", "gpu", "instructions", "gpuProcessInstructions"]) {
    const [main, twin, rust] = ["main", "twin", "rust"].map((engine) => of(engine, key)) as [number[], number[], number[]];
    if (main.length === 0) continue;
    const ratio = (above: number[], below: number[]) => interval(above.map((value, round) => value / below[round]!));
    console.log(`| ${view} | ${key} | ${interval(main)} | ${interval(twin)} | ${interval(rust)} | ${ratio(main, twin)} | ${ratio(twin, rust)} |`);
  }
}
