import type { CDPSession } from "playwright-core";

interface HeapSnapshot {
  readonly snapshot: { readonly meta: { readonly node_fields: readonly string[]; readonly node_types: readonly [readonly string[]]; readonly edge_fields: readonly string[]; readonly edge_types: readonly [readonly string[]] } };
  readonly nodes: readonly number[];
  readonly edges: readonly number[];
  readonly strings: readonly string[];
}

export interface Heap {
  readonly data: ReadonlyMap<number, number>;
  readonly program: number;
}

const TEXT_OF_A_SCRIPT = new Set(["source", "backing_store"]);

function sort({ snapshot: { meta }, nodes, edges, strings }: HeapSnapshot): Heap {
  const [fields, links] = [meta.node_fields.length, meta.edge_fields.length];
  const [type, name, id, size, degree] = ["type", "name", "id", "self_size", "edge_count"].map((field) => meta.node_fields.indexOf(field)) as [number, number, number, number, number];
  const [kind, label, target] = ["type", "name_or_index", "to_node"].map((field) => meta.edge_fields.indexOf(field)) as [number, number, number];
  const [code, named] = [meta.node_types[0].indexOf("code"), meta.edge_types[0].indexOf("internal")];
  const firstEdge = new Map<number, number>();
  const scripts: number[] = [];
  let edge = 0;
  for (let node = 0; node < nodes.length; node += fields) {
    firstEdge.set(node, edge);
    edge += nodes[node + degree]! * links;
    if (nodes[node + type] === code && strings[nodes[node + name]!]!.startsWith("system / Script /")) scripts.push(node);
  }
  const texts = new Set(scripts);
  for (const node of texts) {
    const first = firstEdge.get(node)!;
    for (let at = first; at < first + nodes[node + degree]! * links; at += links) if (edges[at + kind] === named && TEXT_OF_A_SCRIPT.has(strings[edges[at + label]!]!)) texts.add(edges[at + target]!);
  }
  const data = new Map<number, number>();
  let program = 0;
  for (let node = 0; node < nodes.length; node += fields) {
    if (nodes[node + type] === code || texts.has(node)) program += nodes[node + size]!;
    else data.set(nodes[node + id]!, nodes[node + size]!);
  }
  return { data, program };
}

export async function readHeap(inspector: CDPSession): Promise<Heap> {
  const chunks: string[] = [];
  const collect = ({ chunk }: { readonly chunk: string }) => void chunks.push(chunk);
  inspector.on("HeapProfiler.addHeapSnapshotChunk", collect);
  await inspector.send("HeapProfiler.collectGarbage");
  await inspector.send("HeapProfiler.takeHeapSnapshot");
  inspector.off("HeapProfiler.addHeapSnapshotChunk", collect);
  return sort(JSON.parse(chunks.join("")) as HeapSnapshot);
}

export function weightOfSurvivors(before: Heap, after: Heap): number {
  let weight = 0;
  for (const [id, size] of before.data) if (after.data.has(id)) weight += size;
  return weight;
}
