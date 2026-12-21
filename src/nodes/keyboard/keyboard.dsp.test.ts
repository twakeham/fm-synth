import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { estimateFrequency, peak } from '@/test/audio/analysis';
import { TRIGGER_PULSE_SECONDS } from './audio';
import {
  TEST_SAMPLE_RATE as SR,
  noteOff as off,
  noteOn as on,
  renderNoteSteps as renderSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** Keyboard pitch → Operator → Output. Mono (1 voice) unless overridden. */
const pitchedTone = (keyboardParams = {}): Graph => ({
  nodes: [
    testNode('keyboard', 'kb', { voices: 1, ...keyboardParams }),
    testNode('operator', 'op'),
    unityOutput(),
  ],
  edges: [wire('kb.pitch', 'op.pitch'), wire('op.out', 'out.in')],
});

// These cover the Keyboard's own signals, mostly in mono mode (legato, last-note
// priority); polyphony is covered in src/audio/polyphony.dsp.test.ts.
describe('Keyboard / MIDI In audio', () => {
  it('is silent until a note is played, then drives operator pitch', async () => {
    const [idle, c4] = await renderSteps(pitchedTone(), [[], [on(60)]]);
    expect(peak(idle!)).toBe(0);
    expect(estimateFrequency(c4!, SR)).toBeCloseTo(261.63, 0);
  });

  it('falls back to the previous held note when the top note is released', async () => {
    const [, e4, back] = await renderSteps(pitchedTone(), [[on(60)], [on(64)], [off(64)]]);
    expect(estimateFrequency(e4!, SR)).toBeCloseTo(329.63, 0);
    expect(estimateFrequency(back!, SR)).toBeCloseTo(261.63, 0);
  });

  it('applies transpose in semitones', async () => {
    const [c5] = await renderSteps(pitchedTone({ transpose: 12 }), [[on(60)]]);
    expect(estimateFrequency(c5!, SR)).toBeCloseTo(523.25, 0);
  });

  it('opens the gate while any note is held', async () => {
    // Gates can't feed audio inputs directly; measure it as a VCA control on a constant.
    const graph: Graph = {
      nodes: [
        testNode('keyboard', 'kb'),
        testNode('constant', 'one', { value: 1 }),
        testNode('gain', 'vca', { gain: 0 }),
        unityOutput(),
      ],
      edges: [wire('one.out', 'vca.in'), wire('kb.gate', 'vca.gain'), wire('vca.out', 'out.in')],
    };
    const [idle, held, legato, released] = await renderSteps(graph, [
      [],
      [on(60)],
      [on(64), off(60)],
      [off(64)],
    ]);
    expect(peak(idle!)).toBe(0);
    expect(Math.min(...held!.subarray(-100))).toBeCloseTo(1, 2);
    expect(Math.min(...legato!.subarray(-100))).toBeCloseTo(1, 2);
    expect(peak(released!.subarray(-100))).toBeLessThan(0.01);
  });

  it('outputs the note velocity', async () => {
    const graph: Graph = {
      nodes: [testNode('keyboard', 'kb'), unityOutput()],
      edges: [wire('kb.velocity', 'out.in')],
    };
    const [soft] = await renderSteps(graph, [[on(60, 0.4)]]);
    expect(soft![soft!.length - 1]).toBeCloseTo(0.4, 2);
  });

  describe('Trig output', () => {
    // Gates can't feed audio inputs directly; measure it as a VCA control on a constant.
    // Mono, so legato notes share one voice and the gate stays high between them.
    const trigGraph: Graph = {
      nodes: [
        testNode('keyboard', 'kb', { voices: 1 }),
        testNode('constant', 'one', { value: 1 }),
        testNode('gain', 'vca', { gain: 0 }),
        unityOutput(),
      ],
      edges: [wire('one.out', 'vca.in'), wire('kb.trigger', 'vca.gain'), wire('vca.out', 'out.in')],
    };
    const risingEdges = (samples: Float32Array) =>
      samples.reduce((n, v, i) => n + (v > 0.5 && (samples[i - 1] ?? 0) <= 0.5 ? 1 : 0), 0);
    const highSeconds = (samples: Float32Array) => samples.filter((v) => v > 0.5).length / SR;

    it('pulses briefly on every note-on, including legato, but not on release', async () => {
      // Start with an idle step: the output limiter misreads the first moments of a render.
      const steps = await renderSteps(trigGraph, [[], [on(60)], [on(64)], [off(64)], [off(60)]], {
        skipSeconds: 0,
      });
      const [idle, first, legato, fallback, released] = steps;
      expect(peak(idle!)).toBe(0);
      for (const pulse of [first!, legato!]) {
        expect(risingEdges(pulse)).toBe(1);
        expect(highSeconds(pulse)).toBeCloseTo(TRIGGER_PULSE_SECONDS, 3);
        expect(peak(pulse.subarray(-100))).toBe(0);
      }
      expect(peak(fallback!)).toBeLessThan(0.01);
      expect(peak(released!)).toBeLessThan(0.01);
    });

    it('gives each note its own edge when notes arrive within one pulse', async () => {
      // Steps of one render quantum (~2.7 ms), shorter than the pulse. Notes come
      // after ~50 ms of silence, once the output limiter has settled.
      const idle = (n: number) => Array.from({ length: n }, () => []);
      const steps = await renderSteps(trigGraph, [...idle(20), [on(60)], [on(64)], ...idle(10)], {
        stepSeconds: 128 / SR,
        skipSeconds: 0,
      });
      const all = Float32Array.from(steps.flatMap((s) => [...s]));
      expect(risingEdges(all)).toBe(2);
    });
  });
});
