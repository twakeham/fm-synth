import { defaultParamValues } from '@/model/params';
import type { Graph, GraphEdge, GraphNode, ParamValue } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import type { AudioNodeHandle } from './types';

interface LiveNode {
  type: string;
  handle: AudioNodeHandle;
}

interface LiveEdge {
  edge: GraphEdge;
  source: AudioNode;
  /** Per-edge gain: carries the modulation `amount` and makes disconnection exact. */
  gain: GainNode;
}

const isAudioParam = (target: AudioNode | AudioParam): target is AudioParam =>
  'setValueAtTime' in target;

/**
 * Owns the live Web Audio nodes for one graph. Works with any
 * BaseAudioContext, so DSP tests can drive it with an OfflineAudioContext.
 */
export class AudioGraphRuntime {
  private readonly nodes = new Map<string, LiveNode>();
  private readonly edges = new Map<string, LiveEdge>();
  private readonly ctx: BaseAudioContext;
  private readonly destination: AudioNode;
  private readonly registry: NodeRegistry;

  constructor(
    ctx: BaseAudioContext,
    destination: AudioNode,
    registry: NodeRegistry = nodeRegistry,
  ) {
    this.ctx = ctx;
    this.destination = destination;
    this.registry = registry;
  }

  get nodeCount(): number {
    return this.nodes.size;
  }

  get edgeCount(): number {
    return this.edges.size;
  }

  hasNode(id: string): boolean {
    return this.nodes.has(id);
  }

  hasEdge(id: string): boolean {
    return this.edges.has(id);
  }

  /** Creates the node's audio; returns false for nodes without audio (e.g. comments). */
  addNode(node: GraphNode): boolean {
    if (this.nodes.has(node.id)) throw new Error(`Audio node "${node.id}" already exists`);
    const definition = this.registry.get(node.type);
    if (!definition?.createAudio) return false;
    const params = { ...defaultParamValues(definition.params), ...node.params };
    const handle = definition.createAudio({ ctx: this.ctx, destination: this.destination }, params);
    this.nodes.set(node.id, { type: node.type, handle });
    return true;
  }

  removeNode(id: string): void {
    const live = this.nodes.get(id);
    if (!live) return;
    for (const [edgeId, edge] of this.edges) {
      if (edge.edge.source.node === id || edge.edge.target.node === id) this.removeEdge(edgeId);
    }
    live.handle.dispose();
    this.nodes.delete(id);
  }

  setParam(nodeId: string, paramId: string, value: ParamValue): void {
    this.nodes.get(nodeId)?.handle.setParam(paramId, value);
  }

  /** Connects an edge; returns false when either end has no audio port. */
  addEdge(edge: GraphEdge): boolean {
    if (this.edges.has(edge.id)) throw new Error(`Audio edge "${edge.id}" already exists`);
    const source = this.nodes.get(edge.source.node)?.handle.outputs[edge.source.port];
    const target = this.nodes.get(edge.target.node)?.handle.inputs[edge.target.port];
    if (!source || !target) return false;

    const gain = new GainNode(this.ctx, { gain: edge.amount ?? 1 });
    source.connect(gain);
    if (isAudioParam(target)) gain.connect(target);
    else gain.connect(target);
    this.edges.set(edge.id, { edge, source, gain });
    return true;
  }

  removeEdge(id: string): void {
    const live = this.edges.get(id);
    if (!live) return;
    live.source.disconnect(live.gain);
    live.gain.disconnect();
    this.edges.delete(id);
  }

  /** Tells nodes which of their inputs are connected (e.g. to drop a default pitch source). */
  notifyInputs(nodeIds: Iterable<string> = this.nodes.keys()): void {
    for (const id of nodeIds) {
      const handle = this.nodes.get(id)?.handle;
      if (!handle?.onInputsChanged) continue;
      const connected = new Set<string>();
      for (const { edge } of this.edges.values()) {
        if (edge.target.node === id) connected.add(edge.target.port);
      }
      handle.onInputsChanged(connected);
    }
  }

  /** Naive full sync: tears everything down and rebuilds from the graph. */
  rebuild(graph: Graph): void {
    this.clear();
    for (const node of graph.nodes) this.addNode(node);
    for (const edge of graph.edges) this.addEdge(edge);
    this.notifyInputs();
  }

  clear(): void {
    for (const id of [...this.edges.keys()]) this.removeEdge(id);
    for (const id of [...this.nodes.keys()]) this.removeNode(id);
  }
}
