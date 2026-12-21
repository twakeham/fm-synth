import { describe, expect, it } from 'vitest';
import type { Graph, GraphNode, ParamValue } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { estimateFrequency, magnitudeAt, peak, renderOffline } from '@/test/audio/analysis';
import { AudioGraphRuntime } from './runtime';

const SETTLE_SECONDS = 0.05;

function node(type: string, id: string, params: Record<string, ParamValue> = {}): GraphNode {
  const n = nodeRegistry.createNode(type, { x: 0, y: 0 }, id);
  return { ...n, params: { ...n.params, ...params } };
}

/** Operator → Output, with optional operator params. */
function toneGraph(operatorParams: Record<string, ParamValue> = {}, connected = true): Graph {
  return {
    nodes: [node('operator', 'op', operatorParams), node('output', 'out', { volume: 1 })],
    edges: connected
      ? [{ id: 'e', source: { node: 'op', port: 'out' }, target: { node: 'out', port: 'in' } }]
      : [],
  };
}

async function render(build: (runtime: AudioGraphRuntime) => void, seconds = 0.5) {
  const { samples, sampleRate } = await renderOffline({ seconds }, (ctx) => {
    build(new AudioGraphRuntime(ctx, ctx.destination));
  });
  // Skip the start so limiter lookahead and smoothing don't affect measurements.
  return { samples: samples.subarray(Math.round(SETTLE_SECONDS * sampleRate)), sampleRate };
}

describe('AudioGraphRuntime (offline render)', () => {
  it('plays an unconnected-pitch operator at the 440 Hz reference in ratio mode', async () => {
    const { samples, sampleRate } = await render((rt) => rt.rebuild(toneGraph()));
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(440, 0);
    expect(peak(samples)).toBeCloseTo(1, 1);
  });

  it('multiplies the reference pitch by the ratio', async () => {
    const { samples, sampleRate } = await render((rt) => rt.rebuild(toneGraph({ ratio: 2 })));
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(880, 0);
  });

  it('plays the fixed frequency in fixed mode', async () => {
    const { samples, sampleRate } = await render((rt) =>
      rt.rebuild(toneGraph({ mode: 'fixed', frequency: 1000 })),
    );
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(1000, 0);
  });

  it('applies detune in cents', async () => {
    const { samples, sampleRate } = await render((rt) =>
      rt.rebuild(toneGraph({ mode: 'fixed', frequency: 440, detune: 100 })),
    );
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(440 * 2 ** (1 / 12), 0);
  });

  it('scales by operator level and output volume', async () => {
    const graph = toneGraph({ level: 0.5 });
    graph.nodes[1] = node('output', 'out', { volume: 0.5 });
    const { samples } = await render((rt) => rt.rebuild(graph));
    expect(peak(samples)).toBeCloseTo(0.25, 2);
  });

  it('produces odd harmonics for a square wave', async () => {
    const { samples, sampleRate } = await render((rt) =>
      rt.rebuild(toneGraph({ waveform: 'square', mode: 'fixed', frequency: 500 })),
    );
    const fundamental = magnitudeAt(samples, sampleRate, 500);
    expect(magnitudeAt(samples, sampleRate, 1500) / fundamental).toBeCloseTo(1 / 3, 1);
    expect(magnitudeAt(samples, sampleRate, 1000) / fundamental).toBeLessThan(0.02);
  });

  it('is silent when the operator is not connected to the output', async () => {
    const { samples } = await render((rt) => rt.rebuild(toneGraph({}, false)));
    expect(peak(samples)).toBe(0);
  });

  it('applies edge amounts as gain', async () => {
    const graph = toneGraph();
    graph.edges[0]!.amount = 0.5;
    const { samples } = await render((rt) => rt.rebuild(graph));
    expect(peak(samples)).toBeCloseTo(0.5, 2);
  });

  it('skips nodes without audio and edges to them', async () => {
    const graph = toneGraph();
    graph.nodes.push(node('comment', 'note'));
    let runtime!: AudioGraphRuntime;
    await render((rt) => {
      runtime = rt;
      rt.rebuild(graph);
    });
    expect(runtime.nodeCount).toBe(2);
    expect(runtime.edgeCount).toBe(1);
  });
});
