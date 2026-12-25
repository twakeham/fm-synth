import { AudioGraphRuntime } from '@/audio/runtime';
import { loadWorklets } from '@/audio/worklets';
import type { NoteEvent } from '@/input/notes';
import type { Graph, GraphEdge, GraphNode, ParamValue } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';

export const TEST_SAMPLE_RATE = 48000;
/** Skipped at the start of renders so edge fade-ins and limiter lookahead settle. */
export const SETTLE_SECONDS = 0.05;

export function testNode(
  type: string,
  id: string,
  params: Record<string, ParamValue> = {},
): GraphNode {
  const node = nodeRegistry.createNode(type, { x: 0, y: 0 }, id);
  return { ...node, params: { ...node.params, ...params } };
}

/** Edge shorthand: `wire('a.out', 'b.in')`, optionally with a modulation amount. */
export function wire(from: string, to: string, amount?: number): GraphEdge {
  const [sourceNode, sourcePort] = from.split('.') as [string, string];
  const [targetNode, targetPort] = to.split('.') as [string, string];
  return {
    id: `${from}->${to}`,
    source: { node: sourceNode, port: sourcePort },
    target: { node: targetNode, port: targetPort },
    ...(amount !== undefined ? { amount } : {}),
  };
}

/** An Output node at unity volume, so rendered levels equal the signal reaching it. */
export const unityOutput = (id = 'out') => testNode('output', id, { volume: 1 });

/**
 * The note input every playable patch needs: Keyboard (`keys`) → `processors`
 * (Chord, Arpeggiator…, already-created nodes with `in`/`out` ports) → Voices
 * (id `kb`, so tests wire `kb.pitch`, `kb.gate`…).
 */
export function noteInput(
  voicesParams: Record<string, ParamValue> = {},
  processors: GraphNode[] = [],
): Graph {
  const chain = ['keys', ...processors.map((p) => p.id)];
  return {
    nodes: [testNode('keyboard', 'keys'), ...processors, testNode('voices', 'kb', voicesParams)],
    edges: chain.map((id, i) =>
      wire(
        `${id}.${i === 0 ? 'notes' : 'out'}`,
        i + 1 < chain.length ? `${chain[i + 1]}.in` : 'kb.notes',
      ),
    ),
  };
}

/** Merges partial graphs (e.g. `noteInput()` plus the synth it drives). */
export const mergeGraphs = (...graphs: Graph[]): Graph => ({
  nodes: graphs.flatMap((g) => g.nodes),
  edges: graphs.flatMap((g) => g.edges),
});

/**
 * A short burst (~30 ms, `hz` sine, peak 1) at the very start of the render,
 * without notes: an LFO square wave gates an envelope on a VCA. Its output
 * is `blip.out`. Renders skip SETTLE_SECONDS, so the burst itself is mostly
 * skipped: use it to measure what effects do afterwards.
 */
export function blipSource(hz = 1000): Graph {
  return {
    nodes: [
      testNode('lfo', 'blipGate', { shape: 'square', bipolar: false, rate: 0.1 }),
      testNode('envelope', 'blipEnv', { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 }),
      testNode('operator', 'blipOsc', { mode: 'fixed', frequency: hz }),
      testNode('gain', 'blip', { gain: 0 }),
    ],
    edges: [
      wire('blipGate.out', 'blipEnv.gate'),
      wire('blipEnv.out', 'blip.gain', 1),
      wire('blipOsc.out', 'blip.in'),
    ],
  };
}

/** Renders a graph offline through the real runtime; returns samples after the settle time. */
export async function renderGraph(graph: Graph, seconds = 0.5): Promise<Float32Array> {
  return (await renderGraphChannels(graph, seconds, 1))[0]!;
}

/** Like `renderGraph`, but into `channels` output channels (2 = [left, right]). */
export async function renderGraphChannels(
  graph: Graph,
  seconds = 0.5,
  channels = 2,
): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext({
    numberOfChannels: channels,
    length: Math.round(seconds * TEST_SAMPLE_RATE),
    sampleRate: TEST_SAMPLE_RATE,
  });
  await loadWorklets(ctx);
  new AudioGraphRuntime(ctx, ctx.destination).update(graph);
  const buffer = await ctx.startRendering();
  const skip = Math.round(SETTLE_SECONDS * TEST_SAMPLE_RATE);
  return Array.from({ length: channels }, (_, c) => buffer.getChannelData(c).subarray(skip));
}

