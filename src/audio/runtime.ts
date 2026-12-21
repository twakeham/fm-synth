import type { NoteEvent } from '@/input/notes';
import type { Graph, ParamValue } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import {
  EMPTY_COMPILED_GRAPH,
  compileGraph,
  type CompiledEdge,
  type CompiledGraph,
  type CompiledNode,
} from './compiler';
import { diffGraphs, type PatchOp } from './diff';
import { fadeOutParam, smoothParam } from './params';
import type { AudioNodeHandle } from './types';

interface LiveEdge {
  edge: CompiledEdge;
  source: AudioNode;
  /** Per-edge gain: carries the modulation `amount`, crossfades, and makes disconnection exact. */
  gain: GainNode;
}

export interface RuntimeOptions {
  registry?: NodeRegistry;
  /** Crossfade time (s) for connecting/disconnecting edges. 0 switches instantly. */
  fadeTime?: number;
}

export const DEFAULT_FADE_TIME = 0.005;
/** Extra wall-clock margin before tearing down faded-out audio nodes (fade lands at 2× fadeTime). */
const TEARDOWN_MARGIN_MS = 30;

const isAudioParam = (target: AudioNode | AudioParam): target is AudioParam =>
  'setValueAtTime' in target;

/**
 * Owns the live Web Audio nodes for one graph and hot-patches them: each
 * `update` compiles the graph, diffs it against what's live and applies only
 * the differences. Works with any BaseAudioContext, so DSP tests can drive it
 * with an OfflineAudioContext.
 */
export class AudioGraphRuntime {
  private readonly nodes = new Map<string, AudioNodeHandle>();
  private readonly edges = new Map<string, LiveEdge>();
  private readonly ctx: BaseAudioContext;
  private readonly destination: AudioNode;
  private readonly registry: NodeRegistry;
  private readonly fadeTime: number;
  private current: CompiledGraph = EMPTY_COMPILED_GRAPH;

  constructor(ctx: BaseAudioContext, destination: AudioNode, options: RuntimeOptions = {}) {
    this.ctx = ctx;
    this.destination = destination;
    this.registry = options.registry ?? nodeRegistry;
    this.fadeTime = options.fadeTime ?? DEFAULT_FADE_TIME;
  }

  get nodeIds(): string[] {
    return [...this.nodes.keys()];
  }

  get edgeIds(): string[] {
    return [...this.edges.keys()];
  }

  getHandle(id: string): AudioNodeHandle | undefined {
    return this.nodes.get(id);
  }

  /** Brings the live audio graph in line with `graph`; returns the operations applied. */
  update(graph: Graph): PatchOp[] {
    const next = compileGraph(graph, this.registry);
    const ops = diffGraphs(this.current, next);
    this.apply(ops);
    this.current = next;
    return ops;
  }

  apply(ops: readonly PatchOp[]): void {
    const inputsChanged = new Set<string>();
    for (const op of ops) {
      switch (op.op) {
        case 'removeEdge': {
          const target = this.edges.get(op.id)?.edge.target.node;
          this.removeEdge(op.id);
          if (target) inputsChanged.add(target);
          break;
        }
        case 'removeNode':
          this.removeNode(op.id);
          inputsChanged.delete(op.id);
          break;
        case 'addNode':
          this.addNode(op.node);
          inputsChanged.add(op.node.id);
          break;
        case 'setParam':
          this.setParam(op.nodeId, op.paramId, op.value);
          break;
        case 'addEdge':
          if (this.addEdge(op.edge)) inputsChanged.add(op.edge.target.node);
          break;
        case 'setEdgeAmount':
          this.setEdgeAmount(op.id, op.amount);
          break;
      }
    }
    this.notifyInputs(inputsChanged);
  }

  /** Tears everything down. */
  clear(): void {
    this.apply(diffGraphs(this.current, EMPTY_COMPILED_GRAPH));
    this.current = EMPTY_COMPILED_GRAPH;
  }

  /** Delivers a note event to every live node that listens for notes. */
  dispatchNote(event: NoteEvent): void {
    for (const handle of this.nodes.values()) handle.onNote?.(event);
  }

  private addNode(node: CompiledNode): void {
    const definition = this.registry.get(node.type);
    if (!definition?.createAudio) return;
    try {
      const handle = definition.createAudio(
        { ctx: this.ctx, destination: this.destination },
        node.params,
      );
      this.nodes.set(node.id, handle);
    } catch (error) {
      // e.g. a worklet that failed to load: leave the node silent rather than break the patch.
      console.warn(`Could not create audio for ${node.type} node ${node.id}`, error);
    }
  }

  private removeNode(id: string): void {
    const handle = this.nodes.get(id);
    if (!handle) return;
    for (const [edgeId, live] of this.edges) {
      if (live.edge.source.node === id || live.edge.target.node === id) this.removeEdge(edgeId);
    }
    this.nodes.delete(id);
    // Edges fade out first; dispose once they're silent.
    this.afterFade(() => handle.dispose());
  }

  private setParam(nodeId: string, paramId: string, value: ParamValue): void {
    this.nodes.get(nodeId)?.setParam(paramId, value);
  }

  private addEdge(edge: CompiledEdge): boolean {
    const source = this.nodes.get(edge.source.node)?.outputs[edge.source.port];
    const target = this.nodes.get(edge.target.node)?.inputs[edge.target.port];
    if (!source || !target) return false;

    const gain = new GainNode(this.ctx, { gain: this.fadeTime > 0 ? 0 : edge.amount });
    if (this.fadeTime > 0) {
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(edge.amount, now + this.fadeTime);
    }
    source.connect(gain);
    if (isAudioParam(target)) gain.connect(target);
    else gain.connect(target);
    this.edges.set(edge.id, { edge, source, gain });
    return true;
  }

  private removeEdge(id: string): void {
    const live = this.edges.get(id);
    if (!live) return;
    this.edges.delete(id);
    const disconnect = () => {
      live.source.disconnect(live.gain);
      live.gain.disconnect();
    };
    if (this.fadeTime > 0) fadeOutParam(live.gain.gain, this.ctx, this.fadeTime);
    this.afterFade(disconnect);
  }

  private setEdgeAmount(id: string, amount: number): void {
    const live = this.edges.get(id);
    if (!live) return;
    live.edge = { ...live.edge, amount };
    smoothParam(live.gain.gain, amount, this.ctx);
  }

  /** Tells nodes which of their inputs are connected (e.g. to drop a default pitch source). */
  private notifyInputs(nodeIds: Iterable<string>): void {
    for (const id of nodeIds) {
      const handle = this.nodes.get(id);
      if (!handle?.onInputsChanged) continue;
      const connected = new Set<string>();
      for (const { edge } of this.edges.values()) {
        if (edge.target.node === id) connected.add(edge.target.port);
      }
      handle.onInputsChanged(connected);
    }
  }

  private afterFade(fn: () => void): void {
    if (this.fadeTime <= 0) fn();
    else setTimeout(fn, this.fadeTime * 2000 + TEARDOWN_MARGIN_MS);
  }
}
