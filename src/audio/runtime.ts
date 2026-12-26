import type { NoteProcessor } from '@/input/noteProcessor';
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
import { compileNoteChain, type CompiledNoteNode } from './noteChain';
import { fadeOutParam, resyncRamps, smoothParam } from './params';
import type { AudioNodeHandle } from './types';
import { VoicePool, type VoiceStats } from './voicePool';

interface LiveNode {
  node: CompiledNode;
  /** One handle for a global node; one per voice for a voice node. */
  handles: AudioNodeHandle[];
}

/** One connection of an edge: per voice for voice edges, a single one for global edges. */
interface Link {
  source: AudioNode;
  /** Carries the modulation `amount`, crossfades, and makes disconnection exact. */
  gain: GainNode;
  /**
   * Voice → global edges: passes this voice's signal only while the voice is
   * active. `connected` is false while the voice is parked (gate → gain cut).
   */
  gate?: { node: GainNode; activity: ConstantSourceNode; voice: number; connected: boolean };
  /**
   * Edges into feedback inputs: the Web Audio spec mutes cycles that contain
   * no DelayNode (Firefox does; Chromium happens not to), so these edges
   * carry one (0 s; one render quantum when inside a cycle).
   */
  loop?: DelayNode;
}

interface LiveEdge {
  edge: CompiledEdge;
  links: Link[];
}

interface LiveNoteNode extends CompiledNoteNode {
  processor: NoteProcessor;
}

export interface RuntimeOptions {
  registry?: NodeRegistry;
  /** Crossfade time (s) for connecting/disconnecting edges. 0 switches instantly. */
  fadeTime?: number;
  /** Called when the number of active or total voices changes. */
  onVoicesChange?: (stats: VoiceStats) => void;
}

export const DEFAULT_FADE_TIME = 0.005;
/**
 * How far ahead (s) note generators schedule events. Covers the engine's
 * 25 ms tick plus main-thread jitter; it's also the most an arpeggio can run
 * on after its keys are released.
 */
export const NOTE_LOOKAHEAD = 0.075;
/** Extra wall-clock margin before tearing down faded-out audio nodes (teardown waits 2× fadeTime). */
const TEARDOWN_MARGIN_MS = 30;
/** Max delay of the loop-breaking DelayNode on feedback edges (only ever 0 or one quantum). */
const LOOP_DELAY_MAX = 0.01;

/**
 * Owns the live Web Audio nodes for one graph and hot-patches them: each
 * `update` compiles the graph, diffs it against what's live and applies only
 * the differences. Voice-domain nodes are built once per voice and driven by
 * a VoicePool. Works with any BaseAudioContext, so DSP tests can drive it
 * with an OfflineAudioContext.
 */
export class AudioGraphRuntime {
  private readonly nodes = new Map<string, LiveNode>();
  private readonly edges = new Map<string, LiveEdge>();
  private readonly ctx: BaseAudioContext;
  private readonly destination: AudioNode;
  private readonly registry: NodeRegistry;
  private readonly fadeTime: number;
  private readonly voices: VoicePool;
  private current: CompiledGraph = EMPTY_COMPILED_GRAPH;
  private noteChain: LiveNoteNode[] = [];
  /** Whether the Voices node is fed from the Keyboard (through `noteChain`). */
  private connected = false;

  constructor(ctx: BaseAudioContext, destination: AudioNode, options: RuntimeOptions = {}) {
    this.ctx = ctx;
    this.destination = destination;
    this.registry = options.registry ?? nodeRegistry;
    this.fadeTime = options.fadeTime ?? DEFAULT_FADE_TIME;
    this.voices = new VoicePool(
      ctx,
      {
        deliver: (voice, event) => {
          for (const live of this.voiceNodes()) live.handles[voice]?.onNote?.(event);
        },
        isIdle: (voice) => {
          let reporters = 0;
          for (const live of this.voiceNodes()) {
            const handle = live.handles[voice];
            if (!handle?.isIdle) continue;
            if (!handle.isIdle()) return false;
            reporters++;
          }
          return reporters ? true : null;
        },
        setConnected: (voice, connected) => {
          // The voice's params weren't evaluated while it was parked.
          if (connected) resyncRamps(this.ctx);
          for (const { links } of this.edges.values()) {
            for (const link of links)
              if (link.gate?.voice === voice) this.setGateConnected(link, connected);
          }
        },
      },
      options.onVoicesChange,
    );
  }

  get nodeIds(): string[] {
    return [...this.nodes.keys()];
  }

  get edgeIds(): string[] {
    return [...this.edges.keys()];
  }

  get voiceStats(): VoiceStats {
    return this.voices.stats;
  }