export const noteOn = (note: number, velocity = 1): NoteEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  source: 'test',
});
export const noteOff = (note: number): NoteEvent => ({ kind: 'noteOff', note, source: 'test' });

/** One render quantum: OfflineAudioContext can only suspend on these boundaries. */
const QUANTUM_SECONDS = 128 / TEST_SAMPLE_RATE;

/**
 * Renders `graph` (stereo, `seconds` long) with `notes` held from the start,
 * and returns how many times faster than realtime it rendered.
 */
export async function renderSpeed(graph: Graph, notes = 0, seconds = 2): Promise<number> {
  const ctx = new OfflineAudioContext({
    numberOfChannels: 2,
    length: Math.round(seconds * TEST_SAMPLE_RATE),
    sampleRate: TEST_SAMPLE_RATE,
  });
  await loadWorklets(ctx);
  const runtime = new AudioGraphRuntime(ctx, ctx.destination, { fadeTime: 0 });
  runtime.update(graph);
  for (let n = 0; n < notes; n++) runtime.dispatchNote(noteOn(48 + n * 3));
  runtime.tickNotes();
  const start = performance.now();
  await ctx.startRendering();
  return seconds / ((performance.now() - start) / 1000);
}
/** How often note generators (Arpeggiator) are ticked during renders, like the engine's 25 ms. */
const TICK_SECONDS = 20 * QUANTUM_SECONDS;

/**
 * Renders `graph` for `stepSeconds` per step; before each step's audio, the
 * step's note events are dispatched (via OfflineAudioContext.suspend) and
 * idle voices are collected. Between steps, note generators are ticked about
 * every 27 ms, as the engine's scheduler does. `onStep` runs at each step
 * boundary after the events. Returns each step's samples, minus the first
 * `skipSeconds` (limiter settling).
 */
export async function renderNoteSteps(
  graph: Graph,
  steps: NoteEvent[][],
  {
    stepSeconds = 0.2,
    skipSeconds = 0.02,
    onStep,
  }: {
    stepSeconds?: number;
    skipSeconds?: number;
    onStep?: (runtime: AudioGraphRuntime, step: number) => void;
  } = {},
): Promise<Float32Array[]> {
  const SR = TEST_SAMPLE_RATE;
  const total = steps.length * stepSeconds;
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(total * SR),
    sampleRate: SR,
  });
  await loadWorklets(ctx);
  const runtime = new AudioGraphRuntime(ctx, ctx.destination, { fadeTime: 0 });
  runtime.update(graph);
  steps[0]!.forEach((e) => runtime.dispatchNote(e));
  runtime.tickNotes();
  onStep?.(runtime, 0);

  // Suspend points (in render quanta): step boundaries, plus regular ticks.
  const quantum = (seconds: number) => Math.round(seconds / QUANTUM_SECONDS);
  const stepAt = new Map(steps.slice(1).map((_, i) => [quantum((i + 1) * stepSeconds), i + 1]));
  const points = new Set(stepAt.keys());
  for (let t = TICK_SECONDS; t < total; t += TICK_SECONDS) points.add(quantum(t));
  for (const point of points) {
    if (point <= 0 || point * QUANTUM_SECONDS >= total) continue;
    void ctx.suspend(point * QUANTUM_SECONDS).then(() => {
      const step = stepAt.get(point);
      runtime.collectIdleVoices();
      if (step !== undefined) {
        steps[step]!.forEach((e) => runtime.dispatchNote(e));
        onStep?.(runtime, step);
      }
      // Each step's events count as one chord: generators tick after all of them.
      runtime.tickNotes();
      return ctx.resume();
    });
  }
  const samples = (await ctx.startRendering()).getChannelData(0);
  const len = Math.round(stepSeconds * SR);
  return steps.map((_, i) =>
    samples.subarray(i * len + Math.round(skipSeconds * SR), (i + 1) * len),
  );
}
