import type { ParamValue } from '@/model/types';
import type { CompiledEdge, CompiledGraph, CompiledNode } from './compiler';

export type PatchOp =
  | { op: 'removeEdge'; id: string }
  | { op: 'removeNode'; id: string }
  | { op: 'addNode'; node: CompiledNode }
  | { op: 'setParam'; nodeId: string; paramId: string; value: ParamValue }
  | { op: 'addEdge'; edge: CompiledEdge }
  | { op: 'setEdgeAmount'; id: string; amount: number };

const sameRef = (a: CompiledEdge['source'], b: CompiledEdge['source']) =>
  a.node === b.node && a.port === b.port;

/**
 * Minimal ordered operations turning the live audio graph `prev` into `next`.
 * Order matters: edges are removed before their nodes, and nodes exist before
 * edges connect to them. A node is recreated, along with its edges, when its
 * type or domain changes, or when it is per-voice and the voice count changes.
 */
export function diffGraphs(prev: CompiledGraph, next: CompiledGraph): PatchOp[] {
  const removeEdges: PatchOp[] = [];
  const removeNodes: PatchOp[] = [];
  const addNodes: PatchOp[] = [];
  const setParams: PatchOp[] = [];
  const addEdges: PatchOp[] = [];
  const setAmounts: PatchOp[] = [];

  const instances = (graph: CompiledGraph, node: CompiledNode) =>
    node.domain === 'voice' ? graph.voiceCount : 1;
  const recreated = new Set<string>();
  for (const [id, before] of prev.nodes) {
    const after = next.nodes.get(id);
    const rebuild =
      after &&
      (after.type !== before.type ||
        after.domain !== before.domain ||
        instances(next, after) !== instances(prev, before));
    if (!after || rebuild) {
      removeNodes.push({ op: 'removeNode', id });
      if (after) recreated.add(id);
    }
  }

  for (const [id, after] of next.nodes) {
    const before = prev.nodes.get(id);
    if (!before || recreated.has(id)) {
      addNodes.push({ op: 'addNode', node: after });
      continue;
    }
    for (const [paramId, value] of Object.entries(after.params)) {
      if (before.params[paramId] !== value)
        setParams.push({ op: 'setParam', nodeId: id, paramId, value });
    }
  }

  const touchesRecreated = (e: CompiledEdge) =>
    recreated.has(e.source.node) || recreated.has(e.target.node);

  for (const [id, before] of prev.edges) {
    const after = next.edges.get(id);
    const changed =
      !after ||
      !sameRef(before.source, after.source) ||
      !sameRef(before.target, after.target) ||
      touchesRecreated(after);
    if (changed) removeEdges.push({ op: 'removeEdge', id });
  }

  for (const [id, after] of next.edges) {
    const before = prev.edges.get(id);
    const isNew =
      !before ||
      !sameRef(before.source, after.source) ||
      !sameRef(before.target, after.target) ||
      touchesRecreated(after);
    if (isNew) addEdges.push({ op: 'addEdge', edge: after });
    else if (before.amount !== after.amount) {
      setAmounts.push({ op: 'setEdgeAmount', id, amount: after.amount });
    }
  }

  return [...removeEdges, ...removeNodes, ...addNodes, ...setParams, ...addEdges, ...setAmounts];
}
