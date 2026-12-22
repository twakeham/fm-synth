import { defaultParamValues } from '@/model/params';
import type { Graph, ParamValue } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

export interface CompiledNoteNode {
  id: string;
  type: string;
  params: Readonly<Record<string, ParamValue>>;
}

/**
 * How played notes reach the voices: the note processors between the note
 * source (Keyboard) and the voice source (Voices), in processing order.
 * Found by walking upstream from the Voices node's Notes input. Null when that
 * walk doesn't reach a note source, in which case played notes go nowhere.
 */
export function compileNoteChain(
  graph: Graph,
  registry: NodeRegistry = nodeRegistry,
): CompiledNoteNode[] | null {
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
    if (!source || visited.has(source.id) || port?.type !== 'notes') return null;
    if (definition?.noteSource) return chain;
    if (!definition?.createNoteProcessor) return null;
    visited.add(source.id);
    chain.unshift({
      id: source.id,
      type: source.type,
      params: { ...defaultParamValues(definition.params), ...source.params },
    });
    current = source;
  }
  return null;
}
