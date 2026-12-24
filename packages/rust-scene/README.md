# Rust scene experiment

The office scene drawn by three engines from one captured scene, with the same shaders:

- **main**: the office as it is, Three.js 0.187 with our RenderGraph, at commit 25b41bf (main on 2026-12-24, 03:31 Kyiv).
- **twin**: TypeScript without Three.js.
- **rust**: Rust compiled to WebAssembly with SIMD, the same design as the twin.

main → twin is what another architecture gives. twin → rust is what the language gives.

## Answer

Do not rewrite the office in Rust. Take the architecture first, in TypeScript.

- In the usual close view with 60 agents in the office, the new architecture removes 5.5M of 8.0M instructions per frame. Rust removes 1.1M more, which is about 0.2 ms on the bench machine.
- Rust pulls ahead when all 60 agents are on screen: 8.7M → 3.3M instructions. Nearly all of that is agent maths, so a small Rust module for it could be added later without touching the rest.
- GPU time does not depend on the language, and on Chelokot's laptop the GPU is the limit: 24.6 ms of GPU against 6.3 ms of CPU per frame (measured by the thread that owns the renderer).
- Start-up does not depend on the language either. A pre-built scene saves about 1.2 s of main-thread work in both.

## Numbers

i9-11900K, RX 7900 XTX, 1920×1080, WebGL2, 8 interleaved rounds, median [95% bootstrap interval]. The machine was busy with other jobs, so milliseconds are noisy and instructions are the number to trust.

| View | Metric | main | twin (TS) | rust | main ÷ twin | twin ÷ rust |
|---|---|---|---|---|---|---|
| Small office | M instructions | 5.40 [5.30, 5.46] | 1.39 [1.38, 1.43] | 1.10 [1.07, 1.12] | 3.9 | 1.3 |
| | main thread p50, ms | 11.79 [9.46, 12.46] | 0.91 [0.52, 0.95] | 0.59 [0.50, 0.61] | 13.6 | 1.5 |
| | main thread p95, ms | 27.6 [22.0, 33.9] | 5.2 [2.6, 6.5] | 3.9 [3.3, 4.8] | 5.4 | 1.4 |
| | GPU, ms | 1.14 [0.88, 1.26] | 1.14 [1.06, 1.48] | 1.24 [0.91, 1.43] | 1.0 | 1.0 |
| 12 rooms, close view, 8 of 60 agents visible | M instructions | 7.99 [7.85, 8.10] | 2.52 [2.51, 2.58] | 1.44 [1.43, 1.47] | 3.2 | 1.8 |
| | main thread p50, ms | 3.06 [1.77, 7.63] | 0.66 [0.46, 0.76] | 0.48 [0.39, 0.52] | 4.8 | 1.3 |
| | main thread p95, ms | 6.2 [3.4, 12.2] | 2.1 [1.2, 3.9] | 1.6 [0.8, 3.3] | 2.9 | 1.0 |
| | GPU, ms | 1.40 [1.30, 1.64] | 1.37 [1.17, 2.00] | 1.58 [1.35, 1.99] | 1.0 | 1.0 |
| 12 rooms, all 60 agents visible | M instructions | 23.97 [23.78, 24.23] | 8.71 [8.67, 8.96] | 3.32 [3.29, 3.38] | 2.8 | 2.6 |
| | main thread p50, ms | 16.33 [14.10, 19.44] | 2.34 [1.93, 4.13] | 0.94 [0.85, 1.75] | 6.8 | 2.3 |
| | main thread p95, ms | 34.4 [24.2, 76.1] | 11.3 [7.5, 23.8] | 4.4 [2.9, 12.9] | 3.1 | 2.2 |
| | GPU, ms | 2.28 [1.76, 2.76] | 1.99 [1.54, 2.42] | 1.85 [1.72, 2.54] | 1.2 | 1.0 |
| Same, moving camera | M instructions | 27.36 [26.25, 28.68] | 14.63 [12.10, 16.57] | 5.68 [5.26, 6.74] | 1.9 | 2.4 |
| | main thread p50, ms | 28.87 [22.35, 34.77] | 9.93 [7.85, 11.44] | 4.49 [3.17, 7.84] | 3.6 | 1.8 |
| | main thread p95, ms | 48.5 [36.1, 59.5] | 17.5 [15.5, 21.9] | 15.0 [11.1, 24.8] | 2.9 | 1.1 |
| | GPU, ms | 1.76 [1.70, 1.98] | 2.35 [1.73, 2.99] | 1.84 [1.70, 2.64] | 0.8 | 1.2 |

Ratios are medians of per-round ratios. The compositor and driver process costs the same for all three (within 6%), because the GL calls are the same:

