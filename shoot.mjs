import { spawn } from "node:child_process";
import fs from "node:fs";
import { chromium } from "playwright-core";

const group = JSON.parse(fs.readFileSync("job.json", "utf8")).groups[process.argv[2]];
fs.mkdirSync("out", { recursive: true });
const start = (name, command, args, cwd, env) => {
  const log = fs.openSync(`out/${name}.log`, "w");
  return spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", log, log] });
};
fs.writeFileSync("../app/packages/web/lab.config.mjs", `import base from "./vite.config.ts";
export default { ...base, server: { host: "127.0.0.1", port: 5190, strictPort: true, hmr: false, proxy: { "/api": "http://127.0.0.1:4190", "/demo": "http://127.0.0.1:4190", "/ws": { target: "ws://127.0.0.1:4190", ws: true } } } };`);
const children = [
  start("api", "node_modules/.bin/tsx", ["packages/server/src/index.ts"], "../app", { T3_OFFICE_DEMO: "1", T3_OFFICE_STATE_FILE: `${process.cwd()}/state.json`, PORT: "4190" }),
  start("web", "node_modules/.bin/vite", ["--config", "lab.config.mjs"], "../app/packages/web", {}),
];
const up = async (url) => { for (;;) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 300)); } } };
await Promise.all([up("http://127.0.0.1:4190/api/health"), up("http://127.0.0.1:5190/")]);
console.log("servers up", performance.now() | 0);

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });
const page = await browser.newPage({ viewport: { width: group.size?.[0] ?? 1280, height: group.size?.[1] ?? 720 } });
page.setDefaultTimeout(300000);
const logs = new Set();
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.add(m.text().slice(0, 1500)); });
page.on("pageerror", (e) => logs.add(`PAGEERR ${e.stack?.slice(0, 900)}`));
await page.route(/OfficeScene3D\.tsx/, async (route) => {
  const response = await route.fetch();
  let text = await response.text();
  const swap = (a, b) => { if (!text.includes(a)) { logs.add(`NO ANCHOR ${a}`); return; } text = text.replace(a, b); };
  swap("rendererRef.current = renderer;", "rendererRef.current = renderer; window.__lab = { scene, camera, renderer, propsRef, zoomRef, cameraYawRef, cameraPitchRef, cameraTargetRef, cameraFollowSelfRef, localPosRef, worldRef, exteriorRef };");
  swap('const mode = propsRef.current.atmosphereMode ?? "auto";', 'const mode = window.__labMode ?? "day";');
  swap('const rainMode = propsRef.current.rainMode ?? "auto";', 'const rainMode = window.__labRain ?? "off";');
  swap("renderer.debug.checkShaderErrors = false;", "renderer.debug.checkShaderErrors = true;");
  swap("if (emaFrameMs > downThreshold) {", "if (false) {");
  await route.fulfill({ response, body: text });
});
await page.addInitScript((style) => {
  localStorage.setItem("t3-office:display-name", "Guest");
  localStorage.setItem("t3-office:experimental-artstyle", style);
  for (const kind of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const read = kind.prototype.getParameter;
    kind.prototype.getParameter = function (name) { return name === 0x9246 || name === 0x1f01 ? "Lab GPU" : read.call(this, name); };
  }
}, group.style ?? "1");
const ticks = (n) => page.evaluate((count) => new Promise((done) => { const next = () => (count-- > 0 ? requestAnimationFrame(next) : done()); next(); }), n);
let failed = false;
try {
  await page.goto("http://127.0.0.1:5190/");
  await page.waitForFunction(() => window.__lab?.worldRef.current, null, { timeout: 240000 });
  console.log("world", performance.now() | 0);
  await page.waitForTimeout(group.settle ?? 9000);
  await ticks(4);
  for (const shot of group.shots) {
    await page.evaluate((s) => {
      const lab = window.__lab;
      window.__labMode = s.mode ?? "day";
      window.__labRain = s.rain ?? "off";
      if (s.at) { lab.cameraFollowSelfRef.current = false; lab.cameraTargetRef.current.set(s.at[0] * 0.04, 0, s.at[1] * 0.04); }
      lab.zoomRef.current = s.zoom ?? 1;
      lab.cameraYawRef.current = s.yaw ?? Math.atan2(12.2, 14.8);
      lab.cameraPitchRef.current = s.pitch ?? Math.atan2(15.8, Math.hypot(12.2, 14.8));
    }, shot);
    if (shot.pre) await page.evaluate(shot.pre);
    await ticks(shot.ticks ?? 6);
    if (shot.wait) await page.waitForTimeout(shot.wait);
    if (shot.eval) console.log(shot.name, JSON.stringify(await page.evaluate(shot.eval)));
    if (!shot.noshot) await page.screenshot({ path: `out/${shot.name}.png` });
    console.log(shot.name, performance.now() | 0);
  }
} catch (error) {
  failed = true;
  console.log("ERR", error.message);
  await page.screenshot({ path: "out/failed.png" }).catch(() => {});
}
fs.writeFileSync("out/console.txt", [...logs].join("\n---\n"));
console.log([...logs].slice(0, 12).join("\n---\n"));
await browser.close();
for (const child of children) child.kill("SIGKILL");
process.exit(failed ? 1 : 0);
