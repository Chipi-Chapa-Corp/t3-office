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
let previous = null;
for (const name of ["0", "1", "2"]) {
  const h = read(name), total = h.size.reduce((a, b) => a + b, 0);
  if (previous) {
    const isOld = (i) => previous.has(h.id[i]);
    let kept = 0; for (let i = 0; i < h.count; i++) if (isOld(i)) kept += h.size[i];
    console.log(`\n=== UPDATE ${name}: total ${mb(total)} MB, of it survived the update ${mb(kept)}, new ${mb(total - kept)}`);
    console.log("--- survivors by kind"); top(h, isOld, 40);
    const { dom, list } = dominators(h), held = new Float64Array(h.count);
    for (const i of list) { if (isOld(i)) held[i] += h.size[i]; if (i) held[dom[i]] += held[i]; }
    const best = new Float64Array(h.count); for (const i of list) if (i) best[dom[i]] = Math.max(best[dom[i]], held[i]);
    console.log("--- who keeps survivors alive (KB of survivors behind this object alone)");
    const holders = list.filter((i) => i && held[i] > 40e3 && best[i] < held[i] * 0.85).sort((a, b) => held[b] - held[a]).slice(0, 70);
    const hop = new Int32Array(h.count).fill(-1), from = new Int32Array(h.count).fill(-1), queue = [0]; from[0] = 0;
    for (let q = 0; q < queue.length; q++) for (let e = h.first[queue[q]]; e < h.first[queue[q] + 1]; e++) { if (h.kind(e) === "weak") continue; const t = h.to(e); if (from[t] < 0) { from[t] = queue[q]; hop[t] = e; queue.push(t); } }
    for (const i of holders) { const path = []; for (let k = i; k && path.length < 9; k = from[k]) path.push(`${h.via(hop[k])} of ${h.label(from[k]).slice(0, 34)}`); console.log(kb(held[i]), "KB", h.label(i), "<-", path.join(" <- ").slice(0, 420)); }
  } else console.log(`=== START: total ${mb(total)} MB`), top(h, () => true, 25);
  previous = new Set(h.id);
}
