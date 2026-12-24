import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const { chromium } = createRequire(path.resolve("packages/perf/package.json"))("playwright-core");
const what = new Set((process.argv[2] ?? "ride").split(","));
const out = path.resolve(".lab/out/mile");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.connectOverCDP(process.env.CDP);
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 1600, height: 900 });
page.on("pageerror", (e) => console.log("PAGEERR", (e.stack ?? e.message).slice(0, 900)));
page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !m.text().includes("400 (Bad")) console.log(m.type(), m.text().slice(0, 700)); });
const cdp = await context.newCDPSession(page);
try {
  await page.addInitScript(() => { localStorage.clear(); localStorage.setItem("t3-office:display-name", "City"); });
  const url = new URL(process.env.URL);
  url.hostname = "city.localhost";
  await page.goto(url.href, { timeout: 90_000 });
  await page.waitForFunction(() => window.__lab?.worldRef.current && window.__lab.localPosRef.current, null, { timeout: 90_000 });
  const opened = Date.now();
  await page.evaluate(() => {
    const L = window.__lab;
    window.__labMode = "day"; window.__labRain = "off"; window.__labWeather = { rain: 0, wet: 0, rainbow: 0 };
    const { ground } = L.exteriorRef.current.quarters[0] ?? { ground: { x0: 0, z0: 0 } };
    window.go = (x, z) => Object.assign(L.localPosRef.current, { x: (ground.x0 + 119 + x) / 0.04, y: (ground.z0 - 32 + z) / 0.04, vx: 0, vy: 0 });
    window.frames = [];
    let last = performance.now();
    const tick = (now) => { window.frames.push(now - last); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.state = () => L.exteriorRef.current.quarters.map((q) => [q.standing !== null, q.open !== null]);
    window.ride = (legs, speed) => new Promise((done) => {
      const log = []; let leg = 0; let [x, z] = legs[0]; let before = performance.now();
      const step = (now) => {
        const dt = now - before; before = now;
        log.push([Math.round(dt * 10) / 10, Math.round(z), window.state()[0]?.[1] ? 1 : 0]);
        let left = speed * Math.min(dt, 100) / 1000;
        while (left > 0 && leg < legs.length - 1) {
          const [tx, tz] = legs[leg + 1]; const far = Math.hypot(tx - x, tz - z);
          if (far <= left) { [x, z] = [tx, tz]; leg += 1; left -= far; } else { x += (tx - x) / far * left; z += (tz - z) / far * left; left = 0; }
        }
        window.go(x, z);
        if (leg < legs.length - 1) requestAnimationFrame(step); else done(log);
      };
      requestAnimationFrame(step);
    });
  });

  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 400 });
  const digest = ({ nodes, samples, timeDeltas, startTime }) => {
    const byId = new Map(nodes.map((n) => [n.id, n])); const parent = new Map();
    for (const n of nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const nameOf = ({ callFrame: { functionName, url, lineNumber } }) => `${functionName || "anon"}@${url.split("?")[0].split("/").at(-1)}:${lineNumber + 1}`;
    const stackOf = (id) => { const names = []; for (let at = id; at !== undefined; at = parent.get(at)) names.push(nameOf(byId.get(at))); return names; };
    const idle = new Set(nodes.filter((n) => ["(idle)", "(program)", "(root)"].includes(n.callFrame.functionName)).map((n) => n.id));
    const spans = []; let span = null; let clock = 0;
    samples.forEach((id, i) => {
      clock += timeDeltas[i] / 1000;
      const spent = (timeDeltas[i + 1] ?? 0) / 1000;
      const isIdle = idle.has(id);
      const root = isIdle ? null : stackOf(id).at(-2);
      if (isIdle) { if (span && (span.rest += spent) > 2) span = null; return; }
      if (!span || span.root !== root) spans.push(span = { root, at: clock, ms: 0, rest: 0, self: new Map(), all: new Map() });
      span.ms += spent; span.rest = 0;
      const names = stackOf(id);
      span.self.set(names[0], (span.self.get(names[0]) ?? 0) + spent);
      for (const name of new Set(names)) span.all.set(name, (span.all.get(name) ?? 0) + spent);
    });
    return spans;
  };
  const top = (map, n, least) => [...map].filter(([name, ms]) => ms > least && !/^\(/.test(name)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, ms]) => `${name} ${ms.toFixed(0)}`).join(" | ");
  const report = (title, profile) => {
    const spans = digest(profile);
    console.log(`== ${title}: ${spans.length} spans, over 8 ms: ${spans.filter(({ ms }) => ms > 8).length}, over 16 ms: ${spans.filter(({ ms }) => ms > 16).length}, longest ${Math.max(...spans.map(({ ms }) => ms)).toFixed(0)}`);
    for (const { at, ms, self, all } of spans.toSorted((a, b) => b.ms - a.ms).slice(0, 3)) console.log(`${ms.toFixed(0)} ms at ${(at / 1000).toFixed(1)} s\n   ALL ${top(all, 16, ms * 0.12)}\n   SELF ${top(self, 8, ms * 0.04)}`);
  };
  const WATCHED = ["#raiseQuarters", "approach", "settleThings", "gatherColliders", "#paintLight", "#spansOf", "follow", "findSpans", "openParcel", "#bufferOf", "stepBlinds", "seatNear", "settle", "furnish", "raiseWalls", "attach"];
  const watch = (profile) => {
    const spans = digest(profile);
    for (const wanted of WATCHED) {
      const costs = spans.map(({ at, all }) => [at, [...all].filter(([name]) => name.split("@")[0] === wanted).reduce((most, [, ms]) => Math.max(most, ms), 0)]).filter(([, ms]) => ms > 0);
      if (costs.length === 0) continue;
      const most = costs.toSorted((a, b) => b[1] - a[1]);
      console.log(`   ${wanted}: in ${costs.length} frames, ${costs.reduce((sum, [, ms]) => sum + ms, 0).toFixed(0)} ms in all, most ${most.slice(0, 5).map(([at, ms]) => `${ms.toFixed(1)} at ${(at / 1000).toFixed(1)} s`).join(", ")}`);
    }
  };
  const record = async (title, work) => { await cdp.send("Profiler.start"); await work(); const { profile } = await cdp.send("Profiler.stop"); report(title, profile); watch(profile); };
  await record("built from afar", async () => { await page.waitForFunction(() => window.state().every(([standing]) => standing), null, { timeout: 60_000 }); await page.waitForTimeout(5000); });
  await page.evaluate(() => { const L = window.__lab; window.go(-2.8, -60); L.cameraFollowSelfRef.current = true; L.cameraYawRef.current = Math.PI; L.cameraPitchRef.current = 0.6; L.zoomRef.current = 1; });
  await page.waitForTimeout(2500);
  await record("standing by the office", () => page.waitForTimeout(3000));
  const south = [[-2.8, -60], [-2.8, 135], [-20, 165], [-41, 185]];
  await record("first drive in", () => page.evaluate((legs) => window.ride(legs, 25), south));
  await page.evaluate((legs) => window.ride(legs, 25), south.toReversed());
  await record("second drive in", () => page.evaluate((legs) => window.ride(legs, 25), south));
} catch (failure) {
  console.log("ERR", (failure.stack ?? failure.message).slice(0, 1200));
}
await page.close();
process.exit(0);
