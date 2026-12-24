import { createRequire } from "node:module";
import path from "node:path";
const { chromium } = createRequire(path.resolve("packages/perf/package.json"))("playwright-core");
const browser = await chromium.connectOverCDP(process.env.CDP);
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 1000, height: 600 });
page.on("console", (m) => { if (["error", "warning"].includes(m.type()) || m.text().startsWith("SHADER")) console.log(m.type(), m.text().slice(0, 2600)); });
try {
  await page.addInitScript(() => {
    localStorage.clear(); localStorage.setItem("t3-office:display-name", "City");
    const own = WebGL2RenderingContext.prototype.shaderSource;
    window.__t0 = performance.now();
    WebGL2RenderingContext.prototype.shaderSource = function (shader, source) {
      const lines = source.split("\n");
      const bad = lines.findIndex((l) => /\bundefined\b/.test(l));
      const odd = lines.findIndex((l) => /getBatchingColor\(/.test(l) && !/^\s*(vec|uniform)/.test(l.trim()));
      if (bad >= 0) console.log("SHADER undefined at", ((performance.now() - window.__t0) / 1000).toFixed(1), "\n" + lines.slice(Math.max(0, bad - 12), bad + 6).join("\n"), "\nDEFINES", lines.filter((l) => /^#define (USE_|[A-Z_]+ ?$)/.test(l)).slice(0, 60).join(" "));
      own.call(this, shader, source);
    };
  });
  const url = new URL(process.env.URL); url.hostname = "cityb.localhost";
  await page.goto(url.href, { timeout: 90_000 });
  await page.waitForFunction(() => window.__lab?.worldRef.current && window.__lab.localPosRef.current, null, { timeout: 90_000 });
  await page.waitForFunction(() => window.__lab.exteriorRef.current.quarters.every((q) => q.standing), null, { timeout: 60_000 });
  await page.waitForTimeout(5000);
  const go = (x, z) => page.evaluate(([x, z]) => { const L = window.__lab; const { ground } = L.exteriorRef.current.quarters[0]; Object.assign(L.localPosRef.current, { x: (ground.x0 + 119 + x) / 0.04, y: (ground.z0 - 32 + z) / 0.04, vx: 0, vy: 0 }); L.cameraFollowSelfRef.current = true; L.cameraYawRef.current = Math.PI; }, [x, z]);
  for (const z of [-60, -25, 10, 45, 70, 100, 130]) { console.log("go", z); await go(-2.8, z); await page.waitForTimeout(3500); }
} catch (failure) { console.log("ERR", (failure.stack ?? failure.message).slice(0, 1200)); }
await page.close();
process.exit(0);
