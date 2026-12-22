import { describe, expect, it } from 'vitest';
import type { Graph, GraphNode, ParamValue } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { estimateFrequency, magnitudeAt, peak, renderOffline } from '@/test/audio/analysis';
import { AudioGraphRuntime, type RuntimeOptions } from './runtime';
import { loadWorklets } from './worklets';

const SAMPLE_RATE = 48000;
const SETTLE_SECONDS = 0.05;

function node(type: string, id: string, params: Record<string, ParamValue> = {}): GraphNode {
  const n = nodeRegistry.createNode(type, { x: 0, y: 0 }, id);
  return { ...n, params: { ...n.params, ...params } };
}

/** Operator → Output, with optional operator params. */
function toneGraph(
  operatorParams: Record<string, ParamValue> = {},
  { connected = true, amount }: { connected?: boolean; amount?: number } = {},
): Graph {
  return {
    nodes: [node('operator', 'op', operatorParams), node('output', 'out', { volume: 1 })],
    edges: connected
      ? [
          {
            id: 'e',
            source: { node: 'op', port: 'out' },
            target: { node: 'out', port: 'in' },
            ...(amount !== undefined ? { amount } : {}),
          },
        ]
      : [],
  };
}

const slice = (samples: Float32Array, from: number, to: number) =>
  samples.subarray(Math.round(from * SAMPLE_RATE), Math.round(to * SAMPLE_RATE));

async function render(graph: Graph, seconds = 0.5) {
  const { samples, sampleRate } = await renderOffline(
    { seconds, sampleRate: SAMPLE_RATE },
    async (ctx) => {
      await loadWorklets(ctx);
      new AudioGraphRuntime(ctx, ctx.destination).update(graph);
    },
  );
  // Skip the start so the edge fade-in and limiter lookahead don't affect measurements.
  return { samples: slice(samples, SETTLE_SECONDS, seconds), sampleRate };
}

/**
 * Renders `before`, then hot-patches to `after` at `switchAt` seconds (via
 * OfflineAudioContext.suspend), returning the full render and the ops applied.
 */
async function renderWithChange(
  before: Graph,
  after: Graph,
  { seconds = 0.6, switchAt = 0.3, options = {} as RuntimeOptions } = {},
) {
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(seconds * SAMPLE_RATE),
    sampleRate: SAMPLE_RATE,
  });
  await loadWorklets(ctx);
  const runtime = new AudioGraphRuntime(ctx, ctx.destination, options);
  runtime.update(before);
  const handleBefore = runtime.getHandle('op');
  let ops: string[] = [];
  void ctx.suspend(switchAt).then(() => {
    ops = runtime.update(after).map((o) => o.op);
    return ctx.resume();
  });
  const samples = (await ctx.startRendering()).getChannelData(0);
  return { samples, ops, runtime, sameOperator: runtime.getHandle('op') === handleBefore };
}

describe('AudioGraphRuntime: initial build (offline render)', () => {
  it('plays an unconnected-pitch operator at the 440 Hz reference in ratio mode', async () => {
    const { samples, sampleRate } = await render(toneGraph());
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(440, 0);
    expect(peak(samples)).toBeCloseTo(1, 1);
  });

  it('multiplies the reference pitch by the ratio', async () => {
    const { samples, sampleRate } = await render(toneGraph({ ratio: 2 }));
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(880, 0);
  });

  it('plays the fixed frequency in fixed mode', async () => {
    const { samples, sampleRate } = await render(toneGraph({ mode: 'fixed', frequency: 1000 }));
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(1000, 0);
  });

  it('applies detune in cents', async () => {
    const { samples, sampleRate } = await render(
      toneGraph({ mode: 'fixed', frequency: 440, detune: 100 }),
    );
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(440 * 2 ** (1 / 12), 0);
  });

  it('scales by operator level and output volume', async () => {
    const graph = toneGraph({ level: 0.5 });
    graph.nodes[1] = node('output', 'out', { volume: 0.5 });
    const { samples } = await render(graph);
    expect(peak(samples)).toBeCloseTo(0.25, 2);
  });

  it('produces odd harmonics for a square wave', async () => {
    const { samples, sampleRate } = await render(
      toneGraph({ waveform: 'square', mode: 'fixed', frequency: 500 }),
    );
    const fundamental = magnitudeAt(samples, sampleRate, 500);
    expect(magnitudeAt(samples, sampleRate, 1500) / fundamental).toBeCloseTo(1 / 3, 1);
    expect(magnitudeAt(samples, sampleRate, 1000) / fundamental).toBeLessThan(0.02);
  });

  it('is silent when the operator is not connected to the output', async () => {
    const { samples } = await render(toneGraph({}, { connected: false }));
    expect(peak(samples)).toBe(0);
  });

  it('applies edge amounts as gain', async () => {
    const { samples } = await render(toneGraph({}, { amount: 0.5 }));
    expect(peak(samples)).toBeCloseTo(0.5, 2);
  });

  it('skips nodes without audio', async () => {
    const graph = toneGraph();
    graph.nodes.push(node('comment', 'note'));
    let runtime!: AudioGraphRuntime;
    await renderOffline({ seconds: 0.05 }, async (ctx) => {
      await loadWorklets(ctx);
      runtime = new AudioGraphRuntime(ctx, ctx.destination);
      runtime.update(graph);
    });
    expect(runtime.nodeIds).toEqual(['op', 'out']);
    expect(runtime.edgeIds).toEqual(['e']);
  });
});

