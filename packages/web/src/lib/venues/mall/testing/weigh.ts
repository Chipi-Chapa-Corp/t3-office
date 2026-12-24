import { layGlass } from "../mallGlass.ts";
import { MALL_PROPS } from "../mallProps.ts";

const rows = Object.entries(MALL_PROPS).map(([name, make]) => {
  const started = performance.now();
  const { index, position } = make().build();
  let [low, high] = [Infinity, -Infinity];
  for (const value of position) [low, high] = [Math.min(low, value), Math.max(high, value)];
  return { name, corners: index.length, ms: Math.round(performance.now() - started), isInReach: low > -32767 && high < 32767 };
});
console.log(rows.sort((a, b) => b.corners - a.corners).map(({ name, corners, ms, isInReach }) => `${name} ${corners} ${ms}ms${isInReach ? "" : " TOO LARGE"}`).join("\n"));
console.log("total", rows.reduce((sum, { corners }) => sum + corners, 0), "glass", layGlass().index!.count);
