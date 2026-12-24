import fs from "node:fs";
function read(name) {
  const { snapshot: { meta }, nodes, edges, strings } = JSON.parse(fs.readFileSync(`/tmp/touch-heap-${name}.json`, "utf8"));
  const F = meta.node_fields, W = F.length, E = meta.edge_fields.length, at = (f) => F.indexOf(f), types = meta.node_types[0], kinds = meta.edge_types[0];
  const count = nodes.length / W, first = new Uint32Array(count + 1), size = new Float64Array(count), id = new Uint32Array(count);
  for (let i = 0, e = 0; i < count; i++) { first[i] = e; e += nodes[i * W + at("edge_count")]; first[i + 1] = e; size[i] = nodes[i * W + at("self_size")]; id[i] = nodes[i * W + at("id")]; }
  const type = (i) => types[nodes[i * W]], text = (i) => strings[nodes[i * W + 1]];
  const label = (i) => { const t = type(i); return /string/.test(t) ? `(${t})` : `${t} ${text(i).replace(/\s+/g, " ").slice(0, 60)}`; };
  const to = (e) => edges[e * E + 2] / W, kind = (e) => kinds[edges[e * E]];
  const via = (e) => { const k = kind(e); return k === "element" || k === "hidden" ? `[${edges[e * E + 1]}]` : strings[edges[e * E + 1]].slice(0, 40); };
  return { count, first, size, id, label, to, kind, via, text, type };
}
const mb = (n) => (n / 1e6).toFixed(2), kb = (n) => (n / 1e3).toFixed(0).padStart(7);
function top(h, pick, n) {
  const m = new Map();
  for (let i = 0; i < h.count; i++) if (pick(i)) { const l = h.label(i), v = m.get(l) ?? [0, 0]; v[0] += h.size[i]; v[1]++; m.set(l, v); }
  for (const [l, [s, c]] of [...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, n)) console.log(kb(s), "KB", String(c).padStart(7), l);
}
function dominators(h) {
  const n = h.count, order = new Int32Array(n).fill(-1), list = [], parent = new Int32Array(n).fill(-1), by = new Int32Array(n).fill(-1);
  const stack = [0], cursor = Uint32Array.from(h.first.subarray(0, n)), seen = new Uint8Array(n); seen[0] = 1;
  while (stack.length) {
    const i = stack[stack.length - 1];
    if (cursor[i] < h.first[i + 1]) { const e = cursor[i]++; if (h.kind(e) === "weak") continue; const t = h.to(e); if (!seen[t]) { seen[t] = 1; parent[t] = i; by[t] = e; stack.push(t); } }
    else { stack.pop(); list.push(i); }
  }
  list.forEach((i, k) => (order[i] = k));
  const fanIn = new Uint32Array(n + 1);
  const each = (f) => { for (const i of list) for (let e = h.first[i]; e < h.first[i + 1]; e++) if (h.kind(e) !== "weak") f(i, h.to(e)); };
  each((_, t) => fanIn[t + 1]++); for (let i = 0; i < n; i++) fanIn[i + 1] += fanIn[i];
  const fill = Uint32Array.from(fanIn), from = new Uint32Array(fanIn[n]); each((i, t) => (from[fill[t]++] = i));
  const dom = new Int32Array(n).fill(-1); dom[0] = 0;
  for (let changed = true; changed;) {
    changed = false;
    for (let k = list.length - 2; k >= 0; k--) {
      const b = list[k]; let d = -1;
      for (let p = fanIn[b]; p < fanIn[b + 1]; p++) { let a = from[p]; if (dom[a] < 0) continue; if (d < 0) { d = a; continue; } while (a !== d) { while (order[a] < order[d]) a = dom[a]; while (order[d] < order[a]) d = dom[d]; } }
      if (dom[b] !== d) { dom[b] = d; changed = true; }
    }
  }
  return { dom, list };
}
const group = (h, i) => { const t = h.type(i), l = h.label(i); return /^code|code system/.test(l) || t === "code" ? "compiled code" : /ExternalStringData/.test(l) ? "source text" : /ArrayBufferData/.test(l) ? "buffers" : /string/.test(t) ? "strings" : t === "closure" ? "closures" : /shape system/.test(l) ? "object shapes" : /^native|C\+\+/.test(l) ? "browser objects" : "data objects"; };
function tally(h, pick, name) { const m = new Map(); for (let i = 0; i < h.count; i++) if (pick(i)) { const k = name(h, i), v = m.get(k) ?? [0, 0]; v[0] += h.size[i]; v[1]++; m.set(k, v); } return m; }
const show = (m, n) => { for (const [k, [s, c]] of [...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, n)) console.log(kb(s), "KB", String(c).padStart(7), k); };
const minus = (a, b) => new Map([...a].map(([k, [s, c]]) => [k, [s - (b.get(k)?.[0] ?? 0), c - (b.get(k)?.[1] ?? 0)]]));
function reach(h, blocked) { const seen = new Uint8Array(h.count), stack = [0]; seen[0] = 1; while (stack.length) { const i = stack.pop(); for (let e = h.first[i]; e < h.first[i + 1]; e++) { if (h.kind(e) === "weak" || h.via(e) === "__T3_OFFICE_HOT__") continue; const t = h.to(e); if (!seen[t] && !blocked.has(t)) { seen[t] = 1; stack.push(t); } } } return seen; }
let before = null;
for (const name of ["0", "1", "2"]) {
  const h = read(name), all = () => true, now = [tally(h, all, group), tally(h, all, (g, i) => g.label(i))];
  console.log(`\n=== AFTER ${name} UPDATES: ${mb(h.size.reduce((a, b) => a + b, 0))} MB`); show(now[0], 12);
  if (before) { console.log("--- growth by group"); show(minus(now[0], before[0]), 12); console.log("--- growth by kind"); show(minus(now[1], before[1]), 45); }
  before = now;
  const modules = new Map();
  for (let i = 0; i < h.count; i++) if (/SourceTextModule$/.test(h.label(i))) {
    const near = [i]; let url = null; const met = new Set(near);
    for (let q = 0; q < near.length && q < 4000 && !url; q++) for (let e = h.first[near[q]]; e < h.first[near[q] + 1] && !url; e++) { if (h.kind(e) === "weak") continue; const t = h.to(e), l = h.text(t); if (/Script \/ http/.test(l) && /system \/ Script/.test(l)) url = l.replace(/.*assets\//, ""); if (!met.has(t) && /code|closure|object/.test(h.type(t)) && !/SourceTextModule/.test(l)) { met.add(t); near.push(t); } }
    modules.set(i, url ?? "?");
  }
  console.log("--- modules", [...modules.values()].map((u) => u.slice(0, 60)).join(", ").slice(0, 900));
  const entries = [...new Set([...modules.values()].filter((u) => /^index-/.test(u)))];
  for (const entry of entries) {
    const blocked = new Set([...modules].filter(([, u]) => u === entry).map(([i]) => i)), seen = reach(h, blocked), full = reach(h, new Set());
    const only = (i) => full[i] && !seen[i]; const t = tally(h, only, group);
    console.log(`--- held only by the code of ${entry}: ${mb([...t.values()].reduce((a, [s]) => a + s, 0))} MB`); show(t, 10); show(tally(h, only, (g, i) => g.label(i)), 30);
  }
}