describe('AudioGraphRuntime: hot-patching while rendering', () => {
  it('changes a param in place without recreating the node', async () => {
    const { samples, ops, sameOperator } = await renderWithChange(
      toneGraph(),
      toneGraph({ ratio: 2 }),
    );
    expect(ops).toEqual(['setParam']);
    expect(sameOperator).toBe(true);
    expect(estimateFrequency(slice(samples, 0.05, 0.29), SAMPLE_RATE)).toBeCloseTo(440, 0);
    expect(estimateFrequency(slice(samples, 0.4, 0.6), SAMPLE_RATE)).toBeCloseTo(880, 0);
  });

  it('connects an edge live', async () => {
    const { samples, ops } = await renderWithChange(
      toneGraph({}, { connected: false }),
      toneGraph(),
    );
    expect(ops).toEqual(['addEdge']);
    expect(peak(slice(samples, 0, 0.29))).toBe(0);
    expect(estimateFrequency(slice(samples, 0.35, 0.6), SAMPLE_RATE)).toBeCloseTo(440, 0);
  });

  it('disconnects an edge live', async () => {
    const { samples, ops } = await renderWithChange(
      toneGraph(),
      toneGraph({}, { connected: false }),
    );
    expect(ops).toEqual(['removeEdge']);
    expect(peak(slice(samples, 0.1, 0.29))).toBeGreaterThan(0.9);
    expect(peak(slice(samples, 0.32, 0.6))).toBe(0);
  });

  it('removes a node live', async () => {
    const after = toneGraph();
    after.nodes = after.nodes.filter((n) => n.id !== 'op');
    after.edges = [];
    const { samples, ops, runtime } = await renderWithChange(toneGraph(), after);
    expect(ops).toEqual(['removeEdge', 'removeNode']);
    expect(runtime.nodeIds).toEqual(['out']);
    expect(peak(slice(samples, 0.32, 0.6))).toBe(0);
  });

  it('changes an edge amount live', async () => {
    const { samples, ops } = await renderWithChange(toneGraph(), toneGraph({}, { amount: 0.25 }));
    expect(ops).toEqual(['setEdgeAmount']);
    expect(peak(slice(samples, 0.1, 0.29))).toBeCloseTo(1, 1);
    expect(peak(slice(samples, 0.4, 0.6))).toBeCloseTo(0.25, 2);
  });

  it('crossfades disconnection so there is no click', async () => {
    // A hard cut mid-cycle jumps by up to ~1.0; a 440 Hz unit sine never moves
    // more than 2π·440/48000 ≈ 0.058 between samples.
    const maxStep = (s: Float32Array) =>
      s.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - s[i - 1]!)) : m), 0);
    const faded = await renderWithChange(toneGraph(), toneGraph({}, { connected: false }));
    const hard = await renderWithChange(toneGraph(), toneGraph({}, { connected: false }), {
      options: { fadeTime: 0 },
    });
    expect(maxStep(slice(faded.samples, 0.28, 0.33))).toBeLessThan(0.07);
    expect(maxStep(slice(hard.samples, 0.28, 0.33))).toBeGreaterThan(0.1);
  });
});
