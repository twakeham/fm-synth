import { defaultParamValues } from '@/model/params';
import { canConnectTypes } from '@/model/ports';
import type { Graph, ParamValue, PortRef } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

/*
 * The audio-relevant projection of a patch graph: only nodes that produce
 * audio, only type-valid edges between them, full param sets, and no view
 * data (positions, labels, comments). Future phases add group flattening
 * (Phase 10) and voice/global domain resolution (Phase 4) here.
 */

export interface CompiledNode {
  id: string;
  type: string;
  params: Readonly<Record<string, ParamValue>>;
}

export interface CompiledEdge {
  id: string;
  source: PortRef;
  target: PortRef;
  amount: number;
}

export interface CompiledGraph {
  nodes: ReadonlyMap<string, CompiledNode>;
  edges: ReadonlyMap<string, CompiledEdge>;
}

export const EMPTY_COMPILED_GRAPH: CompiledGraph = { nodes: new Map(), edges: new Map() };

export function compileGraph(graph: Graph, registry: NodeRegistry = nodeRegistry): CompiledGraph {
  const nodes = new Map<string, CompiledNode>();
  for (const node of graph.nodes) {
    const definition = registry.get(node.type);
    if (!definition?.createAudio) continue;
    nodes.set(node.id, {
      id: node.id,
      type: node.type,
      params: { ...defaultParamValues(definition.params), ...node.params },
    });
  }

  const edges = new Map<string, CompiledEdge>();
  for (const edge of graph.edges) {
    const source = nodes.get(edge.source.node);
    const target = nodes.get(edge.target.node);
    if (!source || !target) continue;
    const sourcePort = registry
      .getPorts(source.type)
      ?.outputs.find((p) => p.id === edge.source.port);
    const targetPort = registry
      .getPorts(target.type)
      ?.inputs.find((p) => p.id === edge.target.port);
    if (!sourcePort || !targetPort || !canConnectTypes(sourcePort.type, targetPort.type)) continue;
    edges.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      amount: edge.amount ?? 1,
    });
  }

  return { nodes, edges };
}
