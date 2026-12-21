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

/** Renders a graph offline through the real runtime; returns samples after the settle time. */
export async function renderGraph(graph: Graph, seconds = 0.5): Promise<Float32Array> {
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(seconds * TEST_SAMPLE_RATE),
    sampleRate: TEST_SAMPLE_RATE,
  });
  await loadWorklets(ctx);
  new AudioGraphRuntime(ctx, ctx.destination).update(graph);
  const samples = (await ctx.startRendering()).getChannelData(0);
  return samples.subarray(Math.round(SETTLE_SECONDS * TEST_SAMPLE_RATE));
}

export const noteOn = (note: number, velocity = 1): NoteEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  source: 'test',
});
export const noteOff = (note: number): NoteEvent => ({ kind: 'noteOff', note, source: 'test' });

/**
 * Renders `graph` for `stepSeconds` per step; before each step's audio, the
 * step's note events are dispatched (via OfflineAudioContext.suspend) and
 * idle voices are collected. `onStep` runs at each step boundary after the
 * events. Returns each step's samples, minus the first `skipSeconds`
 * (limiter settling).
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
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(steps.length * stepSeconds * SR),
    sampleRate: SR,
  });
  await loadWorklets(ctx);
  const runtime = new AudioGraphRuntime(ctx, ctx.destination, { fadeTime: 0 });
  runtime.update(graph);
  steps[0]!.forEach((e) => runtime.dispatchNote(e));
  onStep?.(runtime, 0);
  steps.slice(1).forEach((events, i) => {
    void ctx.suspend((i + 1) * stepSeconds).then(() => {
      runtime.collectIdleVoices();
      events.forEach((e) => runtime.dispatchNote(e));
      onStep?.(runtime, i + 1);
      return ctx.resume();
    });
  });
  const samples = (await ctx.startRendering()).getChannelData(0);
  const len = Math.round(stepSeconds * SR);
  return steps.map((_, i) =>
    samples.subarray(i * len + Math.round(skipSeconds * SR), (i + 1) * len),
  );
}
