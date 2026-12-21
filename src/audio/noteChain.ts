import { defaultParamValues } from '@/model/params';
import type { Graph, ParamValue } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

export interface CompiledNoteNode {
  id: string;
  type: string;
  params: Readonly<Record<string, ParamValue>>;
}

/**
 * The note processors feeding the voice source (Keyboard), in processing
 * order: played notes enter the first, and the last one's output reaches the
 * voices. Found by walking upstream from the Keyboard's Notes input; empty
 * when it isn't connected.
 */
export function compileNoteChain(
  graph: Graph,
  registry: NodeRegistry = nodeRegistry,
): CompiledNoteNode[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  let current = graph.nodes.find((n) => registry.get(n.type)?.voiceSource);
  const chain: CompiledNoteNode[] = [];
  const visited = new Set(current ? [current.id] : []);
  while (current) {
    const input = registry.get(current.type)?.noteInput;
    const edge = input
      ? graph.edges.find((e) => e.target.node === current!.id && e.target.port === input)
      : undefined;
    const source = edge && byId.get(edge.source.node);
    const definition = source && registry.get(source.type);
    const port = definition?.outputs.find((p) => p.id === edge!.source.port);
    if (!source || visited.has(source.id) || !definition?.createNoteProcessor) break;
    if (port?.type !== 'notes') break;
    visited.add(source.id);
    chain.unshift({
      id: source.id,
      type: source.type,
      params: { ...defaultParamValues(definition.params), ...source.params },
    });
    current = source;
  }
  return chain;
}
