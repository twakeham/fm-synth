import { describe, expect, it } from 'vitest';
import { PREVIEW_SAMPLE_RATE, ScopePreview } from '@/audio/preview';
import { AudioGraphRuntime } from '@/audio/runtime';
import { loadWorklets } from '@/audio/worklets';
import type { Graph, GraphEdge, ParamValue } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import {
  estimateFrequency as estimateFrequencyRef,
  magnitudeAt,
  peak,
} from '@/test/audio/analysis';
import { SCOPE_CHANNELS } from './audio';
import { estimateFrequency } from './draw';

const SAMPLE_RATE = 48000;

const edge = (
  id: string,
  from: string,
  fromPort: string,
  to: string,
  toPort: string,
): GraphEdge => ({
  id,
  source: { node: from, port: fromPort },
  target: { node: to, port: toPort },
});

function operator(id: string, params: Record<string, ParamValue> = {}) {
  const n = nodeRegistry.createNode('operator', { x: 0, y: 0 }, id);
  return { ...n, params: { ...n.params, ...params } };
}

/** Two operators (440 Hz and fixed 1000 Hz at half level) into scope channels 1 and 2. */
function twoChannelGraph(toOutput: boolean): Graph {
  const out = {
    ...nodeRegistry.createNode('output', { x: 0, y: 0 }, 'out'),
    params: { volume: 1 },
  };
  return {
    nodes: [
      operator('a'),
      operator('b', { mode: 'fixed', frequency: 1000, level: 0.5 }),
      nodeRegistry.createNode('scope', { x: 0, y: 0 }, 'scope'),
      out,
    ],
    edges: [
      edge('a1', 'a', 'out', 'scope', 'in1'),
      edge('b2', 'b', 'out', 'scope', 'in2'),
      ...(toOutput ? [edge('o', 'scope', 'out2', 'out', 'in')] : []),
    ],
  };
}

describe('Scope audio channels', () => {
  it('has one analyser per channel, each seeing only its own input', async () => {
    const ctx = new OfflineAudioContext({
      numberOfChannels: 1,
      length: SAMPLE_RATE / 4,
      sampleRate: SAMPLE_RATE,
    });
    await loadWorklets(ctx);
    const runtime = new AudioGraphRuntime(ctx, ctx.destination);
    runtime.update(twoChannelGraph(false));
    await ctx.startRendering();

    const analysers = runtime.getHandle('scope')!.analysers!;
    expect(analysers).toHaveLength(SCOPE_CHANNELS);
    const read = (i: number) => {
      const data = new Float32Array(analysers[i]!.fftSize);
      analysers[i]!.getFloatTimeDomainData(data);
      return data;
    };
    expect(estimateFrequencyRef(read(0), SAMPLE_RATE)).toBeCloseTo(440, 0);
    expect(estimateFrequencyRef(read(1), SAMPLE_RATE)).toBeCloseTo(1000, 0);
    expect(peak(read(1))).toBeCloseTo(0.5, 1);
    expect(peak(read(2))).toBe(0);
  });

  it('passes each channel through to its own output', async () => {
    const ctx = new OfflineAudioContext({
      numberOfChannels: 1,
      length: SAMPLE_RATE / 4,
      sampleRate: SAMPLE_RATE,
    });
    await loadWorklets(ctx);
    new AudioGraphRuntime(ctx, ctx.destination).update(twoChannelGraph(true));
    const samples = (await ctx.startRendering()).getChannelData(0).subarray(SAMPLE_RATE / 20);
    // Only channel 2 (1000 Hz at 0.5) is routed to the output.
    expect(estimateFrequencyRef(samples, SAMPLE_RATE)).toBeCloseTo(1000, 0);
    expect(peak(samples)).toBeCloseTo(0.5, 1);
    expect(magnitudeAt(samples, SAMPLE_RATE, 440)).toBeLessThan(0.01);
  });
});

describe('ScopePreview (offline rendering without live audio)', () => {
  it('captures every connected scope channel', async () => {
    const preview = new ScopePreview();
    preview.setEnabled(false);
    preview.setGraph(twoChannelGraph(false));
    await preview.render();

    const capture = preview.get('scope')!;
    expect(capture.sampleRate).toBe(PREVIEW_SAMPLE_RATE);
    expect(estimateFrequency(capture.timeDomain[0]!, capture.sampleRate)).toBeCloseTo(440, 0);
    expect(estimateFrequency(capture.timeDomain[1]!, capture.sampleRate)).toBeCloseTo(1000, 0);
    expect(peak(capture.timeDomain[2]!)).toBe(0);

    // The unsmoothed spectrum peaks near the tone's bin. A unit sine reads about -13.5 dB
    // (Blackman window coherent gain 0.42 × ½); left smoothed it would read ~8 dB lower.
    const spectrum = capture.spectrum[0]!;
    const binHz = capture.sampleRate / 2 / spectrum.length;
    const loudest = spectrum.indexOf(Math.max(...spectrum));
    expect(Math.abs(loudest * binHz - 440)).toBeLessThan(2 * binHz);
    expect(Math.max(...spectrum)).toBeGreaterThan(-16);
  });

  it('follows parameter changes', async () => {
    const preview = new ScopePreview();
    preview.setEnabled(false);
    const graph = twoChannelGraph(false);
    preview.setGraph(graph);
    await preview.render();
    const before = preview.renderCount;

    graph.nodes[0] = operator('a', { ratio: 2 });
    preview.setGraph({ ...graph });
    await preview.render();
    expect(preview.renderCount).toBe(before + 1);
    expect(
      estimateFrequency(preview.get('scope')!.timeDomain[0]!, PREVIEW_SAMPLE_RATE),
    ).toBeCloseTo(880, 0);
  });

  it('notifies subscribers and clears when there are no scopes', async () => {
    const preview = new ScopePreview();
    preview.setEnabled(false);
    let notified = 0;
    preview.subscribe(() => notified++);
    preview.setGraph(twoChannelGraph(false));
    await preview.render();
    preview.setGraph({ nodes: [operator('a')], edges: [] });
    await preview.render();
    expect(notified).toBe(2);
    expect(preview.get('scope')).toBeNull();
  });

  it('renders automatically (debounced) when enabled', async () => {
    const preview = new ScopePreview();
    const rendered = new Promise<void>((resolve) => preview.subscribe(resolve));
    preview.setGraph(twoChannelGraph(false));
    await rendered;
    expect(preview.get('scope')).not.toBeNull();
  });
});
