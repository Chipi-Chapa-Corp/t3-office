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
  await page.waitForFunction(() => window.state().every(([standing]) => standing), null, { timeout: 60_000 });
  console.log(`standing ${Date.now() - opened} ms after the player stood in the office`);
  await page.waitForTimeout(4000);
  const sum = (frames) => { const s = frames.toSorted((a, b) => a - b); const at = (q) => s[Math.floor(q * (s.length - 1))].toFixed(1); return `${s.length} frames, median ${at(0.5)}, 99% ${at(0.99)}, longest ${s.at(-1).toFixed(1)}, over 20 ms: ${s.filter((f) => f > 20).length}`; };
  console.log("while it was built:", sum(await page.evaluate(() => window.frames.splice(0))));
  const memory = async () => {
    await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize, backingStorageSize } = await cdp.send("Runtime.getHeapUsage");
    return `${(usedSize / 1e6).toFixed(1)} MB heap, ${((backingStorageSize ?? 0) / 1e6).toFixed(1)} MB buffers`;
  };
  if (what.has("ride")) {
    await cdp.send("HeapProfiler.enable");
    const camera = (yaw) => page.evaluate((yaw) => { const L = window.__lab; L.cameraFollowSelfRef.current = true; L.cameraYawRef.current = yaw; L.cameraPitchRef.current = 0.6; L.zoomRef.current = 1; }, yaw);
    await page.evaluate(() => window.go(-2.8, -25));
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.frames.splice(0)); await page.waitForTimeout(4000);
    console.log("standing in the street by the office:", sum(await page.evaluate(() => window.frames.splice(0))));
    console.log("memory before", await memory());
    const south = [[-2.8, -25], [-2.8, 135], [-20, 165], [-41, 185]];
    for (let round = 1; round <= 3; round += 1) {
      for (const [name, legs, speed, yaw] of [["drive in", south, 25, Math.PI], ["drive back", south.toReversed(), 25, 0], ["run in", [[-2.8, -25], [-2.8, 60]], 6.5, Math.PI], ["run back", [[-2.8, 60], [-2.8, -25]], 6.5, 0]]) {
        if (round > 1 && name.startsWith("run")) continue;
        await camera(yaw);
        const log = await page.evaluate(([legs, speed]) => window.ride(legs, speed), [legs, speed]);
        console.log(`round ${round} ${name}:`, sum(log.map(([ms]) => ms)), "slow:", JSON.stringify(log.filter(([ms]) => ms > 20).slice(0, 14)));
        await page.waitForTimeout(1500);
      }
      console.log(`memory after round ${round}`, await memory(), JSON.stringify(await page.evaluate(() => window.state())));
    }
  }
  if (what.has("shots")) {
    const S = Math.PI;
    const shots = [
      ["far", [-2.8, -8], S, 0.32, 1, "day"], ["far_night", [-2.8, -8], S, 0.32, 1, "night"], ["farther", [-2.8, -50], S, 0.25, 1, "day"], ["farther_night", [-2.8, -50], S, 0.25, 1, "night"],
      ["entry", [-2.8, 38], S, 0.45, 1.2, "day"], ["shops", [-6, 65], 1.9, 0.5, 1.2, "day"], ["court", [-41, 74], 0.7, 0.7, 1.3, "day"], ["site", [-7, 92], 1.57, 0.35, 0.8, "day"], ["site_eye", [-7.2, 92], 1.57, 0.02, 0.13, "day"],
      ["market", [-2.8, 112], 2.2, 0.55, 1.5, "day"], ["bend", [-14, 152], 3.6, 0.4, 1.3, "day"], ["square", [-9, 170], 0.5, 0.75, 1.9, "day"], ["square_night", [-9, 170], 0.5, 0.75, 1.9, "night"],
      ["beer", [-49, 141], 0.7, 0.7, 1.4, "day"], ["park", [-71, 141], 0.7, 0.7, 1.6, "day"], ["south", [-42.8, 200], S, 0.35, 1.1, "day"], ["east", [46.5, 120], S, 0.4, 1.1, "day"], ["west", [-104, 90], S, 0.35, 1.1, "day"],
      ["above_n", [-20, 85], 0, 1.1, 2.9, "day"], ["above_s", [-20, 160], 0, 1.1, 2.9, "day"], ["above_night", [-20, 160], 0, 1.1, 2.9, "night"],
    ];
    for (const [name, [x, z], yaw, pitch, zoom, mode] of shots) {
      await page.evaluate(([x, z, yaw, pitch, zoom, mode]) => { const L = window.__lab; window.go(x, z); window.__labMode = mode; L.cameraFollowSelfRef.current = true; L.zoomRef.current = zoom; L.cameraYawRef.current = yaw; L.cameraPitchRef.current = pitch; }, [x, z, yaw, pitch, zoom, mode]);
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `${out}/${name}.png` });
    }
  }
} catch (failure) {
  console.log("ERR", (failure.stack ?? failure.message).slice(0, 1200));
}
await page.close();
process.exit(0);
