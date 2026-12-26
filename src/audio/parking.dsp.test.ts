import { describe, expect, it } from 'vitest';
import { estimateFrequency, peak, rms } from '@/test/audio/analysis';
import { sixOpPatch } from '@/test/audio/benchPatches';
import {
  TEST_SAMPLE_RATE as SR,
  mergeGraphs,
  noteInput,
  noteOff,
  noteOn,
  renderNoteSteps,
  renderSpeed,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

describe('voice parking', () => {
  it('makes free voices (almost) free to render', async () => {
    // Ratios, not absolute speeds, so this holds on any machine. Measured ≈ 60×.
    const graph = () => sixOpPatch({ effects: false });
    const best = async (notes: number) =>
      Math.max(await renderSpeed(graph(), notes, 1), await renderSpeed(graph(), notes, 1));
    const [idle, busy] = [await best(0), await best(8)];
    expect(idle / busy).toBeGreaterThan(8);
  }, 60_000);

  it('plays a parked voice again exactly as before', async () => {
    const graph = mergeGraphs(noteInput({ voices: 1 }), {
      nodes: [
        testNode('operator', 'op'),
        testNode('envelope', 'env', { attack: 0.002, sustain: 1, release: 0.02 }),
        testNode('gain', 'vca', { gain: 0 }),
        unityOutput(),
      ],
      edges: [
        wire('kb.pitch', 'op.pitch'),
        wire('kb.gate', 'env.gate'),
        wire('env.out', 'vca.gain', 1),
        wire('op.out', 'vca.in'),
        wire('vca.out', 'out.in'),
      ],
    });
    // Released, freed and parked during the long silent step, then reused.
    const [, first, , silent, again] = await renderNoteSteps(
      graph,
      [[], [noteOn(69)], [noteOff(69)], [], [noteOn(69)]],
      { stepSeconds: 0.3 },
    );
    expect(rms(silent!)).toBeLessThan(1e-4);
    expect(estimateFrequency(again!, SR)).toBeCloseTo(440, 0);
    expect(rms(again!)).toBeCloseTo(rms(first!), 2);
  });

  it('applies param changes made while a voice was parked from its first sample', async () => {
    // VCA Gain 1 → 0 while every voice is parked, then a soft note: its level is
    // velocity alone. Chromium evaluates setTargetAtTime sample by sample, so
    // without an exact landing value the voice would start at the old gain.
    const graph = (gain: number) =>
      mergeGraphs(noteInput(), {
        nodes: [testNode('operator', 'op'), testNode('gain', 'vca', { gain }), unityOutput()],
        edges: [
          wire('kb.pitch', 'op.pitch'),
          wire('op.out', 'vca.in'),
          wire('kb.velocity', 'vca.gain', 1),
          wire('vca.out', 'out.in'),
        ],
      });
    const [, , note] = await renderNoteSteps(graph(1), [[], [], [noteOn(60, 0.1)]], {
      stepSeconds: 0.2,
      skipSeconds: 0,
      onStep: (runtime, step) => {
        if (step === 1) runtime.update(graph(0));
      },
    });
    expect(peak(note!.subarray(0, Math.round(0.02 * SR)))).toBeCloseTo(0.1, 2);
  });

  it('follows a param change made just before a parked voice plays, mid-glide', async () => {
    // Reference: the same patch with the VCA pinned Shared, so it is never parked.
    const graph = (gain: number, domain?: 'global') =>
      mergeGraphs(noteInput(), {
        nodes: [
          testNode('operator', 'op'),
          { ...testNode('gain', 'vca', { gain }), ...(domain ? { domain } : {}) },
          unityOutput(),
        ],
        edges: [
          wire('kb.pitch', 'op.pitch'),
          wire('op.out', 'vca.in'),
          wire('kb.velocity', 'vca.gain', 1),
          wire('vca.out', 'out.in'),
        ],
      });
    // 10 ms steps: Gain 1 → 0 at step 5, the note 10 ms later at step 6.
    const render = async (domain?: 'global') => {
      const steps = [...Array.from({ length: 6 }, () => []), [noteOn(60, 0.1)], [], [], [], []];
      const rendered = await renderNoteSteps(graph(1, domain), steps, {
        stepSeconds: 0.01,
        skipSeconds: 0,
        onStep: (runtime, step) => {
          if (step === 5) runtime.update(graph(0, domain));
        },
      });
      const note = Float32Array.from(rendered.slice(6).flatMap((s) => [...s]));
      return Array.from({ length: 10 }, (_, k) =>
        peak(note.subarray(Math.round(k * 0.005 * SR), Math.round((k + 1) * 0.005 * SR))),
      );
    };
    const [parked, reference] = [await render(), await render('global')];
    // Mid-glide and after it, the voice matches the never-parked reference.
    for (let k = 0; k < parked.length; k++) {
      expect(parked[k]).toBeCloseTo(reference[k]!, 2);
    }
  });
});
