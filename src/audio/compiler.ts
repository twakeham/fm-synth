import { defaultParamValues } from '@/model/params';
import { canConnectToPort } from '@/model/ports';
import type { Graph, GraphNode, ParamValue, PortRef } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import type { NodeDefinition } from '@/nodes/types';
import { DEFAULT_VOICE_COUNT } from './voices';

/*
 * The audio-relevant projection of a patch graph: only nodes that produce
 * audio, only type-valid edges between them, full param sets, each node's
 * resolved domain, and no view data (positions, labels, comments). Phase 10
 * adds group flattening here.
 */

/** `voice` nodes are built once per voice; `global` nodes once. */
export type ResolvedDomain = 'voice' | 'global';

export interface CompiledNode {
  id: string;
  type: string;
  params: Readonly<Record<string, ParamValue>>;
  domain: ResolvedDomain;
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
  /** Polyphony: instances of each voice node. 0 when no node is per-voice. */
  voiceCount: number;
}

export const EMPTY_COMPILED_GRAPH: CompiledGraph = {
  nodes: new Map(),
  edges: new Map(),
  voiceCount: 0,
};

export function compileGraph(graph: Graph, registry: NodeRegistry = nodeRegistry): CompiledGraph {
  const audioNodes = graph.nodes.filter((n) => registry.get(n.type)?.createAudio);
  const types = new Map(audioNodes.map((n) => [n.id, n.type]));

  const edges = new Map<string, CompiledEdge>();
  for (const edge of graph.edges) {
    const sourceType = types.get(edge.source.node);
    const targetType = types.get(edge.target.node);
    if (!sourceType || !targetType) continue;
    const sourcePort = registry
      .getPorts(sourceType)
      ?.outputs.find((p) => p.id === edge.source.port);
    const targetPort = registry.getPorts(targetType)?.inputs.find((p) => p.id === edge.target.port);
    if (!sourcePort || !targetPort || !canConnectToPort(sourcePort.type, targetPort)) continue;
    edges.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      amount: edge.amount ?? 1,
    });
  }

  const voiceNodes = resolveVoiceNodes(audioNodes, edges.values(), registry);
  const nodes = new Map<string, CompiledNode>();
  for (const node of audioNodes) {
    nodes.set(node.id, {
      id: node.id,
      type: node.type,
      params: { ...defaultParamValues(registry.get(node.type)!.params), ...node.params },
      domain: voiceNodes.has(node.id) ? 'voice' : 'global',
    });
  }

  return { nodes, edges, voiceCount: voiceNodes.size ? voiceCount(nodes, registry) : 0 };
}

/**
 * Which nodes run per voice: voice sources (the Keyboard), nodes pinned
 * `voice`, and everything downstream of those, except nodes that are global
 * (pinned by the user, or by default like Output and Scope). Global nodes
 * downstream of voices receive the sum of all voices.
 */
export function resolveVoiceNodes(
  nodes: readonly GraphNode[],
  edges: Iterable<CompiledEdge>,
  registry: NodeRegistry = nodeRegistry,
): Set<string> {
  const isGlobal = new Map<string, boolean>();
  const voice = new Set<string>();
  for (const node of nodes) {
    const definition = registry.get(node.type);
    const pinned =
      node.domain && node.domain !== 'auto' ? node.domain : paramDomain(node, definition);
    const source = Boolean(definition?.voiceSource);
    isGlobal.set(
      node.id,
      !source && (pinned === 'global' || (!pinned && definition?.defaultDomain === 'global')),
    );
    if (source || pinned === 'voice') voice.add(node.id);
  }

  const targets = new Map<string, string[]>();
  for (const edge of edges) {
    const list = targets.get(edge.source.node) ?? [];
    list.push(edge.target.node);
    targets.set(edge.source.node, list);
  }
  const queue = [...voice];
  while (queue.length) {
    for (const target of targets.get(queue.pop()!) ?? []) {
      if (voice.has(target) || isGlobal.get(target) !== false) continue;
      voice.add(target);
      queue.push(target);
    }
  }
  return voice;
}

/** The domain chosen by a node's `domainParam` (e.g. LFO Shared/Per voice), if any. */
function paramDomain(
  node: GraphNode,
  definition: NodeDefinition | undefined,
): 'voice' | 'global' | null {
  const value = definition?.domainParam ? node.params[definition.domainParam] : undefined;
  return value === 'voice' || value === 'global' ? value : null;
}

/** The voice source's Voices param (the Keyboard is a singleton), else the default. */
function voiceCount(nodes: ReadonlyMap<string, CompiledNode>, registry: NodeRegistry): number {
  for (const node of nodes.values()) {
    if (!registry.get(node.type)?.voiceSource) continue;
    const voices = Number(node.params['voices']);
    if (Number.isFinite(voices)) return Math.max(1, Math.round(voices));
  }
  return DEFAULT_VOICE_COUNT;
}
