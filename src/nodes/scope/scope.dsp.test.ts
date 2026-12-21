import { describe, expect, it } from 'vitest';
import { AudioGraphRuntime } from '@/audio/runtime';
import type { Graph } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { estimateFrequency, peak } from '@/test/audio/analysis';

const SAMPLE_RATE = 48000;

function graph(throughScope: boolean): Graph {
  const op = nodeRegistry.createNode('operator', { x: 0, y: 0 }, 'op');
  const scope = nodeRegistry.createNode('scope', { x: 0, y: 0 }, 'scope');
  const out = {
    ...nodeRegistry.createNode('output', { x: 0, y: 0 }, 'out'),
    params: { volume: 1 },
  };
  const edge = (id: string, from: string, to: string) => ({
    id,
    source: { node: from, port: 'out' },
    target: { node: to, port: 'in' },
  });
  return {
    nodes: [op, scope, out],
    edges: throughScope
      ? [edge('a', 'op', 'scope'), edge('b', 'scope', 'out')]
      : [edge('a', 'op', 'scope'), edge('c', 'op', 'out')],
  };
}

async function render(g: Graph) {
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: SAMPLE_RATE / 2,
    sampleRate: SAMPLE_RATE,
  });
  const runtime = new AudioGraphRuntime(ctx, ctx.destination);
  runtime.update(g);
  const samples = (await ctx.startRendering()).getChannelData(0).subarray(SAMPLE_RATE / 20);
  return { samples, analyser: runtime.getHandle('scope')!.analyser! };
}

describe('Scope audio', () => {
  it('passes audio through unchanged', async () => {
    const through = await render(graph(true));
    const direct = await render(graph(false));
    expect(estimateFrequency(through.samples, SAMPLE_RATE)).toBeCloseTo(440, 0);
    expect(peak(through.samples)).toBeCloseTo(peak(direct.samples), 3);
  });

  it('feeds its analyser tap', async () => {
    const { analyser } = await render(graph(true));
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    expect(peak(data)).toBeCloseTo(1, 1);
  });
});