| | main | twin | rust |
|---|---|---|---|
| GL calls per frame: small / close / all 60 / moving | 688 / 673 / 891 / 1393 | 666 / 667 / 883 / 1496 | 666 / 667 / 883 / 1496 |
| Draws per frame | 66 / 69 / 89 / 90 | 65 / 69 / 89 / 89 | 65 / 69 / 89 / 89 |
| Bytes uploaded per frame, all 60 | 612k | 254k | 254k |
| Agent maths alone, 60 agents, ms (range) | 6.9 (3.7–10.2) | 2.3 (1.6–4.2) | 0.34 (0.15–0.66) |
| Code, brotli | Three.js chunk 169 KB | 33–36 KB with the page | about 60 KB + 5 KB of glue, plus the page |
| Renderer process memory, 12 rooms | 200 MB, with the whole React app | 128 MB | 235 MB, the raw scene stays in WASM memory |
| Main-thread work until the first frame, small / 12 rooms, s | 1.96 / 1.60 | 0.66 / 0.41 | 0.66 / 0.43 |
| First frame, small / 12 rooms, s, five runs, very noisy | 6.7 / 6.1 | 6.0 / 2.7 | 5.9 / 4.6 |
| Rebuild after an edit | 7–10 s, full web build | same | 12–24 s; 70 s from scratch |

These rows cover drawing only. The whole real office spends 23.5M instructions per frame in the close view with 60 agents, so drawing is about a third of it. The rest is walking, labels, collisions and logic, and was not ported.

## Same picture

Pixels that differ from main by more than 8 of 255, over the first, 120th and 400th frame of each view: at most 0.02% for Rust. Agent matrices match main within 1.5e-5.

## What is missing

Not animated or not ported: walking people (they stand), the janitor, cars, particles, rain, wind and water, labels, collisions, input logic, sound and the interface. All engines skip them in the comparison, so they are not part of any speedup. In the open page the shadow area does not follow the camera. The scene file is a raw dump of about 110 MB (9.5 MB in brotli), not a format to ship. The app around main is React, and its memory and start-up include it.

## Discord

- WebGL2 is used because it runs the same shaders, so the comparison is exact, and it already works in the Activity.
- WASM threads: a Discord SDK contributor wrote in May 2024 that shared memory [cannot be enabled for Activities](https://github.com/discord/embedded-app-sdk/issues/194). No newer statement was found. The prototype uses one thread.
- WebGPU: [enabled on Linux only for some Intel GPUs since Chrome 144](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status). Whether the Activity frame allows it is undocumented and was not checked. Nothing here needs it.

## Price of a full port

About 91,000 lines of TypeScript and CSS without tests, roughly one million tokens. Typing that much takes a model about two hours. This prototype, 6,000 lines with its tools and measurements, took about an hour and a half, so the same pace gives about a day of uninterrupted agent work. That is a floor: here main was a pixel-exact reference, while interface, voice and live behaviour have to be checked by hand.

| Part | What Rust offers | What it costs |
|---|---|---|
| Text input, IME, selection, copy | egui, Slint | eframe's own README lists [worse mobile text editing, no page search, imprecise text rendering](https://github.com/emilk/egui/blob/main/crates/eframe/README.md) on the web |
| Markdown, links, code in chat | egui_commonmark, parley for text layout | rebuild styling and link behaviour |
| Accessibility | experimental screen reader in eframe, AccessKit has no web backend | lost compared with the DOM |
| Interface that keeps the DOM | Dioxus | works, but the DOM and CSS stay, and so does the reason to leave them |
| Audio, camera, clipboard | web-sys | still browser APIs, called through JavaScript glue |
| Discord voice | songbird with [DAVE encryption](https://discord.com/blog/every-voice-and-video-call-on-discord-is-now-end-to-end-encrypted) since 0.6.1 | open report of [silent receive stalls after joining](https://github.com/serenity-rs/songbird/issues/310); our server already uses a Rust DAVE library from Node |
| Speech recognition and synthesis | bindings to the same C++ libraries | no speed to gain, they are native already |
| Live update without losing state | nothing ready | state must be serialized from the old module into the new one; today a new JavaScript module takes over the running app |

What a rewrite would really bring is one language across client and server. Smoothness on the laptop would not change until the GPU work does.

## What to do instead

1. Lower GPU time: that is where the laptop's frames go.
2. Move the twin's ideas into the office renderer: flat arrays instead of the scene graph, state and uniforms compared in one place, only changed bytes uploaded.
3. Measure again. If many agents on screen are still expensive, move agent maths alone to Rust.

## Open it

`node tools/serve.ts`, then:

- http://127.0.0.1:4180/?engine=rust&world=crowd
- http://127.0.0.1:4180/?engine=twin&world=crowd

`world=live` is the small office. Drag to move, right-drag to turn, wheel to zoom. CPU time is in the corner.

The page needs `pkg` and `scenes`, which are not in git: `tsx tools/build.ts` and `tsx tools/capture.ts crowd` make them, with `CHROME` set to a Chromium binary. `tools/parity.ts`, `compare.ts`, `matrices.ts`, `bench.ts`, `simulate.ts`, `startup.ts` and `report.ts` repeat every number above.
