import { describe, expect, it } from 'vitest';
import type { Graph, ParamValue } from '@/model/types';
import { estimateFrequency, hasNonFinite, peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  mergeGraphs,
  noteInput,
  noteOn,
  renderGraph,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** An LFO straight into the Output, so the render is its waveform. */
const lfoGraph = (params: Record<string, ParamValue>): Graph => ({
  nodes: [testNode('lfo', 'lfo', params), unityOutput()],
  edges: [wire('lfo.out', 'out.in')],
});

const min = (samples: Float32Array) => samples.reduce((a, b) => Math.min(a, b), Infinity);

describe('LFO', () => {
  it('oscillates at its rate, scaled by depth', async () => {
    const samples = await renderGraph(lfoGraph({ rate: 20, depth: 0.5 }), 1);
    expect(estimateFrequency(samples, SR)).toBeCloseTo(20, 0);
    expect(peak(samples)).toBeCloseTo(0.5, 2);
    expect(min(samples)).toBeCloseTo(-0.5, 2);
  });

  it('stays between 0 and depth when unipolar', async () => {
    const samples = await renderGraph(
      lfoGraph({ rate: 20, depth: 0.5, bipolar: false, shape: 'triangle' }),
      1,
    );
    expect(peak(samples)).toBeCloseTo(0.5, 2);
    expect(min(samples)).toBeCloseTo(0, 2);
  });

  it('restarts its cycle when a note gates Sync', async () => {
    // 1 Hz saw: free-running, it would be near 0.5 when the note starts at 0.25 s.
    const graph = mergeGraphs(noteInput(), {
      ...lfoGraph({ rate: 1, shape: 'sawtooth' }),
      edges: [...lfoGraph({}).edges, wire('kb.gate', 'lfo.sync')],
    });
    const [, held] = await renderNoteSteps(graph, [[], [noteOn(60)]], {
      stepSeconds: 0.25,
      skipSeconds: 0,
    });
    // Restarted at 0 (within the gate's onset), rising 2 per second.
    expect(Math.abs(held![Math.round(0.02 * SR)]!)).toBeLessThan(0.05);
    expect(held![Math.round(0.1 * SR)]).toBeCloseTo(0.2, 1);
  });

  it('runs one LFO per voice in Per voice mode', async () => {
    const graph = mergeGraphs(noteInput(), {
      nodes: [testNode('lfo', 'lfo', { rate: 5, depth: 0.5, domain: 'voice' }), unityOutput()],
      edges: [wire('kb.gate', 'lfo.sync'), wire('lfo.out', 'out.in')],
    });
    const [idle, one, two] = await renderNoteSteps(graph, [[], [noteOn(60)], [noteOn(64)]], {
      stepSeconds: 0.2,
    });
    // Voice LFOs are silent until a note plays; two notes restarted together sum.
    expect(peak(idle!)).toBe(0);
    expect(peak(one!)).toBeCloseTo(0.5, 1);
    expect(hasNonFinite(two!)).toBe(false);
    expect(peak(two!)).toBeGreaterThan(0.8);
  });
});
