import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { root } from "./browser.ts";

const run = (command: string, ...args: string[]) => execFileSync(command, args, { cwd: root, stdio: "inherit" });
const target = process.env.CARGO_TARGET_DIR ?? `${root}target`;
run("cargo", "build", "--release", "--target", "wasm32-unknown-unknown");
run("wasm-bindgen", "--target", "web", "--out-dir", "pkg", `${target}/wasm32-unknown-unknown/release/rust_scene.wasm`);
await build({
  entryPoints: [`${root}web/player.ts`],
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  outfile: `${root}pkg/player.js`,
  external: ["*.wasm"],
});
