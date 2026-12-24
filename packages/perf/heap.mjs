import fs from "node:fs";
const read = (name) => {
  const { snapshot: { meta }, nodes, edges, strings } = JSON.parse(fs.readFileSync(`/tmp/touch-heap-${name}.json`, "utf8"));
  const F = meta.node_fields, W = F.length, E = meta.edge_fields.length, [T, N, S, C] = ["type", "name", "self_size", "edge_count"].map((f) => F.indexOf(f));
  const types = meta.node_types[T], etypes = meta.edge_types[0];
  const count = nodes.length / W, first = new Uint32Array(count + 1);
  for (let i = 0, e = 0; i < count; i++) { first[i] = e; e += nodes[i * W + C]; first[i + 1] = e; }
  const label = (i) => { const t = types[nodes[i * W + T]], n = strings[nodes[i * W + N]]; return t === "string" || t === "concatenated string" || t === "sliced string" ? `(${t})` : t === "code" ? "(code)" : `${t} ${n.slice(0, 50)}`; };
  return { count, W, E, S, first, nodes, edges, strings, types, etypes, T, N, label };
};
const sum = (h) => { const m = new Map(); for (let i = 0; i < h.count; i++) { const l = h.label(i), v = m.get(l) ?? [0, 0]; v[0] += h.nodes[i * h.W + h.S]; v[1]++; m.set(l, v); } return m; };
const [a, b] = [read("before"), read("after")];
const [A, B] = [sum(a), sum(b)];
console.log("GROWTH");
for (const [l, d, n] of [...B].map(([l, [s, n]]) => [l, s - (A.get(l)?.[0] ?? 0), n - (A.get(l)?.[1] ?? 0)]).sort((x, y) => y[1] - x[1]).slice(0, 45)) console.log((d / 1e3).toFixed(0).padStart(7), "KB", String(n).padStart(7), l);
console.log("BIG SINGLE NODES AFTER, WITH WHO HOLDS THEM");
const holder = new Int32Array(b.count).fill(-1), via = new Int32Array(b.count);
const queue = [0]; holder[0] = 0;
for (let q = 0; q < queue.length; q++) { const i = queue[q]; for (let e = b.first[i]; e < b.first[i + 1]; e++) { const t = b.etypes[b.edges[e * b.E]]; if (t === "weak") continue; const to = b.edges[e * b.E + 2] / b.W; if (holder[to] < 0) { holder[to] = i; via[to] = e; queue.push(to); } } }
const big = [...Array(b.count).keys()].sort((x, y) => b.nodes[y * b.W + b.S] - b.nodes[x * b.W + b.S]).slice(0, 45);
for (const i of big) { const path = []; for (let k = i; k !== 0 && holder[k] >= 0 && path.length < 7; k = holder[k]) { const e = via[k] * b.E, t = b.etypes[b.edges[e]]; path.push(t === "element" || t === "hidden" ? `[${b.edges[e + 1]}]` : b.strings[b.edges[e + 1]].slice(0, 28)); } console.log((b.nodes[i * b.W + b.S] / 1e3).toFixed(0).padStart(7), "KB", b.label(i), "<-", path.join(" < ")); }