  /** A node's handle (voice 0's for voice nodes). */
  getHandle(id: string): AudioNodeHandle | undefined {
    return this.nodes.get(id)?.handles[0];
  }

  /** All of a node's handles: one per voice for voice nodes. */
  getHandles(id: string): readonly AudioNodeHandle[] {
    return this.nodes.get(id)?.handles ?? [];
  }

  /** Brings the live audio graph in line with `graph`; returns the operations applied. */
  update(graph: Graph): PatchOp[] {
    const next = compileGraph(graph, this.registry);
    const ops = diffGraphs(this.current, next);
    // Voice nodes are rebuilt by the ops whenever the count changes.
    this.voices.resize(next.voiceCount);
    this.apply(ops);
    this.current = next;
    this.updateNoteChain(compileNoteChain(graph, this.registry));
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
    this.voices.dispose();
  }

  /**
   * Plays a note event on the voices, through the note processors (e.g. Chord,
   * Arpeggiator) between the Keyboard and the Voices node. Ignored when the
   * Voices node isn't fed from the Keyboard (or there is none).
   */
  dispatchNote(event: NoteEvent): void {
    if (this.connected) this.playNotes(this.runChain([event], 0));
  }

  /**
   * Asks note generators (the Arpeggiator) for the events due within the
   * look-ahead window and plays them; call regularly while audio runs.
   */
  tickNotes(lookahead = NOTE_LOOKAHEAD): void {
    if (!this.connected) return;
    const now = this.ctx.currentTime;
    this.noteChain.forEach(({ processor }, i) => {
      const events = processor.tick?.(now, now + lookahead);
      if (events?.length) this.playNotes(this.runChain(events, i + 1));
    });
  }

  /** Passes events through the note processors from index `from` on. */
  private runChain(events: NoteEvent[], from: number): NoteEvent[] {
    const now = this.ctx.currentTime;
    for (const { processor } of this.noteChain.slice(from)) {
      events = events.flatMap((e) => processor.process(e, now));
    }
    return events;
  }

  private playNotes(events: NoteEvent[]): void {
    for (const e of events) this.voices.dispatch(e);
  }

  /** Ids of the note processors notes pass through, in order. */
  get noteChainIds(): string[] {
    return this.noteChain.map((n) => n.id);
  }

  /** Frees voices whose sound has died away; call regularly while audio runs. */
  collectIdleVoices(): void {
    this.voices.collectIdle();
  }

  private *voiceNodes(): Iterable<LiveNode> {
    for (const live of this.nodes.values()) if (live.node.domain === 'voice') yield live;
  }

  /**
   * Keeps processors (and what they're holding) across param changes. If the
   * chain itself changes (or is connected/disconnected), notes started through
   * the old one can't be released through the new one, so every voice is
   * released first.
   */
  private updateNoteChain(compiled: CompiledNoteNode[] | null): void {
    const next = compiled ?? [];
    const same =
      (compiled !== null) === this.connected &&
      next.length === this.noteChain.length &&
      next.every((n, i) => n.id === this.noteChain[i]!.id && n.type === this.noteChain[i]!.type);
    if (!same) {
      this.voices.dispatch({ kind: 'allNotesOff', source: 'note-chain' });
      this.connected = compiled !== null;
      this.noteChain = next.map((n) => ({
        ...n,
        processor: this.registry.get(n.type)!.createNoteProcessor!(n.params),
      }));
      return;
    }
    next.forEach((n, i) => {
      const live = this.noteChain[i]!;
      const changed = Object.keys(n.params).some((k) => n.params[k] !== live.params[k]);
      if (!changed) return;
      live.processor.setParams(n.params);
      this.noteChain[i] = { ...live, params: n.params };
    });
  }

  private addNode(node: CompiledNode): void {
    const definition = this.registry.get(node.type);
    if (!definition?.createAudio) return;
    const count = node.domain === 'voice' ? this.voices.size : 1;
    const handles: AudioNodeHandle[] = [];
    try {
      for (let i = 0; i < count; i++) {
        handles.push(
          definition.createAudio({ ctx: this.ctx, destination: this.destination }, node.params),
        );
      }
      this.nodes.set(node.id, { node, handles });
    } catch (error) {
      // e.g. a worklet that failed to load: leave the node silent rather than break the patch.
      for (const handle of handles) handle.dispose();
      console.warn(`Could not create audio for ${node.type} node ${node.id}`, error);
    }
  }

  private removeNode(id: string): void {
    const live = this.nodes.get(id);
    if (!live) return;
    for (const [edgeId, { edge }] of this.edges) {
      if (edge.source.node === id || edge.target.node === id) this.removeEdge(edgeId);
    }
    this.nodes.delete(id);
    // Edges fade out first; dispose once they're silent.
    this.afterFade(() => live.handles.forEach((handle) => handle.dispose()));
  }

  private setParam(nodeId: string, paramId: string, value: ParamValue): void {
    for (const handle of this.nodes.get(nodeId)?.handles ?? []) handle.setParam(paramId, value);
  }

  /**
   * Connects an edge for every voice it spans: voice → voice pairs each voice
   * with itself, global → voice fans out to every voice, and voice → global
   * sums every voice (each gated by its activity).
   */
  private addEdge(edge: CompiledEdge): boolean {
    const source = this.nodes.get(edge.source.node);
    const target = this.nodes.get(edge.target.node);
    if (!source || !target) return false;
    const sourceVoice = source.node.domain === 'voice';
    const targetVoice = target.node.domain === 'voice';
    const count = Math.max(source.handles.length, target.handles.length);
    const pairs = Array.from({ length: count }, (_, i) => ({
      from: source.handles[sourceVoice ? i : 0]?.outputs[edge.source.port],
      to: target.handles[targetVoice ? i : 0]?.inputs[edge.target.port],
      voice: i,
      activity: sourceVoice && !targetVoice ? this.voices.activity(i) : undefined,
    }));
    if (!pairs.length || pairs.some((p) => !p.from || !p.to)) return false;

    const closesLoops = this.registry
      .getPorts(target.node.type)
      ?.inputs.some((p) => p.id === edge.target.port && p.feedback);
    const links = pairs.map(({ from, to, voice, activity }): Link => {
      const gain = new GainNode(this.ctx, { gain: this.fadeTime > 0 ? 0 : edge.amount });
      if (this.fadeTime > 0) smoothParam(gain.gain, edge.amount, this.ctx, this.fadeTime);
      let gate: Link['gate'];
      if (activity) {
        gate = { node: new GainNode(this.ctx, { gain: 0 }), activity, voice, connected: false };
        activity.connect(gate.node.gain);
        from!.connect(gate.node);
      } else {
        from!.connect(gain);
      }
      const loop = closesLoops
        ? new DelayNode(this.ctx, { delayTime: 0, maxDelayTime: LOOP_DELAY_MAX })
        : undefined;
      // `connect` is overloaded for AudioNode and AudioParam targets.
      if (loop) gain.connect(loop).connect(to as AudioNode);
      else gain.connect(to as AudioNode);
      const link: Link = {
        source: from!,
        gain,
        ...(gate ? { gate } : {}),
        ...(loop ? { loop } : {}),
      };
      if (gate) this.setGateConnected(link, this.voices.isConnected(voice));
      return link;
    });
    this.edges.set(edge.id, { edge, links });
    return true;
  }

  private setGateConnected(link: Link, connected: boolean): void {
    const { gate } = link;
    if (!gate || gate.connected === connected) return;
    gate.connected = connected;
    if (connected) gate.node.connect(link.gain);
    else gate.node.disconnect(link.gain);
  }

  private removeEdge(id: string): void {
    const live = this.edges.get(id);
    if (!live) return;
    this.edges.delete(id);
    if (this.fadeTime > 0) {
      for (const link of live.links) fadeOutParam(link.gain.gain, this.ctx, this.fadeTime);
    }
    this.afterFade(() => {
      for (const { source, gain, gate, loop } of live.links) {
        loop?.disconnect();
        source.disconnect(gate?.node ?? gain);
        if (gate) {
          gate.activity.disconnect(gate.node.gain);
          gate.node.disconnect();
        }
        gain.disconnect();
      }
    });
  }

  private setEdgeAmount(id: string, amount: number): void {
    const live = this.edges.get(id);
    if (!live) return;
    live.edge = { ...live.edge, amount };
    for (const link of live.links) smoothParam(link.gain.gain, amount, this.ctx);
  }

  /** Tells nodes which of their inputs are connected (e.g. to drop a default pitch source). */
  private notifyInputs(nodeIds: Iterable<string>): void {
    for (const id of nodeIds) {
      const live = this.nodes.get(id);
      if (!live?.handles[0]?.onInputsChanged) continue;
      const connected = new Set<string>();
      for (const { edge } of this.edges.values()) {
        if (edge.target.node === id) connected.add(edge.target.port);
      }
      for (const handle of live.handles) handle.onInputsChanged?.(connected);
    }
  }

  private afterFade(fn: () => void): void {
    if (this.fadeTime <= 0) fn();
    else setTimeout(fn, this.fadeTime * 2000 + TEARDOWN_MARGIN_MS);
  }
}
